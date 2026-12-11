import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { claimApiIdempotency, releaseApiIdempotencyClaim } from "@/lib/api-idempotency";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { jsonObjectSchema, jsonArraySchema } from "@/lib/ai-agents/validation";
import type { InputJsonValue } from "@prisma/client/runtime/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 32 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const agentUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(2000).optional().nullable(),
  instructions: z.string().min(1).max(50000).optional(),
  purpose: z.enum([
    "GROWTH_AUTOMATION", "CRM_AUTOMATION", "EMAIL_MARKETING", "SOCIAL_MEDIA",
    "ANALYTICS_REPORTING", "SEO_OPTIMIZATION", "LEAD_GENERATION", "CUSTOMER_SUPPORT",
    "CONTENT_CREATION", "WORKFLOW_AUTOMATION", "GENERAL_ASSISTANT"
  ]).optional(),
  modelProvider: z.enum(["OPENAI", "ANTHROPIC", "GEMINI", "GROQ", "OPENROUTER", "CUSTOM"]).optional(),
  modelName: z.string().min(1).max(100).optional(),
  modelSettings: jsonObjectSchema.optional(),
  fallbackProviders: jsonArraySchema.optional(),
  enabledTools: z.array(z.string()).optional(),
  toolPermissions: jsonObjectSchema.optional(),
  knowledgeSourceIds: z.array(z.string()).optional(),
  knowledgeSettings: jsonObjectSchema.optional(),
  maxSteps: z.number().int().min(1).max(50).optional(),
  maxDurationSeconds: z.number().int().min(10).max(3600).optional(),
  maxTokensPerExecution: z.number().int().min(1000).max(500000).optional(),
  maxToolCallsPerExecution: z.number().int().min(1).max(200).optional(),
  monthlyTokenBudget: z.number().int().min(1).optional().nullable(),
  monthlyCostBudgetUsd: z.number().min(0.01).max(100000).optional().nullable(),
  dailyTokenBudget: z.number().int().min(1).optional().nullable(),
  dailyCostBudgetUsd: z.number().min(0.01).max(10000).optional().nullable(),
  scheduleCron: z.string().optional().nullable(),
  scheduleTimezone: z.string().optional(),
  scheduleEnabled: z.boolean().optional(),
  requireApprovalFor: z.array(z.string()).optional(),
  approvalPolicy: jsonObjectSchema.optional(),
  canDelegate: z.boolean().optional(),
  maxDelegationDepth: z.number().int().min(0).max(10).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED", "DISABLED"]).optional(),
  tags: z.array(z.string()).optional(),
}).refine((data) => Object.keys(data).length > 0, { message: "At least one field must be provided" });

