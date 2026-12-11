import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { createPublishingTarget } from "@/lib/social-publishing/complete-publishing";
import { claimApiIdempotency, releaseApiIdempotencyClaim } from "@/lib/api-idempotency";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createTargetSchema = z.object({
  contentPostId: z.string().trim().min(1).max(128),
  socialAccountId: z.string().trim().min(1).max(128),
  provider: z.enum(["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "TIKTOK", "YOUTUBE", "PINTEREST"]),
  metadata: z.record(z.string(), z.unknown()).default({}),
}).strict();

export async function POST(request: Request) {
  const requestId = createRequestId();
  let claim: { recordId: string; leaseToken: string; workspaceId: string } | null = null;
  
  try {
    const auth = await authenticateApiKey(request, "social:write");
    if (!auth.context) return auth.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid JSON body", 400, requestId);
    }

    const parsed = createTargetSchema.safeParse(body);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid request data", 400, requestId);
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    if (!idempotencyKey || !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
      return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required.", 400, requestId);
    }

    const workspaceId = auth.context.workspaceId;
    const acquired = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "POST", route: "/api/v1/social/publishing/targets", requestBody: JSON.stringify(body) });
    if (acquired.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
    if (acquired.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
    if (acquired.kind === "REPLAY") return NextResponse.json(acquired.body, { status: acquired.statusCode, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } });
    claim = { recordId: acquired.recordId, leaseToken: acquired.leaseToken, workspaceId };

    const result = await createPublishingTarget(
      workspaceId,
      parsed.data.contentPostId,
      parsed.data.socialAccountId,
      parsed.data.provider,
      parsed.data.metadata
    );

    if ("error" in result) {
      await releaseApiIdempotencyClaim({ recordId: claim.recordId, workspaceId, leaseToken: claim.leaseToken });
      claim = null;
      return apiErrorResponse("VALIDATION_ERROR", result.error, 400, requestId);
    }

    const responseBody = { data: { targetId: result.targetId, status: "DRAFT" }, request_id: requestId };
    const completed = await claimApiIdempotency({ workspaceId, idempotencyKey, method: "POST", route: "/api/v1/social/publishing/targets", requestBody: JSON.stringify(body) });
    // Mark idempotency as completed
    await db.apiIdempotencyRecord.updateMany({
      where: { id: claim.recordId, workspaceId, status: "PROCESSING", leaseToken: claim.leaseToken },
      data: { status: "COMPLETED", responseStatus: 201, responseBody },
    });
    claim = null;

    return NextResponse.json(responseBody, { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } });
  } catch (error) {
    if (claim) await releaseApiIdempotencyClaim({ recordId: claim.recordId, workspaceId: claim.workspaceId, leaseToken: claim.leaseToken }).catch(() => undefined);
    return internalApiErrorResponse(requestId);
  }
}
