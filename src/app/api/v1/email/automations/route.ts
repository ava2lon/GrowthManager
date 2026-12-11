import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, completeApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {z} from "zod";
import {Prisma} from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const emailAutomationCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  triggerType: z.enum([
    "CONTACT_SUBSCRIBED",
    "CONTACT_ADDED_TO_LIST",
    "CONTACT_TAG_ADDED",
    "FORM_SUBMITTED",
    "WEBSITE_VISIT",
    "CAMPAIGN_OPENED",
    "CAMPAIGN_CLICKED",
    "DEAL_STAGE_CHANGED",
    "CUSTOM_EVENT",
  ]),
  triggerConfig: z.unknown(),
  campaignId: z.string().cuid().optional(),
  actionsJson: z.unknown(),
  entryCriteriaJson: z.unknown().optional(),
  exitCriteriaJson: z.unknown().optional(),
  frequencyCap: z.number().int().positive().optional(),
  frequencyPeriod: z.enum(["day", "week", "month"]).optional(),
  maxExecutions: z.number().int().positive().optional(),
}).strict();

const emailAutomationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.string().optional(),
  triggerType: z.string().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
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

export async function GET(request: Request) {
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

    const url = new URL(request.url);
    const query = emailAutomationQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const {page, limit, search, status, triggerType, sortBy, sortOrder} = query.data;

    const where: Record<string, unknown> = {workspaceId};
    if (status) where.status = status;
    if (triggerType) where.triggerType = triggerType;
    if (search) where.name = {contains: search, mode: "insensitive"};

    const orderBy = sortBy ? {[sortBy]: sortOrder} : {updatedAt: "desc" as const};

    const [automations, total] = await Promise.all([
      db.emailAutomation.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          description: true,
          triggerType: true,
          status: true,
          executionCount: true,
          lastExecutedAt: true,
          createdAt: true,
          updatedAt: true,
          createdById: true,
        },
      }),
      db.emailAutomation.count({where}),
    ]);

    return NextResponse.json(
      {data: automations, meta: {page, limit, total, totalPages: Math.ceil(total / limit)}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(request: Request) {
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

    const body = await readBoundedBody(request, MAX_BODY_BYTES);
    if (body.kind === "TOO_LARGE") return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 64 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(body.text);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }

    const parsed = emailAutomationCreateSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid automation details.", 400, requestId);

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/email/automations", requestBody: body.text});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    // Validate campaign exists if provided
    if (parsed.data.campaignId) {
      const campaign = await db.emailCampaign.findFirst({
        where: {id: parsed.data.campaignId, workspaceId},
        select: {id: true},
      });
      if (!campaign) return apiErrorResponse("NOT_FOUND", "Campaign not found.", 404, requestId);
    }

    const automation = await db.emailAutomation.create({
      data: {
        workspaceId,
        name: parsed.data.name,
        description: parsed.data.description,
        triggerType: parsed.data.triggerType,
        triggerConfig: parsed.data.triggerConfig as Prisma.InputJsonValue,
        campaignId: parsed.data.campaignId,
        actionsJson: parsed.data.actionsJson as Prisma.InputJsonValue,
        entryCriteriaJson: parsed.data.entryCriteriaJson as Prisma.InputJsonValue,
        exitCriteriaJson: parsed.data.exitCriteriaJson as Prisma.InputJsonValue,
        frequencyCap: parsed.data.frequencyCap,
        frequencyPeriod: parsed.data.frequencyPeriod,
        maxExecutions: parsed.data.maxExecutions,
        status: "DRAFT",
        createdById: userId ?? undefined,
      },
    });

    const responseBody = {
      data: {...automation, createdAt: automation.createdAt.toISOString(), updatedAt: automation.updatedAt.toISOString(), lastExecutedAt: automation.lastExecutedAt?.toISOString() ?? null},
      request_id: requestId,
    };

    if (bearer && idempotencyRecordId && idempotencyWorkspaceId && idempotencyLeaseToken) {
      await completeApiIdempotency({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken, statusCode: 201, body: responseBody});
    }

    return NextResponse.json(responseBody, {status: 201, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}});
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken});
      } catch {}
    }
    return internalApiErrorResponse(requestId);
  }
}
