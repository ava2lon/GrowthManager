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
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "EXPIRED", "CANCELLED"]).optional(),
  agentId: z.string().optional(),
  sortBy: z.enum(["createdAt", "expiresAt", "resolvedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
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
    let userId: string | null = null;
    let userRoles: string[] = [];

    if (bearer) {
      const auth = await authenticateApiKey(request, "agents:read");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getAgentWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
      userRoles = [context.membership.role];
    }

    const rateLimit = await consumeRateLimit(`agents:approvals:${workspaceId}`, 60, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { page, limit, status, agentId, sortBy, sortOrder } = query.data;

    const where: Prisma.AIAgentApprovalWhereInput = { workspaceId };
    if (status) where.status = status;
    if (agentId) where.agentId = agentId;

    // For non-admin users, filter by assigned approvals
    if (!bearer && userId && !userRoles.includes("OWNER") && !userRoles.includes("ADMIN")) {
      where.OR = [
        { assignedTo: { has: userId } },
        { assignedRoles: { hasSome: userRoles } },
      ];
    }

    const orderBy = sortBy ? { [sortBy]: sortOrder } : { createdAt: "asc" as const };

    const [approvals, total] = await Promise.all([
      db.aIAgentApproval.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          agent: { select: { id: true, name: true } },
          execution: { select: { id: true, input: true, status: true } },
          step: { select: { id: true, stepNumber: true, name: true } },
        },
      }),
      db.aIAgentApproval.count({ where }),
    ]);

    return NextResponse.json(
      { data: approvals, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
