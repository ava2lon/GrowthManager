import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {authenticateApiKey} from "@/lib/api-key-auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const statusCode = searchParams.get("statusCode");
    const indexable = searchParams.get("indexable");
    const hasIssues = searchParams.get("hasIssues");
    const sortBy = searchParams.get("sortBy") || "lastCrawledAt";
    const sortDir = searchParams.get("sortDir") || "desc";
    const limit = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (propertyId) where.propertyId = propertyId;
    if (statusCode) where.statusCode = parseInt(statusCode);
    if (indexable !== null) where.indexable = indexable === "true";
    if (hasIssues === "true") where.issueCount = {gt: 0};
    if (hasIssues === "false") where.issueCount = 0;

    const orderBy: Record<string, string> = {};
    orderBy[sortBy] = sortDir;

    const pages = await db.sEOPage.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy,
      include: {
        property: {select: {id: true, name: true, domain: true}},
        crawlIssues: {
          select: {severity: true},
        },
      },
    });

    let nextCursor: string | null = null;
    if (pages.length > limit) {
      const nextPage = pages.pop();
      nextCursor = nextPage!.id;
    }

    return NextResponse.json(
      {
        data: pages.map((p) => {
          // Parse heading structure for H1-H3 counts
          const headingStructure = (p.headingStructure as Array<{level: number; text: string}>) || [];
          const h1Count = headingStructure.filter((h) => h.level === 1).length;
          const h2Count = headingStructure.filter((h) => h.level === 2).length;
          const h3Count = headingStructure.filter((h) => h.level === 3).length;
          
          // Parse images for count and missing alt
          const images = (p.images as Array<{src: string; alt: string}>) || [];
          const imageCount = images.length;
          const imagesMissingAlt = images.filter((img) => !img.alt).length;
          
          // Get crawl issues
          const crawlIssues = (p as any).crawlIssues || [];
          const issueCount = crawlIssues.length;
          const criticalIssues = crawlIssues.filter((i: any) => i.severity === "CRITICAL").length;
          const highIssues = crawlIssues.filter((i: any) => i.severity === "HIGH").length;

          return {
            id: p.id,
            propertyId: p.propertyId,
            property: p.property,
            url: p.url,
            title: p.title,
            metaDescription: p.metaDescription,
            canonicalUrl: p.canonicalUrl,
            robotsDirectives: p.robotsDirectives,
            h1Count,
            h2Count,
            h3Count,
            imageCount,
            imagesMissingAlt,
            wordCount: p.wordCount,
            statusCode: p.httpStatus,
            indexable: p.indexable,
            lastCrawledAt: p.lastCrawledAt?.toISOString() || null,
            issueCount,
            criticalIssues,
            highIssues,
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
          };
        }),
        next_cursor: nextCursor,
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
