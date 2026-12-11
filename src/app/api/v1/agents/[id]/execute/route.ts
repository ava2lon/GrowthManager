import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { claimApiIdempotency, releaseApiIdempotencyClaim } from "@/lib/api-idempotency";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import { executeAgent, ExecutionContext } from "@/lib/ai-agents/execution/engine";
import { initializeTools } from "@/lib/ai-agents/tools/index";
import { jsonObjectSchema } from "@/lib/ai-agents/validation";
import type { InputJsonValue } from "@prisma/client/runtime/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const executeSchema = z.object({
  input: jsonObjectSchema.default({}),
  idempotencyKey: z.string().optional(),
  enabledTools: z.array(z.string()).optional(),
  toolPermissions: jsonObjectSchema.optional(),
  stream: z.boolean().default(false),
});

async function getAgentWorkspaceContext() {
  const context = await requireWorkspaceContext();
  if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return null;
  return context;
}

async function checkBudget(workspaceId: string, agentId: string, estimatedTokens: number, estimatedCost: number): Promise<{ allowed: boolean; reason?: string }> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Check agent-level budgets
  const agentBudgets = await db.aIAgentBudget.findMany({
    where: {
      workspaceId,
      agentId,
      periodEnd: { gte: now },
      enforceHardLimit: true,
    },
  });

  for (const budget of agentBudgets) {
    const tokensUsed = budget.tokensUsed;
    const costUsed = Number(budget.costUsedUsd);
    const executionsUsed = budget.executionsUsed;

    // Estimate new usage
    const newTokensUsed = tokensUsed + estimatedTokens;
    const newCostUsed = costUsed + estimatedCost;
    const newExecutionsUsed = executionsUsed + 1;

    if (budget.tokenLimit && newTokensUsed > budget.tokenLimit) {
      return { allowed: false, reason: `Token budget exceeded (${newTokensUsed}/${budget.tokenLimit})` };
    }
    if (budget.costLimitUsd && newCostUsed > Number(budget.costLimitUsd)) {
      return { allowed: false, reason: `Cost budget exceeded ($${newCostUsed.toFixed(2)}/$${Number(budget.costLimitUsd).toFixed(2)})` };
    }
    if (budget.executionLimit && newExecutionsUsed > budget.executionLimit) {
      return { allowed: false, reason: `Execution budget exceeded (${newExecutionsUsed}/${budget.executionLimit})` };
    }

    // Check alert threshold
    if (budget.tokenLimit && !budget.alertSent && newTokensUsed >= budget.tokenLimit * (budget.alertThresholdPercent / 100)) {
      await db.aIAgentBudget.update({
        where: { id: budget.id },
        data: { alertSent: true, alertSentAt: new Date() },
      });
    }
  }

  return { allowed: true };
}

