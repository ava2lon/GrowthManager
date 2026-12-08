import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { assignInboxItem } from "@/lib/social-inbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const assignSchema = z.object({
  assignedToUserId: z.string().trim().max(128).optional(),
  assignedToTeamId: z.string().trim().max(128).optional(),
  assignmentType: z.enum(["USER", "TEAM", "UNASSIGNED"]),
}).strict();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "social:write");
    if (!auth.context) return auth.response;

    const { itemId } = await params;
    if (!itemId || itemId.length > 128) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid item ID", 400, requestId);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid JSON body", 400, requestId);
    }

    const parsed = assignSchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid assignment data", 400, requestId);
    }

    // Verify item exists and belongs to workspace
    const item = await db.socialInboxItem.findFirst({
      where: { id: itemId, workspaceId: auth.context.workspaceId },
      select: { id: true },
    });
    if (!item) {
      return apiErrorResponse("NOT_FOUND", "Inbox item not found", 404, requestId);
    }

    // Verify assigned user exists in workspace if provided
    if (parsed.data.assignedToUserId) {
      const membership = await db.workspaceMembership.findFirst({
        where: { userId: parsed.data.assignedToUserId, workspaceId: auth.context.workspaceId },
        select: { userId: true },
      });
      if (!membership) {
        return apiErrorResponse("VALIDATION_ERROR", "Assigned user is not a member of this workspace", 400, requestId);
      }
    }

    await assignInboxItem(auth.context.workspaceId, {
      inboxItemId: itemId,
      assignedToUserId: parsed.data.assignedToUserId,
      assignedToTeamId: parsed.data.assignedToTeamId,
      assignmentType: parsed.data.assignmentType,
    }, auth.context.userId);

    return NextResponse.json(
      { success: true, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
