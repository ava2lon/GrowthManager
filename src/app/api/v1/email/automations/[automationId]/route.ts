import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { getWebsiteWorkspaceContext } from "@/lib/websites/access";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]),
}).strict();

type RouteContext = { params: Promise<{ automationId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const requestId = createRequestId();
  try {
    const workspaceContext = await getWebsiteWorkspaceContext();
    if (!workspaceContext || !hasMinimumWorkspaceRole(workspaceContext.membership.role, "MEMBER")) {
      return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
    }
    const { automationId } = await context.params;
    const automation = await db.emailAutomation.findFirst({
      where: { id: automationId, workspaceId: workspaceContext.workspace.id },
      select: {
        id: true, name: true, description: true, triggerType: true, triggerConfig: true,
        status: true, actionsJson: true, entryCriteriaJson: true, exitCriteriaJson: true,
        campaignId: true, frequencyCap: true, frequencyPeriod: true, maxExecutions: true,
        executionCount: true, lastExecutedAt: true, createdAt: true, updatedAt: true,
      },
    });
    if (!automation) return apiErrorResponse("NOT_FOUND", "Automation not found.", 404, requestId);
    return NextResponse.json({ data: automation, request_id: requestId }, { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } });
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  try {
    const workspaceContext = await getWebsiteWorkspaceContext();
    if (!workspaceContext || !hasMinimumWorkspaceRole(workspaceContext.membership.role, "ADMIN")) {
      return apiErrorResponse("FORBIDDEN", "Workspace administrator access is required.", 403, requestId);
    }
    const { automationId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid automation status.", 400, requestId);

    const automation = await db.emailAutomation.findFirst({
      where: { id: automationId, workspaceId: workspaceContext.workspace.id },
      select: { id: true, status: true, actionsJson: true },
    });
    if (!automation) return apiErrorResponse("NOT_FOUND", "Automation not found.", 404, requestId);

    if (parsed.data.status === "ACTIVE") {
      if (!Array.isArray(automation.actionsJson) || automation.actionsJson.length === 0) {
        return apiErrorResponse("VALIDATION_ERROR", "Add at least one automation action before activation.", 409, requestId);
      }
      const integration = await db.integration.findFirst({
        where: { workspaceId: workspaceContext.workspace.id, provider: "resend", status: "CONNECTED", credentialsEncrypted: { not: null } },
        select: { id: true },
      });
      if (!integration) return apiErrorResponse("PRECONDITION_FAILED", "Connect a valid Resend integration before activating email automations.", 409, requestId);
    }

    const updated = await db.emailAutomation.updateMany({
      where: { id: automationId, workspaceId: workspaceContext.workspace.id },
      data: { status: parsed.data.status },
    });
    if (updated.count !== 1) return apiErrorResponse("NOT_FOUND", "Automation not found.", 404, requestId);
    const result = await db.emailAutomation.findFirst({
      where: { id: automationId, workspaceId: workspaceContext.workspace.id },
      select: { id: true, status: true, updatedAt: true },
    });
    return NextResponse.json({ data: result, request_id: requestId }, { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } });
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
