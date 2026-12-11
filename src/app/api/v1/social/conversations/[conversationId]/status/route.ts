import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { updateInboxItemStatus } from "@/lib/social-inbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statusSchema = z.object({
  status: z.enum(["OPEN", "PENDING", "RESOLVED", "ARCHIVED"]),
}).strict();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "social:write");
    if (!auth.context) return auth.response;

    const { conversationId } = await params;
    if (!conversationId || conversationId.length > 128) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid conversation ID", 400, requestId);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid JSON body", 400, requestId);
    }

    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid status data", 400, requestId);
    }

    // Verify conversation exists and belongs to workspace
    const conversation = await db.socialConversation.findFirst({
      where: { id: conversationId, workspaceId: auth.context.workspaceId },
      select: { id: true },
    });
    if (!conversation) {
      return apiErrorResponse("NOT_FOUND", "Conversation not found", 404, requestId);
    }

    await db.socialConversation.update({
      where: { id: conversationId },
      data: { status: parsed.data.status, updatedAt: new Date() },
    });

    // Also update all items in the conversation
    const itemStatusMap: Record<string, "UNREAD" | "READ" | "OPEN" | "RESOLVED" | "ARCHIVED"> = {
      OPEN: "OPEN",
      PENDING: "OPEN",
      RESOLVED: "RESOLVED",
      ARCHIVED: "ARCHIVED",
    };

    const itemStatus = itemStatusMap[parsed.data.status];
    if (itemStatus) {
      await db.socialInboxItem.updateMany({
        where: { workspaceId: auth.context.workspaceId, conversation: { id: conversationId }, status: { notIn: ["RESOLVED", "ARCHIVED"] } },
        data: { status: itemStatus, updatedAt: new Date() },
      });
    }

    return NextResponse.json(
      { success: true, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
