import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { logModerationAction, updateModerationActionResult } from "@/lib/social-inbox/service";
import { executeModerationAction } from "@/lib/social-inbox/reply-moderation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const moderateSchema = z.object({
  socialAccountId: z.string().trim().max(128),
  action: z.enum(["REPLY", "HIDE", "DELETE", "BLOCK_USER", "REPORT", "MARK_SPAM", "LIKE", "UNLIKE", "PIN", "UNPIN"]),
  targetType: z.string().trim().min(1).max(50),
  targetId: z.string().trim().min(1).max(128),
  requestPayload: z.record(z.string(), z.unknown()).optional(),
  execute: z.boolean().default(false), // Whether to actually execute on provider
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

    const parsed = moderateSchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid moderation action data", 400, requestId);
    }

    // Verify item exists and belongs to workspace
    const item = await db.socialInboxItem.findFirst({
      where: { id: itemId, workspaceId: auth.context.workspaceId },
      select: { id: true },
    });
    if (!item) {
      return apiErrorResponse("NOT_FOUND", "Inbox item not found", 404, requestId);
    }

    // Verify social account belongs to workspace
    const socialAccount = await db.socialAccount.findFirst({
      where: { id: parsed.data.socialAccountId, workspaceId: auth.context.workspaceId },
      select: { id: true },
    });
    if (!socialAccount) {
      return apiErrorResponse("NOT_FOUND", "Social account not found", 404, requestId);
    }

    // Log the moderation action (initially as PENDING)
    const log = await logModerationAction(auth.context.workspaceId, {
      inboxItemId: itemId,
      socialAccountId: parsed.data.socialAccountId,
      action: parsed.data.action,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      requestPayload: parsed.data.requestPayload,
    }, auth.context.userId);

    // If execute is true, actually perform the action on provider
    if (parsed.data.execute) {
      const executionResult = await executeModerationAction(
        auth.context.workspaceId,
        itemId,
        parsed.data.socialAccountId,
        parsed.data.action,
        parsed.data.targetType,
        parsed.data.targetId,
        parsed.data.requestPayload,
        auth.context.userId
      );

      // Update moderation log with execution result
      await updateModerationActionResult(
        auth.context.workspaceId,
        log.id,
        executionResult.success ? "COMPLETED" : "FAILED",
        executionResult.providerActionId ?? null,
        executionResult.success ? { success: true } : null,
        executionResult.success ? undefined : executionResult.errorCode,
        executionResult.success ? undefined : { 
          message: executionResult.errorMessage,
          httpStatus: executionResult.httpStatus 
        }
      );

      return NextResponse.json(
        { 
          data: { 
            ...log, 
            status: executionResult.success ? "COMPLETED" : "FAILED",
            providerActionId: executionResult.providerActionId ?? null,
            errorCode: executionResult.errorCode ?? null,
            errorDetails: executionResult.success ? null : { 
              message: executionResult.errorMessage,
              httpStatus: executionResult.httpStatus 
            },
          }, 
          request_id: requestId 
        },
        { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
      );
    }

    return NextResponse.json(
      { data: log, request_id: requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