async function updateBudgetUsage(workspaceId: string, agentId: string | null, tokens: { prompt: number; completion: number; total: number }, cost: number) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Update monthly budget
  await db.aIAgentBudget.upsert({
    where: { workspaceId_agentId_periodType_periodStart: { workspaceId, agentId: agentId || "", periodType: "MONTHLY", periodStart: monthStart } },
    create: { workspaceId, agentId: agentId || undefined, periodType: "MONTHLY", periodStart: monthStart, periodEnd: new Date(now.getFullYear(), now.getMonth() + 1, 0), tokensUsed: tokens.total, costUsedUsd: cost, executionsUsed: 1 },
    update: { tokensUsed: { increment: tokens.total }, costUsedUsd: { increment: cost }, executionsUsed: { increment: 1 } },
  });

  // Update daily budget
  await db.aIAgentBudget.upsert({
    where: { workspaceId_agentId_periodType_periodStart: { workspaceId, agentId: agentId || "", periodType: "DAILY", periodStart: dayStart } },
    create: { workspaceId, agentId: agentId || undefined, periodType: "DAILY", periodStart: dayStart, periodEnd: dayStart, tokensUsed: tokens.total, costUsedUsd: cost, executionsUsed: 1 },
    update: { tokensUsed: { increment: tokens.total }, costUsedUsd: { increment: cost }, executionsUsed: { increment: 1 } },
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;
  let executionId: string | null = null;

  try {
    const { id } = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "agents:execute");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getAgentWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return apiErrorResponse("FORBIDDEN", "Workspace member access is required.", 403, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const rateLimit = await consumeRateLimit(`agents:execute:${workspaceId}`, 20, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const bodyText = await request.text();
    if (bodyText.length > MAX_BODY_BYTES) return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 64 KiB limit.", 413, requestId);

    let parsedBody: unknown;
    try { parsedBody = JSON.parse(bodyText); } catch { return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId); }

    const parsed = executeSchema.safeParse(parsedBody);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid execution parameters.", 400, requestId);

    const agent = await db.aIAgent.findFirst({ where: { id, workspaceId } });
    if (!agent) return apiErrorResponse("NOT_FOUND", "Agent not found.", 404, requestId);

    if (agent.status !== "ACTIVE") return apiErrorResponse("FORBIDDEN", `Agent is ${agent.status.toLowerCase()} and cannot be executed.`, 403, requestId);

    // Check budget before execution
    const budgetCheck = await checkBudget(workspaceId, agent.id, agent.maxTokensPerExecution, 10); // Estimate cost
    if (!budgetCheck.allowed) {
      return apiErrorResponse("FORBIDDEN", budgetCheck.reason || "Budget exceeded", 403, requestId);
    }

    // Handle idempotency for API key requests
    if (bearer && parsed.data.idempotencyKey) {
      const idempotencyKey = parsed.data.idempotencyKey;
      if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "Invalid idempotency key format.", 400, requestId);
      }
      const claim = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "POST", route: `/api/v1/agents/${id}/execute`, requestBody: bodyText });
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, { status: claim.statusCode, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } });
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    // Initialize tools
    initializeTools();

    // Create execution record
    const execution = await db.aIAgentExecution.create({
      data: {
        workspaceId,
        agentId: agent.id,
        initiatedBy: userId || "system",
        initiationType: bearer ? "api" : "dashboard",
        status: "RUNNING",
        input: parsed.data.input as InputJsonValue,
        modelProvider: agent.modelProvider,
        modelName: agent.modelName,
        modelSettings: agent.modelSettings as InputJsonValue,
        agentVersion: agent.version,
        idempotencyKey: parsed.data.idempotencyKey || undefined,
      },
    });
    executionId = execution.id;

    // Build execution context
    const executionContext: ExecutionContext = {
      workspaceId,
      agentId: agent.id,
      executionId: execution.id,
      userId: userId || "system",
      agentVersion: agent.version,
      modelProvider: agent.modelProvider,
      modelName: agent.modelName,
      modelSettings: agent.modelSettings as ExecutionContext["modelSettings"],
      input: { ...parsed.data.input, enabledTools: parsed.data.enabledTools || agent.enabledTools, toolPermissions: parsed.data.toolPermissions || agent.toolPermissions } as ExecutionContext["input"],
      maxSteps: agent.maxSteps,
      maxDurationSeconds: agent.maxDurationSeconds,
      maxTokensPerExecution: agent.maxTokensPerExecution,
      maxToolCallsPerExecution: agent.maxToolCallsPerExecution,
      requireApprovalFor: agent.requireApprovalFor,
      canDelegate: agent.canDelegate,
      maxDelegationDepth: agent.maxDelegationDepth,
      delegationDepth: agent.delegationDepth,
    };

    // Execute the agent
    const result = await executeAgent(executionContext);

    // Update execution record with results
    const finalStatus = result.success ? "SUCCEEDED" : "FAILED";
    await db.aIAgentExecution.update({
      where: { id: execution.id },
      data: {
        status: finalStatus,
        output: result.finalOutput as InputJsonValue,
        errorMessage: result.error,
        errorCode: result.errorCode,
        totalTokens: result.totalTokens.total,
        promptTokens: result.totalTokens.prompt,
        completionTokens: result.totalTokens.completion,
        actualCostUsd: result.totalCost,
        completedAt: new Date(),
        steps: { createMany: { data: result.steps.map((s, i) => ({
          workspaceId,
          executionId: execution.id,
          stepNumber: s.stepNumber,
          type: s.type,
          name: s.name,
          status: s.status,
          input: s.input as InputJsonValue,
          output: s.output as InputJsonValue,
          modelProvider: s.type === "MODEL_CALL" ? agent.modelProvider : undefined,
          modelName: s.type === "MODEL_CALL" ? agent.modelName : undefined,
          promptTokens: s.tokens?.prompt || 0,
          completionTokens: s.tokens?.completion || 0,
          totalTokens: s.tokens?.total || 0,
          estimatedCostUsd: s.cost || 0,
          toolName: s.type === "TOOL_CALL" ? s.name : undefined,
          toolCategory: s.type === "TOOL_CALL" ? "CUSTOM" : undefined,
          toolInput: s.type === "TOOL_CALL" ? s.input as InputJsonValue : undefined,
          toolOutput: s.type === "TOOL_CALL" ? s.output as InputJsonValue : undefined,
          toolDurationMs: s.durationMs,
        })) }},
      },
    });

    // Create tool execution records
    if (result.steps.some(s => s.type === "TOOL_CALL")) {
      for (const step of result.steps.filter(s => s.type === "TOOL_CALL")) {
        await db.aIAgentToolExecution.create({
          data: {
            workspaceId,
            executionId: execution.id,
            stepId: step.stepNumber.toString(),
            toolId: step.name, // Using tool name as ID for now
            toolName: step.name,
            status: step.status === "SUCCEEDED" ? "SUCCEEDED" : "FAILED",
            input: step.input as InputJsonValue,
            output: step.output as InputJsonValue,
            errorCode: step.errorCode,
            errorMessage: step.error,
            durationMs: step.durationMs,
          },
        });
      }
    }

    // Update budget usage
    await updateBudgetUsage(workspaceId, agent.id, result.totalTokens, result.totalCost);

    // Update usage aggregates
    await db.aIAgentUsage.upsert({
      where: { workspaceId_agentId_periodStart: { workspaceId, agentId: agent.id, periodStart: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } },
      create: {
        workspaceId,
        agentId: agent.id,
        periodStart: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        periodEnd: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0),
        executionCount: 1,
        successCount: result.success ? 1 : 0,
        failureCount: result.success ? 0 : 1,
        promptTokens: result.totalTokens.prompt,
        completionTokens: result.totalTokens.completion,
        totalTokens: result.totalTokens.total,
        estimatedCostUsd: result.totalCost,
        actualCostUsd: result.totalCost,
        toolCallCount: result.steps.filter(s => s.type === "TOOL_CALL").length,
        toolSuccessCount: result.steps.filter(s => s.type === "TOOL_CALL" && s.status === "SUCCEEDED").length,
        toolFailureCount: result.steps.filter(s => s.type === "TOOL_CALL" && s.status === "FAILED").length,
        avgDurationMs: result.durationMs,
        p50DurationMs: result.durationMs,
        p95DurationMs: result.durationMs,
        p99DurationMs: result.durationMs,
      },
      update: {
        executionCount: { increment: 1 },
        successCount: { increment: result.success ? 1 : 0 },
        failureCount: { increment: result.success ? 0 : 1 },
        promptTokens: { increment: result.totalTokens.prompt },
        completionTokens: { increment: result.totalTokens.completion },
        totalTokens: { increment: result.totalTokens.total },
        estimatedCostUsd: { increment: result.totalCost },
        actualCostUsd: { increment: result.totalCost },
        toolCallCount: { increment: result.steps.filter(s => s.type === "TOOL_CALL").length },
        toolSuccessCount: { increment: result.steps.filter(s => s.type === "TOOL_CALL" && s.status === "SUCCEEDED").length },
        toolFailureCount: { increment: result.steps.filter(s => s.type === "TOOL_CALL" && s.status === "FAILED").length },
      },
    });

    // Handle idempotency completion
    if (idempotencyRecordId) {
      await db.apiIdempotencyRecord.updateMany({
        where: { id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken },
        data: { status: "COMPLETED", responseStatus: result.success ? 200 : 500, responseBody: { success: result.success, executionId: execution.id, request_id: requestId } },
      });
    }

    // Activity log
    await db.activityLog.create({
      data: {
        workspaceId,
        userId: userId || "system",
        action: "agent.executed",
        entityType: "AIAgentExecution",
        entityId: execution.id,
        metadata: { agentId: agent.id, agentName: agent.name, success: result.success, tokens: result.totalTokens.total, cost: result.totalCost },
      },
    });

    return NextResponse.json(
      { data: { executionId: execution.id, ...result }, request_id: requestId },
      { status: result.success ? 200 : 500, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (e) {
    // Clean up on error
    if (executionId) {
      try {
        await db.aIAgentExecution.update({
          where: { id: executionId },
          data: { status: "FAILED", errorMessage: e instanceof Error ? e.message : "Execution failed", errorCode: "EXECUTION_ERROR", completedAt: new Date() },
        });
      } catch {}
    }
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try { await releaseApiIdempotencyClaim({ recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken! }); } catch {}
    }
    console.error("Agent execution error:", e);
    return internalApiErrorResponse(requestId);
  }
}
