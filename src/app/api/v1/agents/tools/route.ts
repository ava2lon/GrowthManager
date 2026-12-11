import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { consumeRateLimit } from "@/lib/rate-limit";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { z } from "zod";
import { jsonObjectSchema } from "@/lib/ai-agents/validation";
import { getToolDefinitions } from "@/lib/ai-agents/tools/index";
import type { ToolDefinition } from "@/lib/ai-agents/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  category: z.enum(["CRM", "EMAIL", "SOCIAL", "ANALYTICS", "SEO", "N8N", "BILLING", "KNOWLEDGE", "MEMORY", "WEB", "CUSTOM"]).optional(),
  enabledOnly: z.coerce.boolean().default(false),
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

    const rateLimit = await consumeRateLimit(`agents:tools:${workspaceId}`, 60, 60);
    if (!rateLimit.allowed) {
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Rate limit exceeded", request_id: requestId } }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(Math.max(1, rateLimit.retryAfter)), "X-Request-Id": requestId },
      });
    }

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { category, enabledOnly } = query.data;

    // Get tool definitions from registry
    const toolDefs: ToolDefinition[] = getToolDefinitions();

    let filtered = toolDefs;
    if (category) {
      filtered = filtered.filter((t) => t.category === category);
    }
    if (enabledOnly) {
      filtered = filtered.filter((t) => t.isEnabled && t.availableForAgents);
    }

    // Also get workspace-registered tools
    const workspaceTools = await db.aIAgentTool.findMany({
      where: { workspaceId },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(
      { 
        data: { 
          builtIn: filtered, 
          workspace: workspaceTools 
        }, 
        request_id: requestId 
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
