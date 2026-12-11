import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {backlinkImportSchema} from "@/lib/seo/validation";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {randomUUID as uuidv4} from "crypto";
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
      if (totalBytes > 5 * 1024 * 1024) { // 5MB limit for bulk import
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
    const propertyId = searchParams.get("propertyId");
    const status = searchParams.get("status");
    const referringDomain = searchParams.get("referringDomain");
    const limit = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (propertyId) where.propertyId = propertyId;
    if (status) where.status = status;
    if (referringDomain) where.referringDomain = referringDomain;

    const backlinks = await db.backlinkRecord.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {lastSeenAt: "desc"},
      include: {
        property: {select: {id: true, name: true, domain: true}},
      },
    });

    let nextCursor: string | null = null;
    if (backlinks.length > limit) {
      const nextBacklink = backlinks.pop();
      nextCursor = nextBacklink!.id;
    }

    return NextResponse.json(
      {
        data: backlinks.map((b) => ({
          id: b.id,
          propertyId: b.propertyId,
          property: b.property,
          sourceUrl: b.sourceUrl,
          targetUrl: b.targetUrl,
          anchorText: b.anchorText,
          referringDomain: b.referringDomain,
          targetDomain: b.targetDomain,
          linkType: b.linkType,
          firstSeenAt: b.firstSeenAt.toISOString(),
          lastSeenAt: b.lastSeenAt.toISOString(),
          lostAt: b.lostAt?.toISOString() || null,
          status: b.status,
          domainAuthority: b.domainAuthority,
          pageAuthority: b.pageAuthority,
          spamScore: b.spamScore,
          source: b.source,
          importBatchId: b.importBatchId,
          createdAt: b.createdAt.toISOString(),
          updatedAt: b.updatedAt.toISOString(),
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

    const parsed = backlinkImportSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid backlink import data.", 400, requestId);
    }

    // Verify property belongs to workspace
    const property = await db.sEOProperty.findFirst({
      where: {id: parsed.data.propertyId, workspaceId},
    });
    if (!property) {
      return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/seo/backlinks", requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const importBatchId = uuidv4();
    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    await db.$transaction(async (tx) => {
      for (const record of parsed.data.records) {
        try {
          const existing = await tx.backlinkRecord.findUnique({
            where: {propertyId_sourceUrl_targetUrl: {propertyId: parsed.data.propertyId, sourceUrl: record.sourceUrl, targetUrl: record.targetUrl}},
          });

          if (existing) {
            // Update existing record
            await tx.backlinkRecord.update({
              where: {id: existing.id},
              data: {
                anchorText: record.anchorText,
                linkType: record.linkType,
                lastSeenAt: new Date(record.lastSeenAt),
                lostAt: record.lostAt ? new Date(record.lostAt) : null,
                status: record.status,
                domainAuthority: record.domainAuthority,
                pageAuthority: record.pageAuthority,
                spamScore: record.spamScore,
                metadata: record.metadata,
              },
            });
            skipped++;
          } else {
            await tx.backlinkRecord.create({
              data: {
                propertyId: parsed.data.propertyId,
                workspaceId,
                sourceUrl: record.sourceUrl,
                targetUrl: record.targetUrl,
                anchorText: record.anchorText,
                referringDomain: record.referringDomain,
                targetDomain: record.targetDomain,
                linkType: record.linkType,
                firstSeenAt: new Date(record.firstSeenAt),
                lastSeenAt: new Date(record.lastSeenAt),
                lostAt: record.lostAt ? new Date(record.lostAt) : null,
                status: record.status,
                domainAuthority: record.domainAuthority,
                pageAuthority: record.pageAuthority,
                spamScore: record.spamScore,
                source: parsed.data.source,
                importBatchId,
                metadata: record.metadata,
              },
            });
            created++;
          }
        } catch (error) {
          errors.push(`${record.sourceUrl} -> ${record.targetUrl}: ${error instanceof Error ? error.message : "Unknown error"}`);
        }
      }

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "backlink_import.completed",
          entityType: "BacklinkRecord",
          entityId: importBatchId,
          metadata: {propertyId: parsed.data.propertyId, created, skipped, errorCount: errors.length, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {importBatchId, created, skipped, errors}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 201, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      {data: {importBatchId, created, skipped, errors}, request_id: requestId},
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
    return internalApiErrorResponse(requestId);
  }
}
