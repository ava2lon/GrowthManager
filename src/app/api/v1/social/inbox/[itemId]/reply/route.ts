import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { createInboxReply } from "@/lib/social-inbox/service";
import { executeReply } from "@/lib/social-inbox/reply-moderation";
import {Prisma} from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const replySchema = z.object({
  content: z.string().trim().min(1).max(63206),
  mediaAssetIds: z.array(z.string().trim().max(128)).max(10).default([]),
  execute: z.boolean().default(false), // Whether to actually send to provider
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

    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid reply data", 400, requestId);
    }

    // Verify item exists and belongs to workspace
    const item = await db.socialInboxItem.findFirst({
      where: { id: itemId, workspaceId: auth.context.workspaceId },
      select: { id: true, socialAccountId: true, status: true },
    });
    if (!item) {
      return apiErrorResponse("NOT_FOUND", "Inbox item not found", 404, requestId);
    }

    // Create the reply record (initially as DRAFT)
    const reply = await createInboxReply(auth.context.workspaceId, {
      inboxItemId: itemId,
      content: parsed.data.content,
      mediaAssetIds: parsed.data.mediaAssetIds,
    }, auth.context.userId);

    // If execute is true, actually send to provider
    if (parsed.data.execute) {
      const executionResult = await executeReply(
        auth.context.workspaceId,
        itemId,
        parsed.data.content,
        parsed.data.mediaAssetIds,
        auth.context.userId
      );

      // Update reply with execution result
      await db.socialInboxReply.update({
        where: { id: reply.id },
        data: {
          status: executionResult.success ? "SENT" : "FAILED",
          providerReplyId: executionResult.providerReplyId ?? null,
          errorCode: executionResult.errorCode ?? null,
          errorDetails: executionResult.errorMessage ? {message: executionResult.errorMessage} : Prisma.DbNull,
          publishedAt: executionResult.success ? new Date() : null,
        },
      });

      // Also update the inbox item status if it was UNREAD
      if (item.status === "UNREAD") {
        await db.socialInboxItem.update({
          where: { id: itemId },
          data: { status: "READ", updatedAt: new Date() },
        });
      }

      return NextResponse.json(
        { 
          data: { 
            ...reply, 
            status: executionResult.success ? "SENT" : "FAILED",
            providerReplyId: executionResult.providerReplyId ?? null,
            errorCode: executionResult.errorCode ?? null,
            errorDetails: executionResult.errorMessage ? {message: executionResult.errorMessage} : null,
            httpStatus: executionResult.httpStatus ?? null,
          }, 
          request_id: requestId 
        },
        { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
      );
    }

    return NextResponse.json(
      { data: reply, request_id: requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "Inbox item not found") {
      return apiErrorResponse("NOT_FOUND", "Inbox item not found", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
