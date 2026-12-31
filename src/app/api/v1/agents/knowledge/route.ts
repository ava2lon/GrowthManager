import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { claimApiIdempotency, releaseApiIdempotencyClaim } from "@/lib/api-idempotency";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import { jsonObjectSchema } from "@/lib/ai-agents/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 32 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const knowledgeSourceCreateSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  type: z.enum(["DOCUMENT", "UPLOAD", "CRM_RECORD", "WEBSITE_CONTENT", "SEO_DATA", "ANALYTICS_REPORT", "CUSTOM"]),
  agentId: z.string().optional(),
  sourceConfig: jsonObjectSchema.default({}),
  metadata: jsonObjectSchema.default({}),
  chunkSize: z.number().int().min(100).max(5000).default(1000),
  chunkOverlap: z.number().int().min(0).max(1000).default(200),
  embeddingModel: z.string().default("text-embedding-3-small"),
  embeddingDimensions: z.number().int().min(256).max(8192).default(1536),
  topK: z.number().int().min(1).max(50).default(5),
  similarityThreshold: z.number().min(0).max(1).default(0.7),
  metadataFilters: jsonObjectSchema.default({}),
  isShared: z.boolean().default(false),
  allowedAgentIds: z.array(z.string()).default([]),
});

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(["DOCUMENT", "UPLOAD", "CRM_RECORD", "WEBSITE_CONTENT", "SEO_DATA", "ANALYTICS_REPORT", "CUSTOM"]).optional(),
  status: z.enum(["PENDING", "PROCESSING", "INDEXED", "FAILED", "DELETED"]).optional(),
  agentId: z.string().optional(),
  sortBy: z.enum(["createdAt", "updatedAt", "name", "lastIndexedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

async function readBoundedBody(request: Request, maxBytes: number) {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      await request.body?.cancel().catch(() => undefined);
      return { kind: "TOO_LARGE" as const };
    }
  }
  if (!request.body) return { kind: "OK" as const, text: "" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { kind: "TOO_LARGE" as const };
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
  return { kind: "OK" as const, text: new TextDecoder("utf-8").decode(body) };
}

async function getAgentWorkspaceContext() {
  const context = await requireWorkspaceContext();
  if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return null;
  return context;
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "agents:read");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getAgentWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const rateLimit = await consumeRateLimit(`agents:knowledge:${workspaceId}`, 60, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { page, limit, type, status, agentId, sortBy, sortOrder } = query.data;

    const where: Prisma.AIAgentKnowledgeSourceWhereInput = { workspaceId };
    if (type) where.type = type;
    if (status) where.status = status;
    if (agentId) where.agentId = agentId;

    const orderBy = sortBy ? { [sortBy]: sortOrder } : { createdAt: "desc" as const };

    const [sources, total] = await Promise.all([
      db.aIAgentKnowledgeSource.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          agent: { select: { id: true, name: true } },
          _count: { select: { documents: true, chunks: true } },
        },
      }),
      db.aIAgentKnowledgeSource.count({ where }),
    ]);

    return NextResponse.json(
      { data: sources, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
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
      const auth = await authenticateApiKey(request, "agents:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getAgentWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return apiErrorResponse("FORBIDDEN", "Workspace member access is required.", 403, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const body = await readBoundedBody(request, MAX_BODY_BYTES);
    if (body.kind === "TOO_LARGE") return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 32 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try { parsedBody = JSON.parse(body.text); } catch { return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId); }

    const parsed = knowledgeSourceCreateSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid knowledge source details.", 400, requestId);

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "POST", route: "/api/v1/agents/knowledge", requestBody: body.text });
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, { status: claim.statusCode, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } });
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    // Validate agent exists if provided
    if (parsed.data.agentId) {
      const agent = await db.aIAgent.findFirst({ where: { id: parsed.data.agentId, workspaceId } });
      if (!agent) return apiErrorResponse("NOT_FOUND", "Agent not found.", 404, requestId);
    }

    const source = await db.$transaction(async (tx) => {
      const created = await tx.aIAgentKnowledgeSource.create({
        data: {
          workspaceId,
          ...parsed.data,
          createdBy: userId || "api",
          updatedBy: userId || "api",
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId: userId || "system",
          action: "knowledge_source.created",
          entityType: "AIAgentKnowledgeSource",
          entityId: created.id,
          metadata: { source: bearer ? "api_key" : "session", type: created.type },
        },
      });

      if (idempotencyRecordId) {
        const responseBody = { data: { ...created, createdAt: created.createdAt.toISOString() }, request_id: requestId };
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: { id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken },
          data: { status: "COMPLETED", responseStatus: 201, responseBody },
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
      return created;
    });

    return NextResponse.json(
      { data: source, request_id: requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try { await releaseApiIdempotencyClaim({ recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken! }); } catch {}
    }
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2002") {
      return apiErrorResponse("CONFLICT", "A knowledge source with this name already exists.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
