import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import { jsonObjectSchema } from "@/lib/ai-agents/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  agentId: z.string().optional(),
  periodType: z.enum(["DAILY", "WEEKLY", "MONTHLY"]).optional(),
  periodStart: z.string().optional(),
  periodEnd: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["periodStart", "totalTokens", "actualCostUsd", "executionCount"]).default("periodStart"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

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

    const rateLimit = await consumeRateLimit(`agents:usage:${workspaceId}`, 60, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { agentId, periodType, periodStart, periodEnd, page, limit, sortBy, sortOrder } = query.data;

    const where: Prisma.AIAgentUsageWhereInput = { workspaceId };
    if (agentId) where.agentId = agentId;
    if (periodType) where.periodType = periodType;
    if (periodStart || periodEnd) {
      where.periodStart = {};
      if (periodStart) where.periodStart.gte = new Date(periodStart);
      if (periodEnd) where.periodStart.lte = new Date(periodEnd);
    }

    const orderBy = sortBy ? { [sortBy]: sortOrder } : { periodStart: "desc" as const };

    const [usage, total] = await Promise.all([
      db.aIAgentUsage.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          agent: { select: { id: true, name: true, purpose: true } },
        },
      }),
      db.aIAgentUsage.count({ where }),
    ]);

    // Get budgets
    const budgets = await db.aIAgentBudget.findMany({
      where: { workspaceId, agentId: agentId || undefined },
      orderBy: { periodStart: "desc" },
      take: 10,
      include: { agent: { select: { id: true, name: true } } },
    });

    // Calculate workspace totals
    const totals = await db.aIAgentUsage.aggregate({
      where: { workspaceId, periodStart: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } },
      _sum: { totalTokens: true, actualCostUsd: true, executionCount: true, successCount: true, failureCount: true },
    });

    return NextResponse.json(
      { 
        data: { 
          usage, 
          budgets,
          totals: {
            totalTokens: totals._sum.totalTokens || 0,
            totalCost: Number(totals._sum.actualCostUsd || 0),
            totalExecutions: totals._sum.executionCount || 0,
            successCount: totals._sum.successCount || 0,
            failureCount: totals._sum.failureCount || 0,
          }
        }, 
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, 
        request_id: requestId 
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
