import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, completeApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {queueCampaignForDelivery, sendTestEmail} from "@/lib/email/service";
import {z} from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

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

export async function POST(request: Request, {params}: {params: Promise<{campaignId: string}>}) {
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
    if (body.kind === "TOO_LARGE") return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 16 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(body.text);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }

    const parsed = sendCampaignSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid send parameters.", 400, requestId);

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: `/api/v1/email/campaigns/${campaignId}/send`, requestBody: body.text});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    // Check campaign exists
    const campaign = await db.emailCampaign.findFirst({
      where: {id: campaignId, workspaceId},
      select: {id: true, status: true, name: true},
    });
    if (!campaign) return apiErrorResponse("NOT_FOUND", "Campaign not found.", 404, requestId);

    if (parsed.data.testMode) {
      // Send test email
      const testRecipients = parsed.data.testRecipients ?? [userId ? "test@example.com" : "test@example.com"];
      // We need to send to the authenticated user's email or test recipients
      // For now, just send to first test recipient
      const result = await sendTestEmail(
        workspaceId,
        testRecipients[0],
        `[TEST] ${campaign.name}`,
        `<p>This is a test email for campaign: ${campaign.name}</p>`,
        `This is a test email for campaign: ${campaign.name}`,
        undefined,
        undefined,
        undefined,
        userId ?? undefined
      );

      const responseBody = {data: {sent: true, messageId: result.messageId}, request_id: requestId};

      if (bearer && idempotencyRecordId && idempotencyWorkspaceId && idempotencyLeaseToken) {
        await completeApiIdempotency({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken, statusCode: 200, body: responseBody});
      }

      return NextResponse.json(responseBody, {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}});
    }

    // Queue for real delivery
    const result = await queueCampaignForDelivery({campaignId, workspaceId, testMode: false});

    const responseBody = {data: result, request_id: requestId};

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
    const error = e instanceof Error ? e.message : "Failed to send campaign";
    if (error.includes("not found")) return apiErrorResponse("NOT_FOUND", error, 404, requestId);
    if (error.includes("already sent") || error.includes("already sending")) return apiErrorResponse("CONFLICT", error, 409, requestId);
    if (error.includes("No connected Resend") || error.includes("credentials incomplete")) return apiErrorResponse("PROVIDER_ERROR", error, 502, requestId);
    return internalApiErrorResponse(requestId);
  }
}
