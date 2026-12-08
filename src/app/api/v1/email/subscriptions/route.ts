import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, completeApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {subscribeContact, unsubscribeContact} from "@/lib/email/service";
import {z} from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const subscribeSchema = z.object({
  contactId: z.string().cuid(),
  listId: z.string().cuid().optional(),
  source: z.string().min(1).max(100),
  sourceId: z.string().optional(),
  doubleOptIn: z.boolean().default(false),
  preferences: z.unknown().optional(),
  metadata: z.unknown().optional(),
}).strict();

const unsubscribeSchema = z.object({
  contactId: z.string().cuid(),
  listId: z.string().cuid().optional(),
  token: z.string().optional(),
}).strict();

const subscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  contactId: z.string().cuid().optional(),
  listId: z.string().cuid().optional(),
  status: z.enum(["SUBSCRIBED", "UNSUBSCRIBED", "PENDING_CONFIRMATION", "SUPPRESSED"]).optional(),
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
    const query = subscriptionsQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const {page, limit, contactId, listId, status, sortBy, sortOrder} = query.data;

    const where: Record<string, unknown> = {workspaceId};
    if (contactId) where.contactId = contactId;
    if (listId) where.listId = listId;
    if (status) where.status = status;

    const orderBy = sortBy ? {[sortBy]: sortOrder} : {createdAt: "desc" as const};

    const [subscriptions, total] = await Promise.all([
      db.emailSubscription.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          contactId: true,
          listId: true,
          status: true,
          source: true,
          sourceId: true,
          confirmedAt: true,
          unsubscribedAt: true,
          doubleOptIn: true,
          preferences: true,
          metadata: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      db.emailSubscription.count({where}),
    ]);

    return NextResponse.json(
      {data: subscriptions, meta: {page, limit, total, totalPages: Math.ceil(total / limit)}, request_id: requestId},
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
    if (body.kind === "TOO_LARGE") return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 16 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(body.text);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }

    // Determine action from URL or body
    const url = new URL(request.url);
    const action = url.searchParams.get("action") || "subscribe";

    if (action === "subscribe") {
      const parsed = subscribeSchema.safeParse(parsedBody);
      if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid subscription details.", 400, requestId);

      if (bearer) {
        const idempotencyKey = request.headers.get("idempotency-key");
        if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
          return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
        }
        const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/email/subscriptions", requestBody: body.text});
        if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
        if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
        if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
        idempotencyRecordId = claim.recordId;
        idempotencyLeaseToken = claim.leaseToken;
        idempotencyWorkspaceId = workspaceId;
      }

      const subscription = await subscribeContact({
        workspaceId,
        contactId: parsed.data.contactId,
        listId: parsed.data.listId,
        source: parsed.data.source,
        sourceId: parsed.data.sourceId,
        doubleOptIn: parsed.data.doubleOptIn,
        preferences: parsed.data.preferences,
        metadata: parsed.data.metadata,
      });

      const responseBody = {
        data: {...subscription, createdAt: subscription.createdAt.toISOString(), updatedAt: subscription.updatedAt.toISOString(), confirmedAt: subscription.confirmedAt?.toISOString() ?? null, unsubscribedAt: subscription.unsubscribedAt?.toISOString() ?? null, unsubscribeTokenExpiresAt: subscription.unsubscribeTokenExpiresAt?.toISOString() ?? null},
        request_id: requestId,
      };

      if (bearer && idempotencyRecordId && idempotencyWorkspaceId && idempotencyLeaseToken) {
        await completeApiIdempotency({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken, statusCode: 201, body: responseBody});
      }

      return NextResponse.json(responseBody, {status: 201, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}});
    } else if (action === "unsubscribe") {
      const parsed = unsubscribeSchema.safeParse(parsedBody);
      if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid unsubscribe details.", 400, requestId);

      if (bearer) {
        const idempotencyKey = request.headers.get("idempotency-key");
        if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
          return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
        }
        const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/email/subscriptions", requestBody: body.text});
        if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
        if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
        if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
        idempotencyRecordId = claim.recordId;
        idempotencyLeaseToken = claim.leaseToken;
        idempotencyWorkspaceId = workspaceId;
      }

      await unsubscribeContact({
        workspaceId,
        contactId: parsed.data.contactId,
        listId: parsed.data.listId,
        token: parsed.data.token,
      });

      const responseBody = {data: {unsubscribed: true}, request_id: requestId};

      if (bearer && idempotencyRecordId && idempotencyWorkspaceId && idempotencyLeaseToken) {
        await completeApiIdempotency({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken, statusCode: 200, body: responseBody});
      }

      return NextResponse.json(responseBody, {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}});
    }

    return apiErrorResponse("VALIDATION_ERROR", "Invalid action. Use ?action=subscribe or ?action=unsubscribe", 400, requestId);
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken});
      } catch {}
    }
    const error = e instanceof Error ? e.message : "Failed to process subscription";
    if (error.includes("not found")) return apiErrorResponse("NOT_FOUND", error, 404, requestId);
    if (error.includes("Invalid unsubscribe token")) return apiErrorResponse("VALIDATION_ERROR", error, 400, requestId);
    return internalApiErrorResponse(requestId);
  }
}
