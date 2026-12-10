import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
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
  {params}: {params: Promise<{jobId: string}>}
) {
  const requestId = createRequestId();
  try {
    const {jobId} = await params;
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

    const job = await db.sEOCrawlJob.findFirst({
      where: {id: jobId, workspaceId},
      include: {
        property: {select: {id: true, name: true, domain: true}},
        issues: {
          take: 100,
          orderBy: [{severity: "asc"}, {lastDetectedAt: "desc"}],
          select: {
            id: true, pageId: true, url: true, category: true, severity: true,
            title: true, description: true, recommendation: true, evidence: true,
            affectedUrls: true, firstDetectedAt: true, lastDetectedAt: true,
            resolvedAt: true, isResolved: true, resolutionNote: true,
          },
        },
      },
    });

    if (!job) {
      return apiErrorResponse("NOT_FOUND", "Crawl job not found.", 404, requestId);
    }

    return NextResponse.json(
      {
        data: {
          id: job.id,
          propertyId: job.propertyId,
          property: job.property,
          status: job.status,
          trigger: job.trigger,
          sitemapUrls: job.sitemapUrls,
          startUrls: job.startUrls,
          maxPages: job.maxPages,
          maxDepth: job.maxDepth,
          respectRobotsTxt: job.respectRobotsTxt,
          crawlDelayMs: job.crawlDelayMs,
          userAgent: job.userAgent,
          allowSubdomains: job.allowSubdomains,
          allowExternalLinks: job.allowExternalLinks,
          pagesCrawled: job.pagesCrawled,
          pagesQueued: job.pagesQueued,
          pagesFailed: job.pagesFailed,
          issuesFound: job.issuesFound,
          criticalIssues: job.criticalIssues,
          highIssues: job.highIssues,
          mediumIssues: job.mediumIssues,
          lowIssues: job.lowIssues,
          startedAt: job.startedAt?.toISOString() || null,
          completedAt: job.completedAt?.toISOString() || null,
          errorMessage: job.errorMessage,
          issues: job.issues.map((i) => ({
            ...i,
            firstDetectedAt: i.firstDetectedAt.toISOString(),
            lastDetectedAt: i.lastDetectedAt.toISOString(),
            resolvedAt: i.resolvedAt?.toISOString() || null,
          })),
          createdAt: job.createdAt.toISOString(),
          updatedAt: job.updatedAt.toISOString(),
        },
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  {params}: {params: Promise<{jobId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {jobId} = await params;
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
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/seo/crawl-jobs/${jobId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    await db.$transaction(async (tx) => {
      const existing = await tx.sEOCrawlJob.findFirst({
        where: {id: jobId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      // Only allow deletion of completed/failed/cancelled jobs
      if (existing.status === "RUNNING" || existing.status === "PENDING") {
        throw new Error("CANNOT_DELETE_ACTIVE");
      }

      await tx.sEOCrawlJob.delete({where: {id: jobId}});

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_crawl_job.deleted",
          entityType: "SEOCrawlJob",
          entityId: jobId,
          metadata: {source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {id: jobId, deleted: true}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      {data: {id: jobId, deleted: true}, request_id: requestId},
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
      return apiErrorResponse("NOT_FOUND", "Crawl job not found.", 404, requestId);
    }
    if (e instanceof Error && e.message === "CANNOT_DELETE_ACTIVE") {
      return apiErrorResponse("CONFLICT", "Cannot delete active crawl job. Cancel it first.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
