import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoPropertyUpdateSchema} from "@/lib/seo/validation";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {normalizeDomain} from "@/lib/seo/validation";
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
  {params}: {params: Promise<{propertyId: string}>}
) {
  const requestId = createRequestId();
  try {
    const {propertyId} = await params;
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

    const property = await db.sEOProperty.findFirst({
      where: {id: propertyId, workspaceId},
      include: {
        project: {select: {id: true, name: true}},
        website: {select: {id: true, name: true, domain: true, status: true}},
        verifications: {select: {id: true, method: true, token: true, dnsRecordName: true, dnsRecordType: true, htmlFilePath: true, htmlTagContent: true, status: true, verifiedAt: true, errorMessage: true, expiresAt: true}},
        searchConsoleConn: {select: {id: true, googleAccountEmail: true, isActive: true, lastSyncAt: true, lastSyncError: true, syncEnabled: true, syncFrequencyHours: true}},
        _count: {select: {pages: true, crawlJobs: true, audits: true, keywords: true, backlinks: true}},
      },
    });

    if (!property) {
      return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    }

    return NextResponse.json(
      {
        data: {
          id: property.id,
          projectId: property.projectId,
          project: property.project,
          websiteId: property.websiteId,
          website: property.website,
          type: property.type,
          name: property.name,
          domain: property.domain,
          preferredProtocol: property.preferredProtocol,
          preferredDomain: property.preferredDomain,
          subdomain: property.subdomain,
          pathPrefix: property.pathPrefix,
          verificationStatus: property.verificationStatus,
          lastVerifiedAt: property.lastVerifiedAt?.toISOString() || null,
          crawlSettings: property.crawlSettings,
          searchConsolePropertyId: property.searchConsolePropertyId,
          bingWebmasterPropertyId: property.bingWebmasterPropertyId,
          isPrimary: property.isPrimary,
          verifications: property.verifications,
          searchConsole: property.searchConsoleConn,
          counts: property._count,
          createdAt: property.createdAt.toISOString(),
          updatedAt: property.updatedAt.toISOString(),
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
  {params}: {params: Promise<{propertyId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {propertyId} = await params;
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

    const parsed = seoPropertyUpdateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid property details.", 400, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "PATCH", route: `/api/v1/seo/properties/${propertyId}`, requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const property = await db.$transaction(async (tx) => {
      const existing = await tx.sEOProperty.findFirst({
        where: {id: propertyId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      // Normalize domain if provided
      let domain = existing.domain;
      if (parsed.data.domain) {
        try {
          domain = normalizeDomain(parsed.data.domain);
        } catch (e) {
          return apiErrorResponse("VALIDATION_ERROR", e instanceof Error ? e.message : "Invalid domain.", 400, requestId);
        }
      }

      const updated = await tx.sEOProperty.update({
        where: {id: propertyId},
        data: {...parsed.data, domain},
        select: {
          id: true, projectId: true, workspaceId: true, websiteId: true, type: true, name: true, domain: true,
          preferredProtocol: true, preferredDomain: true, subdomain: true, pathPrefix: true,
          verificationStatus: true, lastVerifiedAt: true, crawlSettings: true,
          searchConsolePropertyId: true, bingWebmasterPropertyId: true, isPrimary: true,
          createdAt: true, updatedAt: true,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_property.updated",
          entityType: "SEOProperty",
          entityId: propertyId,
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

    if (property instanceof Response) return property;
    if (property === "NOT_FOUND") return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);

    return NextResponse.json(
      {data: {...property, createdAt: property.createdAt.toISOString(), updatedAt: property.updatedAt.toISOString()}, request_id: requestId},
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
      return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  {params}: {params: Promise<{propertyId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {propertyId} = await params;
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
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/seo/properties/${propertyId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    await db.$transaction(async (tx) => {
      const existing = await tx.sEOProperty.findFirst({
        where: {id: propertyId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      await tx.sEOProperty.delete({where: {id: propertyId}});

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_property.deleted",
          entityType: "SEOProperty",
          entityId: propertyId,
          metadata: {domain: existing.domain, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {id: propertyId, deleted: true}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      {data: {id: propertyId, deleted: true}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
