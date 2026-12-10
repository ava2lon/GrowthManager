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

    const [projects, properties, keywords, audits] = await Promise.all([
      db.sEOProject.findMany({
        where: {workspaceId},
        orderBy: {updatedAt: "desc"},
        take: 10,
        include: {
          _count: {select: {properties: true, keywords: true, audits: true}},
        },
      }),
      db.sEOProperty.count({where: {workspaceId}}),
      db.sEOKeyword.count({where: {workspaceId, isTracked: true}}),
      db.sEOAudit.count({where: {workspaceId, status: "COMPLETED"}}),
    ]);

    const verifiedProperties = await db.sEOProperty.count({
      where: {workspaceId, verificationStatus: "VERIFIED"},
    });

    return NextResponse.json(
      {
        data: {
          projects: projects.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            status: p.status,
            propertyCount: p._count.properties,
            keywordCount: p._count.keywords,
            auditCount: p._count.audits,
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
          })),
          totalProperties: properties,
          totalKeywords: keywords,
          totalAudits: audits,
          verifiedProperties,
        },
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
