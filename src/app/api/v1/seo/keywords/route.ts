import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoKeywordCreateSchema} from "@/lib/seo/validation";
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

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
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
    const projectId = searchParams.get("projectId");
    const propertyId = searchParams.get("propertyId");
    const groupId = searchParams.get("groupId");
    const intent = searchParams.get("intent");
    const isTracked = searchParams.get("isTracked");
    const limit = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (projectId) where.projectId = projectId;
    if (propertyId) where.propertyId = propertyId;
    if (groupId) where.groupId = groupId;
    if (intent) where.intent = intent;
    if (isTracked !== null) where.isTracked = isTracked === "true";

    const keywords = await db.sEOKeyword.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: [{isTracked: "desc"}, {lastObservedAt: "desc"}],
      include: {
        group: {select: {id: true, name: true, color: true}},
        property: {select: {id: true, name: true, domain: true}},
        observations: {orderBy: {date: "desc"}, take: 1},
        landingPage: {select: {id: true, url: true, title: true}},
      },
    });

    let nextCursor: string | null = null;
    if (keywords.length > limit) {
      const nextKeyword = keywords.pop();
      nextCursor = nextKeyword!.id;
    }

    return NextResponse.json(
      {
        data: keywords.map((k) => ({
          id: k.id,
          projectId: k.projectId,
          propertyId: k.propertyId,
          groupId: k.groupId,
          group: k.group,
          property: k.property,
          keyword: k.keyword,
          normalizedKeyword: k.normalizedKeyword,
          intent: k.intent,
          language: k.language,
          country: k.country,
          searchVolume: k.searchVolume,
          difficulty: k.difficulty,
          cpc: k.cpc,
          targetUrl: k.targetUrl,
          tags: k.tags,
          notes: k.notes,
          isTracked: k.isTracked,
          lastObservedAt: k.lastObservedAt?.toISOString() || null,
          currentPosition: k.currentPosition,
          bestPosition: k.bestPosition,
          latestObservation: k.observations[0] ? {
            date: k.observations[0].date.toISOString(),
            position: k.observations[0].position,
            clicks: k.observations[0].clicks,
            impressions: k.observations[0].impressions,
            ctr: k.observations[0].ctr,
            source: k.observations[0].source,
          } : null,
          landingPage: k.landingPage,
          createdAt: k.createdAt.toISOString(),
          updatedAt: k.updatedAt.toISOString(),
        })),
        next_cursor: nextCursor,
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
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

    const parsed = seoKeywordCreateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid keyword details.", 400, requestId);
    }

    // Verify project belongs to workspace
    const project = await db.sEOProject.findFirst({
      where: {id: parsed.data.projectId, workspaceId},
    });
    if (!project) {
      return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    }

    // Verify property belongs to workspace if provided
    if (parsed.data.propertyId) {
      const property = await db.sEOProperty.findFirst({
        where: {id: parsed.data.propertyId, workspaceId},
      });
      if (!property) {
        return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
      }
    }

    // Verify group belongs to project if provided
    if (parsed.data.groupId) {
      const group = await db.sEOKeywordGroup.findFirst({
        where: {id: parsed.data.groupId, projectId: parsed.data.projectId},
      });
      if (!group) {
        return apiErrorResponse("NOT_FOUND", "Keyword group not found.", 404, requestId);
      }
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/seo/keywords", requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const keyword = await db.$transaction(async (tx) => {
      const created = await tx.sEOKeyword.create({
        data: {
          projectId: parsed.data.projectId,
          workspaceId,
          propertyId: parsed.data.propertyId,
          groupId: parsed.data.groupId,
          keyword: parsed.data.keyword,
          normalizedKeyword: parsed.data.keyword.toLowerCase().trim(),
          intent: parsed.data.intent,
          language: parsed.data.language,
          country: parsed.data.country,
          searchVolume: parsed.data.searchVolume,
          difficulty: parsed.data.difficulty,
          cpc: parsed.data.cpc,
          targetUrl: parsed.data.targetUrl,
          tags: parsed.data.tags,
          notes: parsed.data.notes,
          isTracked: parsed.data.isTracked,
        },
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
          action: "seo_keyword.created",
          entityType: "SEOKeyword",
          entityId: created.id,
          metadata: {keyword: created.keyword, projectId: parsed.data.projectId, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {...created, createdAt: created.createdAt.toISOString(), updatedAt: created.updatedAt.toISOString()}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 201, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }

      return created;
    });

    return NextResponse.json(
      {data: {...keyword, createdAt: keyword.createdAt.toISOString(), updatedAt: keyword.updatedAt.toISOString()}, request_id: requestId},
      {status: 201, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message.includes("P2002")) {
      return apiErrorResponse("CONFLICT", "Keyword already exists in this project.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
