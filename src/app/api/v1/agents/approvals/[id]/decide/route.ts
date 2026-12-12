import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";

function toJsonInput(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined) return undefined;
  const serialized = JSON.stringify(value);
  return serialized === undefined ? undefined : JSON.parse(serialized) as Prisma.InputJsonValue;
}
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import { executeAgent, ExecutionContext } from "@/lib/ai-agents/execution/engine";
import { initializeTools } from "@/lib/ai-agents/tools/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16 * 1024;

const decideSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  resolution: z.string().max(2000).optional(),
});

async function getAgentWorkspaceContext() {
  const context = await requireWorkspaceContext();
  if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return null;
  return context;
}

type ApprovalWithRelations = Prisma.AIAgentApprovalGetPayload<{include: {execution: true; step: true; agent: true}}>;

async function checkApprovalAccess(approval: ApprovalWithRelations, userId: string, userRoles: string[], bearer: boolean): Promise<boolean> {
  if (bearer) return true; // API keys with proper scope can decide
  
  if (approval.assignedTo.includes(userId)) return true;
  if (approval.assignedRoles.some((role: string) => userRoles.includes(role))) return true;
  if (userRoles.includes("OWNER") || userRoles.includes("ADMIN")) return true;
  
  return false;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  try {
    const { id } = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;
    let userRoles: string[] = [];

    if (bearer) {
      const auth = await authenticateApiKey(request, "agents:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getAgentWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
      userRoles = [context.membership.role];
    }

    const rateLimit = await consumeRateLimit(`agents:approvals:decide:${workspaceId}`, 30, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const bodyText = await request.text();
    if (bodyText.length > MAX_BODY_BYTES) return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 16 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try { parsedBody = JSON.parse(bodyText); } catch { return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId); }

    const parsed = decideSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid decision parameters.", 400, requestId);

    // Get approval
    const approval = await db.aIAgentApproval.findFirst({
      where: { id, workspaceId },
      include: { execution: true, step: true, agent: true },
    });

    if (!approval) return apiErrorResponse("NOT_FOUND", "Approval not found.", 404, requestId);

    // Check access
    const hasAccess = await checkApprovalAccess(approval, userId || "", userRoles, bearer);
    if (!hasAccess) return apiErrorResponse("FORBIDDEN", "You are not authorized to decide this approval.", 403, requestId);

    // Check status
    if (approval.status !== "PENDING") {
      return apiErrorResponse("CONFLICT", `Approval already ${approval.status.toLowerCase()}.`, 409, requestId);
    }

    // Check expiration
    if (approval.expiresAt && approval.expiresAt < new Date()) {
      return apiErrorResponse("CONFLICT", "Approval has expired.", 409, requestId);
    }

    // Verify payload hasn't changed
    const { ApprovalService: ApprovalServiceClass } = await import("@/lib/ai-agents/approvals");
    const payloadValid = await ApprovalServiceClass.validateApprovalPayload(id, approval.actionPayload as Parameters<typeof ApprovalServiceClass.validateApprovalPayload>[1]);
    if (!payloadValid) {
      return apiErrorResponse("CONFLICT", "Action payload has been modified since approval was requested.", 409, requestId);
    }

    // Make decision
    await ApprovalServiceClass.decideApproval({
      approvalId: id,
      decision: parsed.data.decision,
      resolvedBy: userId || "api",
      resolution: parsed.data.resolution,
    });

    // If approved, resume execution
    if (parsed.data.decision === "APPROVED") {
      initializeTools();
      
      // Get execution context to resume
      const execution = await db.aIAgentExecution.findUnique({
        where: { id: approval.executionId },
        include: { agent: true },
      });

      if (execution && execution.status === "WAITING_APPROVAL") {
        const agent = execution.agent;
        
        const executionContext: ExecutionContext = {
          workspaceId,
          agentId: agent.id,
          executionId: execution.id,
          userId: userId || "system",
          agentVersion: agent.version,
          modelProvider: agent.modelProvider,
          modelName: agent.modelName,
          modelSettings: (agent.modelSettings ?? {}) as ExecutionContext["modelSettings"],
          input: (execution.input ?? {}) as ExecutionContext["input"],
          maxSteps: agent.maxSteps,
          maxDurationSeconds: agent.maxDurationSeconds,
          maxTokensPerExecution: agent.maxTokensPerExecution,
          maxToolCallsPerExecution: agent.maxToolCallsPerExecution,
          requireApprovalFor: agent.requireApprovalFor,
          canDelegate: agent.canDelegate,
          maxDelegationDepth: agent.maxDelegationDepth,
          delegationDepth: agent.delegationDepth,
        };

        // Resume execution (in background)
        executeAgent(executionContext).then(async (result) => {
          const finalStatus = result.success ? "SUCCEEDED" : "FAILED";
          await db.aIAgentExecution.update({
            where: { id: execution.id },
            data: {
              status: finalStatus,
              output: toJsonInput(result.finalOutput),
              errorMessage: result.error,
              errorCode: result.errorCode,
              totalTokens: result.totalTokens.total,
              promptTokens: result.totalTokens.prompt,
              completionTokens: result.totalTokens.completion,
              actualCostUsd: result.totalCost,
              completedAt: new Date(),
              steps: { createMany: { data: result.steps.map((s, i) => ({
                workspaceId,
                stepNumber: s.stepNumber,
                type: s.type,
                name: s.name,
                status: s.status,
                input: toJsonInput(s.input) ?? {},
                output: toJsonInput(s.output),
                errorMessage: s.error,
                errorCode: s.errorCode,
                durationMs: s.durationMs,
                promptTokens: s.tokens?.prompt || 0,
                completionTokens: s.tokens?.completion || 0,
                totalTokens: s.tokens?.total || 0,
                estimatedCostUsd: s.cost || 0,
              })) }},
            },
          });
        }).catch(console.error);
      }
    }

    // Activity log
    await db.activityLog.create({
      data: {
        workspaceId,
        userId: userId || "api",
        action: `approval.${parsed.data.decision.toLowerCase()}`,
        entityType: "AIAgentApproval",
        entityId: id,
        metadata: { actionType: approval.actionType, executionId: approval.executionId, agentId: approval.agentId },
      },
    });

    return NextResponse.json(
      { data: { success: true, decision: parsed.data.decision }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (e) {
    if (typeof e === "object" && e !== null && "message" in e) {
      const msg = (e as Error).message;
      if (msg.includes("already") || msg.includes("expired") || msg.includes("modified")) {
        return apiErrorResponse("CONFLICT", msg, 409, requestId);
      }
      if (msg.includes("not found")) {
        return apiErrorResponse("NOT_FOUND", msg, 404, requestId);
      }
    }
    return internalApiErrorResponse(requestId);
  }
}
