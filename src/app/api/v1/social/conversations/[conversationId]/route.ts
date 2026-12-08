import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { getConversation } from "@/lib/social-inbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "social:read");
    if (!auth.context) return auth.response;

    const { conversationId } = await params;
    if (!conversationId || conversationId.length > 128) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid conversation ID", 400, requestId);
    }

    const conversation = await getConversation(auth.context.workspaceId, conversationId);
    if (!conversation) {
      return apiErrorResponse("NOT_FOUND", "Conversation not found", 404, requestId);
    }

    return NextResponse.json(
      { data: conversation, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
