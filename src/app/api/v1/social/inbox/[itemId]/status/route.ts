import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { updateInboxItemStatus } from "@/lib/social-inbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statusSchema = z.object({
  status: z.enum(["UNREAD", "READ", "OPEN", "RESOLVED", "ARCHIVED"]),
}).strict();

export async function PATCH(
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

    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid status data", 400, requestId);
    }

    // Verify item exists and belongs to workspace
    const item = await db.socialInboxItem.findFirst({
      where: { id: itemId, workspaceId: auth.context.workspaceId },
      select: { id: true },
    });
    if (!item) {
      return apiErrorResponse("NOT_FOUND", "Inbox item not found", 404, requestId);
    }

    await updateInboxItemStatus(auth.context.workspaceId, itemId, parsed.data.status, auth.context.userId);

    return NextResponse.json(
      { success: true, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
