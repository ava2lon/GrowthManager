import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoCrawlJobCreateSchema} from "@/lib/seo/validation";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {processSEOCrawlJob} from "@/lib/seo/jobs";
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
    const propertyId = searchParams.get("propertyId");
    const status = searchParams.get("status");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (propertyId) where.propertyId = propertyId;
    if (status) where.status = status;

    const jobs = await db.sEOCrawlJob.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {createdAt: "desc"},
      include: {
        property: {select: {id: true, name: true, domain: true}},
        _count: {select: {issues: true}},
      },
    });

    let nextCursor: string | null = null;
    if (jobs.length > limit) {
      const nextJob = jobs.pop();
      nextCursor = nextJob!.id;
    }

    return NextResponse.json(
      {
        data: jobs.map((j) => ({
          id: j.id,
          propertyId: j.propertyId,
          property: j.property,
          status: j.status,
          trigger: j.trigger,
          sitemapUrls: j.sitemapUrls,
          startUrls: j.startUrls,
          maxPages: j.maxPages,
          maxDepth: j.maxDepth,
          respectRobotsTxt: j.respectRobotsTxt,
          crawlDelayMs: j.crawlDelayMs,
          userAgent: j.userAgent,
          allowSubdomains: j.allowSubdomains,
          allowExternalLinks: j.allowExternalLinks,
          pagesCrawled: j.pagesCrawled,
          pagesQueued: j.pagesQueued,
          pagesFailed: j.pagesFailed,
          issuesFound: j.issuesFound,
          criticalIssues: j.criticalIssues,
          highIssues: j.highIssues,
          mediumIssues: j.mediumIssues,
          lowIssues: j.lowIssues,
          startedAt: j.startedAt?.toISOString() || null,
          completedAt: j.completedAt?.toISOString() || null,
          errorMessage: j.errorMessage,
          issueCount: j._count.issues,
          createdAt: j.createdAt.toISOString(),
          updatedAt: j.updatedAt.toISOString(),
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

    const parsed = seoCrawlJobCreateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid crawl job details.", 400, requestId);
    }

    // Verify property belongs to workspace
    const property = await db.sEOProperty.findFirst({
      where: {id: parsed.data.propertyId, workspaceId},
    });
    if (!property) {
      return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key") || parsed.data.idempotencyKey;
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/seo/crawl-jobs", requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const job = await db.$transaction(async (tx) => {
      const created = await tx.sEOCrawlJob.create({
        data: {
          propertyId: parsed.data.propertyId,
          workspaceId,
          trigger: parsed.data.trigger,
          sitemapUrls: parsed.data.sitemapUrls,
          startUrls: parsed.data.startUrls,
          maxPages: parsed.data.maxPages,
          maxDepth: parsed.data.maxDepth,
          respectRobotsTxt: parsed.data.respectRobotsTxt,
          crawlDelayMs: parsed.data.crawlDelayMs,
          userAgent: parsed.data.userAgent,
          allowSubdomains: parsed.data.allowSubdomains,
          allowExternalLinks: parsed.data.allowExternalLinks,
          idempotencyKey: parsed.data.idempotencyKey,
        },
        select: {
          id: true, propertyId: true, workspaceId: true, status: true, trigger: true,
          sitemapUrls: true, startUrls: true, maxPages: true, maxDepth: true,
          respectRobotsTxt: true, crawlDelayMs: true, userAgent: true,
          allowSubdomains: true, allowExternalLinks: true,
          pagesCrawled: true, pagesQueued: true, pagesFailed: true,
          issuesFound: true, criticalIssues: true, highIssues: true,
          mediumIssues: true, lowIssues: true,
          startedAt: true, completedAt: true, errorMessage: true,
          idempotencyKey: true, createdAt: true, updatedAt: true,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_crawl_job.created",
          entityType: "SEOCrawlJob",
          entityId: created.id,
          metadata: {propertyId: parsed.data.propertyId, trigger: parsed.data.trigger, source: bearer ? "api_key" : "session"},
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

    // Process the job asynchronously
    processSEOCrawlJob(job.id).catch(console.error);

    return NextResponse.json(
      {data: {...job, createdAt: job.createdAt.toISOString(), updatedAt: job.updatedAt.toISOString()}, request_id: requestId},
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
