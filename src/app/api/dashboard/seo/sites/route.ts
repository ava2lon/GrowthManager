import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const context = await getWorkspaceContext();
    if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);

    const workspaceId = context.workspace.id;

    const properties = await db.sEOProperty.findMany({
      where: {workspaceId},
      orderBy: {createdAt: "desc"},
      include: {
        project: {select: {id: true, name: true}},
        website: {select: {id: true, name: true, domain: true, status: true}},
        _count: {select: {pages: true, crawlJobs: true, audits: true, keywords: true, backlinks: true}},
      },
    });

    return NextResponse.json(
      {
        data: properties.map((p) => ({
          id: p.id,
          projectId: p.projectId,
          project: p.project,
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
          counts: p._count,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
        })),
        next_cursor: null,
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
