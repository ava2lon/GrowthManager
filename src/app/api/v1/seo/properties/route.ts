import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoPropertyCreateSchema, SEOPropertyCreateInput} from "@/lib/seo/validation";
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
    const verificationStatus = searchParams.get("verificationStatus");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (projectId) where.projectId = projectId;
    if (verificationStatus) where.verificationStatus = verificationStatus;

    const properties = await db.sEOProperty.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {createdAt: "desc"},
      include: {
        website: {select: {id: true, name: true, domain: true, status: true}},
        _count: {select: {pages: true, crawlJobs: true, audits: true, keywords: true, backlinks: true}},
        searchConsoleConn: {select: {id: true, isActive: true, lastSyncAt: true, syncEnabled: true}},
      },
    });

    let nextCursor: string | null = null;
    if (properties.length > limit) {
      const nextProperty = properties.pop();
      nextCursor = nextProperty!.id;
    }

    return NextResponse.json(
      {
        data: properties.map((p) => ({
          id: p.id,
          projectId: p.projectId,
          websiteId: p.websiteId,
          website: p.website,
          type: p.type,
          name: p.name,
          domain: p.domain,
          preferredProtocol: p.preferredProtocol,
          preferredDomain: p.preferredDomain,
          subdomain: p.subdomain,
          pathPrefix: p.pathPrefix,
          verificationStatus: p.verificationStatus,
          lastVerifiedAt: p.lastVerifiedAt?.toISOString() || null,
          crawlSettings: p.crawlSettings,
          searchConsolePropertyId: p.searchConsolePropertyId,
          bingWebmasterPropertyId: p.bingWebmasterPropertyId,
          isPrimary: p.isPrimary,
          searchConsole: p.searchConsoleConn,
          counts: p._count,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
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

    const parsed = seoPropertyCreateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid property details.", 400, requestId);
    }

    // Verify project belongs to workspace
    const project = await db.sEOProject.findFirst({
      where: {id: parsed.data.projectId, workspaceId},
    });
    if (!project) {
      return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    }

    // Verify website belongs to workspace if provided
    if (parsed.data.websiteId) {
      const website = await db.website.findFirst({
        where: {id: parsed.data.websiteId, workspaceId},
      });
      if (!website) {
        return apiErrorResponse("NOT_FOUND", "Website not found.", 404, requestId);
      }
    }

    // Normalize domain
    let domain: string;
    try {
      domain = normalizeDomain(parsed.data.domain);
    } catch (e) {
      return apiErrorResponse("VALIDATION_ERROR", e instanceof Error ? e.message : "Invalid domain.", 400, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/seo/properties", requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const property = await db.$transaction(async (tx) => {
      // If this is the first property for the project, make it primary
      const existingCount = await tx.sEOProperty.count({where: {projectId: parsed.data.projectId}});
      const isPrimary = existingCount === 0;

      const created = await tx.sEOProperty.create({
        data: {
          projectId: parsed.data.projectId,
          workspaceId,
          websiteId: parsed.data.websiteId || null,
          type: parsed.data.type,
          name: parsed.data.name,
          domain,
          preferredProtocol: parsed.data.preferredProtocol,
          preferredDomain: parsed.data.preferredDomain,
          subdomain: parsed.data.subdomain,
          pathPrefix: parsed.data.pathPrefix,
          crawlSettings: parsed.data.crawlSettings || {},
          isPrimary,
        },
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
          action: "seo_property.created",
          entityType: "SEOProperty",
          entityId: created.id,
          metadata: {domain, projectId: parsed.data.projectId, source: bearer ? "api_key" : "session"},
        },
      });

      // Create default verification record (DNS TXT)
      const verificationToken = `growthmanager-site-verification=${created.id}`;
      await tx.sEOVerification.create({
        data: {
          propertyId: created.id,
          workspaceId,
          method: "DNS_TXT",
          token: verificationToken,
          dnsRecordName: `_growthmanager.${domain}`,
          dnsRecordType: "TXT",
          status: "PENDING",
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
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
      {data: {...property, createdAt: property.createdAt.toISOString(), updatedAt: property.updatedAt.toISOString()}, request_id: requestId},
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
      return apiErrorResponse("CONFLICT", "A property with this domain already exists.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
