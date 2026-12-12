import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["PENDING", "RUNNING", "WAITING_APPROVAL", "WAITING_TOOL", "SUCCEEDED", "FAILED", "CANCELLED", "PARTIAL"]).optional(),
  sortBy: z.enum(["createdAt", "startedAt", "completedAt", "durationMs"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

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

    const rateLimit = await consumeRateLimit(`agents:executions:${workspaceId}`, 60, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const agent = await db.aIAgent.findFirst({ where: { id, workspaceId } });
    if (!agent) return apiErrorResponse("NOT_FOUND", "Agent not found.", 404, requestId);

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { page, limit, status, sortBy, sortOrder } = query.data;

    const where: Prisma.AIAgentExecutionWhereInput = { agentId: id };
    if (status) where.status = status;

    const orderBy: Prisma.AIAgentExecutionOrderByWithRelationInput = sortBy
      ? { [sortBy]: sortOrder }
      : { startedAt: "desc" };

    const [executions, total] = await Promise.all([
      db.aIAgentExecution.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          steps: { orderBy: { stepNumber: "asc" } },
          _count: { select: { toolExecutions: true, approvals: true, steps: true } },
        },
      }),
      db.aIAgentExecution.count({ where }),
    ]);

    return NextResponse.json(
      { data: executions, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
