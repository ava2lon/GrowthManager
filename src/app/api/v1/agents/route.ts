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
import { jsonObjectSchema, jsonArraySchema } from "@/lib/ai-agents/validation";

import { Prisma } from "@prisma/client";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 32 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

// Validation schemas
const agentCreateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(2000).optional(),
  instructions: z.string().min(1).max(50000),
  purpose: z.enum([
    "GROWTH_AUTOMATION", "CRM_AUTOMATION", "EMAIL_MARKETING", "SOCIAL_MEDIA",
    "ANALYTICS_REPORTING", "SEO_OPTIMIZATION", "LEAD_GENERATION", "CUSTOMER_SUPPORT",
    "CONTENT_CREATION", "WORKFLOW_AUTOMATION", "GENERAL_ASSISTANT"
  ]),
  modelProvider: z.enum(["OPENAI", "ANTHROPIC", "GEMINI", "GROQ", "OPENROUTER", "CUSTOM"]),
  modelName: z.string().min(1).max(100),
  modelSettings: jsonObjectSchema.default({}),
  fallbackProviders: jsonArraySchema.default([]),
  enabledTools: z.array(z.string()).default([]),
  toolPermissions: jsonObjectSchema.default({}),
  knowledgeSourceIds: z.array(z.string()).default([]),
  knowledgeSettings: jsonObjectSchema.default({}),
  maxSteps: z.number().int().min(1).max(50).default(10),
  maxDurationSeconds: z.number().int().min(10).max(3600).default(300),
  maxTokensPerExecution: z.number().int().min(1000).max(500000).default(100000),
  maxToolCallsPerExecution: z.number().int().min(1).max(200).default(50),
  monthlyTokenBudget: z.number().int().min(1).optional(),
  monthlyCostBudgetUsd: z.number().min(0.01).max(100000).optional(),
  dailyTokenBudget: z.number().int().min(1).optional(),
  dailyCostBudgetUsd: z.number().min(0.01).max(10000).optional(),
  scheduleCron: z.string().optional(),
  scheduleTimezone: z.string().default("UTC"),
  scheduleEnabled: z.boolean().default(false),
  requireApprovalFor: z.array(z.string()).default([]),
  approvalPolicy: jsonObjectSchema.default({}),
  canDelegate: z.boolean().default(false),
  maxDelegationDepth: z.number().int().min(0).max(10).default(3),
  tags: z.array(z.string()).default([]),
  metadata: jsonObjectSchema.default({}),
});

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED", "DISABLED"]).optional(),
  purpose: z.enum([
    "GROWTH_AUTOMATION", "CRM_AUTOMATION", "EMAIL_MARKETING", "SOCIAL_MEDIA",
    "ANALYTICS_REPORTING", "SEO_OPTIMIZATION", "LEAD_GENERATION", "CUSTOMER_SUPPORT",
    "CONTENT_CREATION", "WORKFLOW_AUTOMATION", "GENERAL_ASSISTANT"
  ]).optional(),
  sortBy: z.enum(["createdAt", "updatedAt", "name", "purpose", "status"]).default("createdAt"),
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

    // Rate limiting
    const rateLimit = await consumeRateLimit(`agents:list:${workspaceId}`, 60, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { page, limit, search, status, purpose, sortBy, sortOrder } = query.data;

    const where: Prisma.AIAgentWhereInput = { workspaceId };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) where.status = status;
    if (purpose) where.purpose = purpose;

    const orderBy = sortBy ? { [sortBy]: sortOrder } : { createdAt: "desc" as const };

    const [agents, total] = await Promise.all([
      db.aIAgent.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          _count: {
            select: { executions: true, versions: true, knowledgeSources: true },
          },
        },
      }),
      db.aIAgent.count({ where }),
    ]);

    return NextResponse.json(
      { data: agents, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, request_id: requestId },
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

    const parsed = agentCreateSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid agent details.", 400, requestId);

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "POST", route: "/api/v1/agents", requestBody: body.text });
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, { status: claim.statusCode, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } });
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const agent = await db.$transaction(async (tx) => {
      const created = await tx.aIAgent.create({
        data: {
          workspaceId,
          ...parsed.data,
          createdBy: userId || "api",
          updatedBy: userId || "api",
        },
      });

      // Create initial version
      await tx.aIAgentVersion.create({
        data: {
          workspaceId,
          agentId: created.id,
          version: 1,
          name: created.name,
          description: created.description,
          instructions: created.instructions,
          modelProvider: created.modelProvider,
          modelName: created.modelName,
          modelSettings: (created.modelSettings ?? {}) as Prisma.InputJsonValue,
          fallbackProviders: (created.fallbackProviders ?? []) as Prisma.InputJsonValue,
          enabledTools: created.enabledTools,
          toolPermissions: (created.toolPermissions ?? {}) as Prisma.InputJsonValue,
          knowledgeSourceIds: created.knowledgeSourceIds,
          knowledgeSettings: (created.knowledgeSettings ?? {}) as Prisma.InputJsonValue,
          maxSteps: created.maxSteps,
          maxDurationSeconds: created.maxDurationSeconds,
          maxTokensPerExecution: created.maxTokensPerExecution,
          maxToolCallsPerExecution: created.maxToolCallsPerExecution,
          monthlyTokenBudget: created.monthlyTokenBudget,
          monthlyCostBudgetUsd: created.monthlyCostBudgetUsd,
          dailyTokenBudget: created.dailyTokenBudget,
          dailyCostBudgetUsd: created.dailyCostBudgetUsd,
          scheduleCron: created.scheduleCron,
          scheduleTimezone: created.scheduleTimezone,
          scheduleEnabled: created.scheduleEnabled,
          requireApprovalFor: created.requireApprovalFor,
          approvalPolicy: (created.approvalPolicy ?? {}) as Prisma.InputJsonValue,
          canDelegate: created.canDelegate,
          maxDelegationDepth: created.maxDelegationDepth,
          tags: created.tags,
          metadata: (created.metadata ?? {}) as Prisma.InputJsonValue,
          createdBy: userId || "api",
        },
      });

      // Create activity log
      await tx.activityLog.create({
        data: {
          workspaceId,
          userId: userId || "system",
          action: "agent.created",
          entityType: "AIAgent",
          entityId: created.id,
          metadata: { source: bearer ? "api_key" : "session", purpose: created.purpose },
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
      { data: agent, request_id: requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({ recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken! });
      } catch {
        // Preserve the original request failure
      }
    }
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2002") {
      return apiErrorResponse("CONFLICT", "An agent with this name already exists in the workspace.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
