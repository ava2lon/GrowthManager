import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, completeApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {updateCampaign, deleteCampaign, queueCampaignForDelivery, sendTestEmail} from "@/lib/email/service";
import {z} from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const emailCampaignPatchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  subject: z.string().trim().min(1).max(200).optional(),
  preheaderText: z.string().max(200).optional(),
  fromName: z.string().trim().min(1).max(100).optional(),
  fromEmail: z.string().email().max(254).optional(),
  replyToEmail: z.string().email().max(254).optional(),
  htmlContent: z.string().min(1).optional(),
  textContent: z.string().optional(),
  listId: z.string().cuid().optional(),
  templateId: z.string().cuid().optional(),
  scheduledAt: z.string().datetime().optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

const sendCampaignSchema = z.object({
  testMode: z.boolean().default(false),
  testRecipients: z.array(z.string().email()).max(10).optional(),
}).strict();

async function readBoundedBody(request: Request, maxBytes: number) {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      await request.body?.cancel().catch(() => undefined);
      return {kind: "TOO_LARGE" as const};
    }
  }
  if (!request.body) return {kind: "OK" as const, text: ""};
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return {kind: "TOO_LARGE" as const};
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return {kind: "OK" as const, text: new TextDecoder("utf-8").decode(body)};
}

async function getEmailWorkspaceContext() {
  const context = await getWebsiteWorkspaceContext();
  if (!context) return null;
  if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return null;
  return context;
}

export async function GET(request: Request, {params}: {params: Promise<{campaignId: string}>}) {
  const requestId = createRequestId();
  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "email:read");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getEmailWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const {campaignId} = await params;

    const campaign = await db.emailCampaign.findFirst({
      where: {id: campaignId, workspaceId},
      select: {
        id: true,
        name: true,
        subject: true,
        preheaderText: true,
        fromName: true,
        fromEmail: true,
        replyToEmail: true,
        htmlContent: true,
        textContent: true,
        status: true,
        listId: true,
        templateId: true,
        scheduledAt: true,
        sentAt: true,
        completedAt: true,
        totalRecipients: true,
        sentCount: true,
        deliveredCount: true,
        bouncedCount: true,
        complainedCount: true,
        openedCount: true,
        clickedCount: true,
        unsubscribedCount: true,
        errorMessage: true,
        metadata: true,
        createdAt: true,
        updatedAt: true,
        createdById: true,
      },
    });

    if (!campaign) return apiErrorResponse("NOT_FOUND", "Campaign not found.", 404, requestId);

    // Get delivery stats
    const deliveries = await db.emailDelivery.groupBy({
      by: ["status"],
      where: {campaignId},
      _count: true,
    });

    return NextResponse.json(
      {data: {...campaign, deliveryStats: deliveries, scheduledAt: campaign.scheduledAt?.toISOString() ?? null, sentAt: campaign.sentAt?.toISOString() ?? null, completedAt: campaign.completedAt?.toISOString() ?? null}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PATCH(request: Request, {params}: {params: Promise<{campaignId: string}>}) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "email:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getEmailWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      if (!hasMinimumWorkspaceRole(context.membership.role, "ADMIN")) {
        return apiErrorResponse("FORBIDDEN", "Workspace administrator access is required.", 403, requestId);
      }
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const {campaignId} = await params;

    const body = await readBoundedBody(request, MAX_BODY_BYTES);
    if (body.kind === "TOO_LARGE") return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 64 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(body.text);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }

    const parsed = emailCampaignPatchSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid campaign details.", 400, requestId);

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "PATCH", route: `/api/v1/email/campaigns/${campaignId}`, requestBody: body.text});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    // Validate list exists if provided
    if (parsed.data.listId) {
      const list = await db.emailList.findFirst({
        where: {id: parsed.data.listId, workspaceId},
        select: {id: true},
      });
      if (!list) return apiErrorResponse("NOT_FOUND", "Email list not found.", 404, requestId);
    }

    // Check campaign exists and is not sent
    const existing = await db.emailCampaign.findFirst({
      where: {id: campaignId, workspaceId},
      select: {status: true},
    });
    if (!existing) return apiErrorResponse("NOT_FOUND", "Campaign not found.", 404, requestId);
    if (existing.status === "SENT" || existing.status === "SENDING") {
      return apiErrorResponse("CONFLICT", "Cannot modify a sent or sending campaign.", 409, requestId);
    }

    const campaign = await updateCampaign(campaignId, workspaceId, {
      ...parsed.data,
      scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : undefined,
    }, userId ?? undefined);

    const responseBody = {
      data: {...campaign, createdAt: campaign.createdAt.toISOString(), updatedAt: campaign.updatedAt.toISOString(), scheduledAt: campaign.scheduledAt?.toISOString() ?? null, sentAt: campaign.sentAt?.toISOString() ?? null, completedAt: campaign.completedAt?.toISOString() ?? null},
      request_id: requestId,
    };

    if (bearer && idempotencyRecordId && idempotencyWorkspaceId && idempotencyLeaseToken) {
      await completeApiIdempotency({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken, statusCode: 200, body: responseBody});
    }

    return NextResponse.json(responseBody, {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}});
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken});
      } catch {}
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(request: Request, {params}: {params: Promise<{campaignId: string}>}) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "email:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getEmailWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      if (!hasMinimumWorkspaceRole(context.membership.role, "ADMIN")) {
        return apiErrorResponse("FORBIDDEN", "Workspace administrator access is required.", 403, requestId);
      }
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const {campaignId} = await params;

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/email/campaigns/${campaignId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    await deleteCampaign(campaignId, workspaceId, userId ?? undefined);

    const responseBody = {data: {deleted: true}, request_id: requestId};

    if (bearer && idempotencyRecordId && idempotencyWorkspaceId && idempotencyLeaseToken) {
      await completeApiIdempotency({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken, statusCode: 200, body: responseBody});
    }

    return NextResponse.json(responseBody, {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}});
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken});
      } catch {}
    }
    return internalApiErrorResponse(requestId);
  }
}