async function getAgentWorkspaceContext() {
  const context = await requireWorkspaceContext();
  if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return null;
  return context;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const { id } = await params;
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

    const rateLimit = await consumeRateLimit(`agents:get:${workspaceId}`, 120, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const agent = await db.aIAgent.findFirst({
      where: { id, workspaceId },
      include: {
        versions: { orderBy: { version: "desc" }, take: 5 },
        _count: { select: { executions: true, knowledgeSources: true, memories: true, schedules: true, triggers: true } },
      },
    });

    if (!agent) return apiErrorResponse("NOT_FOUND", "Agent not found.", 404, requestId);

    return NextResponse.json(
      { data: agent, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const { id } = await params;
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

    const rateLimit = await consumeRateLimit(`agents:update:${workspaceId}`, 30, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const bodyText = await request.text();
    if (bodyText.length > MAX_BODY_BYTES) return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 32 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try { parsedBody = JSON.parse(bodyText); } catch { return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId); }

    const parsed = agentUpdateSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid agent details.", 400, requestId);

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "PATCH", route: `/api/v1/agents/${id}`, requestBody: bodyText });
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, { status: claim.statusCode, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } });
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const existingAgent = await db.aIAgent.findFirst({ where: { id, workspaceId } });
    if (!existingAgent) return apiErrorResponse("NOT_FOUND", "Agent not found.", 404, requestId);

    // Prepare update data with proper JSON types
    const updateData: Prisma.AIAgentUpdateInput = {
      updatedBy: userId || "api",
      version: { increment: 1 },
    };
    
    for (const [key, value] of Object.entries(parsed.data)) {
      if (value !== undefined) {
        // Convert Zod records to proper JSON types
        if (key === "modelSettings" || key === "toolPermissions" || key === "knowledgeSettings" || key === "approvalPolicy" || key === "fallbackProviders") {
          Object.assign(updateData, { [key]: value as InputJsonValue });
        } else {
          Object.assign(updateData, { [key]: value });
        }
      }
    }

    const agent = await db.$transaction(async (tx) => {
      const updated = await tx.aIAgent.update({
        where: { id },
        data: updateData,
      });

      // Create new version
      const newVersion = existingAgent.version + 1;
      await tx.aIAgentVersion.create({
        data: {
          workspaceId,
          agentId: updated.id,
          version: newVersion,
          name: updated.name,
          description: updated.description,
          instructions: updated.instructions,
          modelProvider: updated.modelProvider,
          modelName: updated.modelName,
          modelSettings: updated.modelSettings as InputJsonValue,
          fallbackProviders: updated.fallbackProviders as InputJsonValue,
          enabledTools: updated.enabledTools,
          toolPermissions: updated.toolPermissions as InputJsonValue,
          knowledgeSourceIds: updated.knowledgeSourceIds,
          knowledgeSettings: updated.knowledgeSettings as InputJsonValue,
          maxSteps: updated.maxSteps,
          maxDurationSeconds: updated.maxDurationSeconds,
          maxTokensPerExecution: updated.maxTokensPerExecution,
          maxToolCallsPerExecution: updated.maxToolCallsPerExecution,
          monthlyTokenBudget: updated.monthlyTokenBudget,
          monthlyCostBudgetUsd: updated.monthlyCostBudgetUsd,
          dailyTokenBudget: updated.dailyTokenBudget,
          dailyCostBudgetUsd: updated.dailyCostBudgetUsd,
          scheduleCron: updated.scheduleCron,
          scheduleTimezone: updated.scheduleTimezone,
          scheduleEnabled: updated.scheduleEnabled,
          requireApprovalFor: updated.requireApprovalFor,
          approvalPolicy: updated.approvalPolicy as InputJsonValue,
          canDelegate: updated.canDelegate,
          maxDelegationDepth: updated.maxDelegationDepth,
          tags: updated.tags,
          metadata: updated.metadata as InputJsonValue,
          createdBy: userId || "api",
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId: userId || "system",
          action: "agent.updated",
          entityType: "AIAgent",
          entityId: updated.id,
          metadata: { source: bearer ? "api_key" : "session", changes: Object.keys(parsed.data) },
        },
      });

      if (idempotencyRecordId) {
        const responseBody = { data: { ...updated, updatedAt: updated.updatedAt.toISOString() }, request_id: requestId };
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: { id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken },
          data: { status: "COMPLETED", responseStatus: 200, responseBody },
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
      return updated;
    });

    return NextResponse.json(
      { data: agent, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try { await releaseApiIdempotencyClaim({ recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken! }); } catch {}
    }
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2002") {
      return apiErrorResponse("CONFLICT", "An agent with this name already exists in the workspace.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const { id } = await params;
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
      if (!hasMinimumWorkspaceRole(context.membership.role, "ADMIN")) return apiErrorResponse("FORBIDDEN", "Workspace admin access is required.", 403, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const rateLimit = await consumeRateLimit(`agents:delete:${workspaceId}`, 10, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const bodyText = "";
      const claim = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/agents/${id}`, requestBody: bodyText });
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, { status: claim.statusCode, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } });
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const existingAgent = await db.aIAgent.findFirst({ where: { id, workspaceId } });
    if (!existingAgent) return apiErrorResponse("NOT_FOUND", "Agent not found.", 404, requestId);

    await db.$transaction(async (tx) => {
      await tx.aIAgent.delete({ where: { id } });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId: userId || "system",
          action: "agent.deleted",
          entityType: "AIAgent",
          entityId: id,
          metadata: { source: bearer ? "api_key" : "session", name: existingAgent.name },
        },
      });

      if (idempotencyRecordId) {
        const responseBody = { data: { success: true }, request_id: requestId };
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: { id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken },
          data: { status: "COMPLETED", responseStatus: 200, responseBody },
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      { data: { success: true }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try { await releaseApiIdempotencyClaim({ recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken! }); } catch {}
    }
    return internalApiErrorResponse(requestId);
  }
}
