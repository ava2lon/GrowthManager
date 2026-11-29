import {NextResponse} from "next/server";
import {z} from "zod";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {createLinkedInDraftInTransaction, SocialDraftCreateError} from "@/lib/social-draft-creation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16 * 1024;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,128}$/;
const schema = z.object({
  provider: z.literal("LINKEDIN"),
  accountIds: z.array(z.string().trim().min(1).max(128)).min(1).max(10),
  body: z.string().trim().min(1).max(3000),
}).strict();

async function readBody(request: Request): Promise<
  {kind: "OK"; text: string} | {kind: "TOO_LARGE"} | {kind: "INVALID_UTF8"}
> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null && /^\d+$/.test(declaredLength) && Number(declaredLength) > MAX_BODY_BYTES) {
    await request.body?.cancel().catch(() => undefined);
    return {kind: "TOO_LARGE"};
  }
  if (!request.body) return {kind: "OK", text: ""};
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return {kind: "TOO_LARGE"};
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return {kind: "OK", text: new TextDecoder("utf-8", {fatal: true}).decode(bytes)};
  } catch {
    return {kind: "INVALID_UTF8"};
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  let claim: {recordId: string; leaseToken: string; workspaceId: string} | null = null;
  try {
    const auth = await authenticateApiKey(request, "social:write");
    if (!auth.context) return auth.response;

    const body = await readBody(request);
    if (body.kind === "TOO_LARGE") {
      return apiErrorResponse("VALIDATION_ERROR", "Request body exceeds the 16 KiB limit.", 413, requestId);
    }
    if (body.kind === "INVALID_UTF8") {
      return apiErrorResponse("VALIDATION_ERROR", "Request body must contain valid UTF-8.", 400, requestId);
    }

    let raw: unknown;
    try {
      raw = JSON.parse(body.text);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Provide a LinkedIn provider, 1–10 account IDs and post text up to 3,000 characters.", 400, requestId);
    }
    if (new Set(parsed.data.accountIds).size !== parsed.data.accountIds.length) {
      return apiErrorResponse("VALIDATION_ERROR", "Duplicate LinkedIn account IDs are not allowed.", 400, requestId);
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    if (!idempotencyKey || !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required.", 400, requestId);
    }

    const workspaceId = auth.context.workspaceId;
    const acquired = await claimApiIdempotency({
      workspaceId,
      idempotencyKey,
      method: "POST",
      route: "/api/v1/social/drafts",
      requestBody: body.text,
    });
    if (acquired.kind === "CONFLICT") {
      return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
    }
    if (acquired.kind === "IN_PROGRESS") {
      return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
    }
    if (acquired.kind === "REPLAY") {
      return NextResponse.json(acquired.body, {
        status: acquired.statusCode,
        headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"},
      });
    }
    claim = {recordId: acquired.recordId, leaseToken: acquired.leaseToken, workspaceId};

    const responseBody = await db.$transaction(async (tx) => {
      const created = await createLinkedInDraftInTransaction(tx, {
        workspaceId,
        actorUserId: null,
        accountIds: parsed.data.accountIds,
        body: parsed.data.body,
      });
      const response = {
        data: {...created, createdAt: created.createdAt.toISOString()},
        request_id: requestId,
      };
      const completed = await tx.apiIdempotencyRecord.updateMany({
        where: {
          id: claim!.recordId,
          workspaceId,
          status: "PROCESSING",
          leaseToken: claim!.leaseToken,
        },
        data: {status: "COMPLETED", responseStatus: 201, responseBody: response},
      });
      if (completed.count !== 1) throw new Error("Idempotency claim lost before commit.");
      return response;
    });

    claim = null;
    return NextResponse.json(responseBody, {
      status: 201,
      headers: {"Cache-Control": "no-store", "X-Request-Id": requestId},
    });
  } catch (error) {
    if (claim) {
      await releaseApiIdempotencyClaim({
        recordId: claim.recordId,
        workspaceId: claim.workspaceId,
        leaseToken: claim.leaseToken,
      }).catch(() => undefined);
    }
    if (error instanceof SocialDraftCreateError) {
      return apiErrorResponse(
        error.status === 409 ? "CONFLICT" : error.status === 404 ? "NOT_FOUND" : "VALIDATION_ERROR",
        error.message,
        error.status,
        requestId,
      );
    }
    return internalApiErrorResponse(requestId);
  }
}
