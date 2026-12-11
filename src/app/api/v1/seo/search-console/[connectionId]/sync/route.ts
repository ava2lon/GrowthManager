import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {syncSearchConsolePerformance} from "@/lib/seo/search-console";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  {params}: {params: Promise<{connectionId: string}>}
) {
  const requestId = createRequestId();
  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const {connectionId} = await params;

    const connection = await db.searchConsoleConnection.findFirst({
      where: {id: connectionId, workspaceId},
      include: {property: true},
    });

    if (!connection) {
      return apiErrorResponse("NOT_FOUND", "Search Console connection not found.", 404, requestId);
    }

    // Start sync job
    const syncJob = await db.sEOSyncJob.create({
      data: {
        projectId: connection.property.projectId,
        workspaceId,
        propertyId: connection.propertyId,
        type: "SEARCH_CONSOLE_PERFORMANCE",
        status: "RUNNING",
        config: {connectionId},
        startedAt: new Date(),
      },
    });

    // Process asynchronously - sync last 30 days
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    syncSearchConsolePerformance(connection.propertyId, startDate, endDate)
      .then(() => {
        return db.sEOSyncJob.update({
          where: {id: syncJob.id},
          data: {status: "COMPLETED", completedAt: new Date(), progress: 100},
        });
      })
      .catch((err) => {
        console.error(err);
        return db.sEOSyncJob.update({
          where: {id: syncJob.id},
          data: {status: "FAILED", completedAt: new Date(), errorMessage: err instanceof Error ? err.message : "Sync failed"},
        });
      });

    return NextResponse.json(
      {data: {syncJobId: syncJob.id, status: "started"}, request_id: requestId},
      {status: 202, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}