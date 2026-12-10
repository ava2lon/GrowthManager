import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {authenticateApiKey} from "@/lib/api-key-auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  {params}: {params: Promise<{auditId: string}>}
) {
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

    const {auditId} = await params;

    const audit = await db.sEOAudit.findFirst({
      where: {id: auditId, workspaceId},
      include: {
        property: {select: {id: true, name: true, domain: true}},
        crawlJob: {select: {id: true, status: true, startedAt: true, completedAt: true}},
        issues: {
          orderBy: [
            {severity: "asc"},
            {createdAt: "desc"},
          ],
        },
      },
    });

    if (!audit) {
      return apiErrorResponse("NOT_FOUND", "Audit not found.", 404, requestId);
    }

    return NextResponse.json(
      {
        data: {
          id: audit.id,
          propertyId: audit.propertyId,
          property: audit.property,
          crawlJobId: audit.crawlJobId,
          crawlJob: audit.crawlJob,
          status: audit.status,
          score: audit.score,
          issuesSummary: audit.issuesSummary,
          issues: audit.issues.map((i) => ({
            id: i.id,
            type: i.type,
            severity: i.severity,
            title: i.title,
            description: i.description,
            recommendation: i.recommendation,
            url: i.url,
            element: i.element,
            metadata: i.metadata,
            createdAt: i.createdAt.toISOString(),
          })),
          pagesAnalyzed: audit.pagesAnalyzed,
          startedAt: audit.startedAt?.toISOString() || null,
          completedAt: audit.completedAt?.toISOString() || null,
          errorMessage: audit.errorMessage,
          createdAt: audit.createdAt.toISOString(),
          updatedAt: audit.updatedAt.toISOString(),
        },
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
