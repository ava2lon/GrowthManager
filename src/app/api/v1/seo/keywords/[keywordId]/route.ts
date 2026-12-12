import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoKeywordUpdateSchema} from "@/lib/seo/validation";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

async function readBody(request: Request): Promise<string> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 16 * 1024) {
        await reader.cancel().catch(() => undefined);
        throw new Error("Request body too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(body);
}

export async function GET(
  request: Request,
  {params}: {params: Promise<{keywordId: string}>}
) {
  const requestId = createRequestId();
  try {
    const {keywordId} = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:read");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const {searchParams} = new URL(request.url);
    const historyDays = parseInt(searchParams.get("historyDays") || "90", 10);

    const keyword = await db.sEOKeyword.findFirst({
      where: {id: keywordId, workspaceId},
      include: {
        group: {select: {id: true, name: true, color: true}},
        property: {select: {id: true, name: true, domain: true}},
        observations: {
          where: {date: {gte: new Date(Date.now() - historyDays * 24 * 60 * 60 * 1000)}},
          orderBy: {date: "asc"},
        },
        landingPage: {select: {id: true, url: true, title: true, httpStatus: true}},
      },
    });

    if (!keyword) {
      return apiErrorResponse("NOT_FOUND", "Keyword not found.", 404, requestId);
    }

    return NextResponse.json(
      {
        data: {
          id: keyword.id,
          projectId: keyword.projectId,
          propertyId: keyword.propertyId,
          groupId: keyword.groupId,
          group: keyword.group,
          property: keyword.property,
          keyword: keyword.keyword,
          normalizedKeyword: keyword.normalizedKeyword,
          intent: keyword.intent,
          language: keyword.language,
          country: keyword.country,
          searchVolume: keyword.searchVolume,
          difficulty: keyword.difficulty,
          cpc: keyword.cpc,
          targetUrl: keyword.targetUrl,
          tags: keyword.tags,
          notes: keyword.notes,
          isTracked: keyword.isTracked,
          lastObservedAt: keyword.lastObservedAt?.toISOString() || null,
          currentPosition: keyword.currentPosition,
          bestPosition: keyword.bestPosition,
          observations: keyword.observations.map((o) => ({
            id: o.id,
            date: o.date.toISOString(),
            position: o.position,
            url: o.url,
            searchVolume: o.searchVolume,
            clicks: o.clicks,
            impressions: o.impressions,
            ctr: o.ctr,
            source: o.source,
            device: o.device,
            country: o.country,
          })),
          landingPage: keyword.landingPage,
          createdAt: keyword.createdAt.toISOString(),
          updatedAt: keyword.updatedAt.toISOString(),
        },
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PATCH(
  request: Request,
  {params}: {params: Promise<{keywordId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {keywordId} = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const bodyText = await readBody(request);
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }

    const parsed = seoKeywordUpdateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid keyword details.", 400, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "PATCH", route: `/api/v1/seo/keywords/${keywordId}`, requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const keyword = await db.$transaction(async (tx) => {
      const existing = await tx.sEOKeyword.findFirst({
        where: {id: keywordId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      // Verify group belongs to project if provided
      if (parsed.data.groupId) {
        const group = await tx.sEOKeywordGroup.findFirst({
          where: {id: parsed.data.groupId, projectId: existing.projectId},
        });
        if (!group) {
          throw new Error("GROUP_NOT_FOUND");
        }
      }

      const updated = await tx.sEOKeyword.update({
        where: {id: keywordId},
        data: parsed.data,
        select: {
          id: true, projectId: true, workspaceId: true, propertyId: true, groupId: true,
          keyword: true, normalizedKeyword: true, intent: true, language: true, country: true,
          searchVolume: true, difficulty: true, cpc: true, targetUrl: true, tags: true,
          notes: true, isTracked: true, lastObservedAt: true, currentPosition: true,
          bestPosition: true, createdAt: true, updatedAt: true,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_keyword.updated",
          entityType: "SEOKeyword",
          entityId: keywordId,
          metadata: {changes: parsed.data, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString()}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }

      return updated;
    });

    return NextResponse.json(
      {data: {...keyword, createdAt: keyword.createdAt.toISOString(), updatedAt: keyword.updatedAt.toISOString()}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "Keyword not found.", 404, requestId);
    }
    if (e instanceof Error && e.message === "GROUP_NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "Keyword group not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  {params}: {params: Promise<{keywordId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {keywordId} = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/seo/keywords/${keywordId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    await db.$transaction(async (tx) => {
      const existing = await tx.sEOKeyword.findFirst({
        where: {id: keywordId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      await tx.sEOKeyword.delete({where: {id: keywordId}});

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_keyword.deleted",
          entityType: "SEOKeyword",
          entityId: keywordId,
          metadata: {keyword: existing.keyword, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {id: keywordId, deleted: true}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      {data: {id: keywordId, deleted: true}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (e instanceof Error && e.message === "GROUP_NOT_FOUND") return apiErrorResponse("NOT_FOUND", "Keyword group not found.", 404, requestId);
    if (e instanceof Error && e.message === "NOT_FOUND") return apiErrorResponse("NOT_FOUND", "Keyword not found.", 404, requestId);
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "Keyword not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
