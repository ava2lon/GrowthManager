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
    const status = searchParams.get("status");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (propertyId) where.propertyId = propertyId;
    if (status) where.status = status;

    const audits = await db.sEOAudit.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {createdAt: "desc"},
      include: {
        property: {select: {id: true, name: true, domain: true}},
        crawlJob: {select: {id: true, status: true, startedAt: true, completedAt: true}},
      },
    });

    let nextCursor: string | null = null;
    if (audits.length > limit) {
      const nextAudit = audits.pop();
      nextCursor = nextAudit!.id;
    }

    return NextResponse.json(
      {
        data: audits.map((a) => ({
          id: a.id,
          propertyId: a.propertyId,
          property: a.property,
          crawlJobId: a.crawlJobId,
          crawlJob: a.crawlJob,
          status: a.status,
          score: a.overallScore,
          issuesSummary: {
            critical: a.criticalCount,
            high: a.highCount,
            medium: a.mediumCount,
            low: a.lowCount,
            info: a.infoCount,
          },
          pagesAnalyzed: a.pagesAnalyzed,
          startedAt: a.startedAt?.toISOString() || null,
          completedAt: a.completedAt?.toISOString() || null,
          errorMessage: a.errorMessage,
          createdAt: a.createdAt.toISOString(),
          updatedAt: a.updatedAt.toISOString(),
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
