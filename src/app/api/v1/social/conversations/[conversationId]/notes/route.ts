import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { addInboxNote, getConversation } from "@/lib/social-inbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noteSchema = z.object({
  content: z.string().trim().min(1).max(10000),
  isInternal: z.boolean().default(true),
}).strict();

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
      { data: conversation.notes, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(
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

    const parsed = noteSchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid note data", 400, requestId);
    }

    // Verify conversation exists and belongs to workspace
    const conversation = await db.socialConversation.findFirst({
      where: { id: conversationId, workspaceId: auth.context.workspaceId },
      select: { id: true },
    });
    if (!conversation) {
      return apiErrorResponse("NOT_FOUND", "Conversation not found", 404, requestId);
    }

    const note = await addInboxNote(auth.context.workspaceId, {
      conversationId,
      content: parsed.data.content,
      isInternal: parsed.data.isInternal,
    }, auth.context.userId);

    return NextResponse.json(
      { data: note, request_id: requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
