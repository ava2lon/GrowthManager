import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {syncSearchConsolePerformance} from "@/lib/seo/search-console";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    // Verify cron secret
    const authHeader = process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : "";
    const providedAuth = new Headers().get("authorization");
    
    if (process.env.CRON_SECRET && providedAuth !== authHeader) {
      return apiErrorResponse("UNAUTHORIZED", "Invalid cron secret.", 401, requestId);
    }

    // Find active Search Console connections due for sync
    const connections = await db.searchConsoleConnection.findMany({
      where: {
        isActive: true,
        syncEnabled: true,
        OR: [
          {lastSyncAt: null},
          {
            lastSyncAt: {
              lt: new Date(Date.now() - 24 * 60 * 60 * 1000), // Default 24 hours
            },
          },
        ],
      },
      take: 20,
      include: {
        property: {select: {id: true, projectId: true, workspaceId: true}},
      },
    });

    let started = 0;
    const endDate = new Date();
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days
    for (const connection of connections) {
      // Check if sync is actually due based on frequency
      const hoursSinceSync = connection.lastSyncAt
        ? (Date.now() - connection.lastSyncAt.getTime()) / (1000 * 60 * 60)
        : Infinity;
      
      if (hoursSinceSync >= connection.syncFrequencyHours) {
        await db.sEOSyncJob.create({
          data: {
            projectId: connection.property.projectId,
            workspaceId: connection.property.workspaceId,
            propertyId: connection.propertyId,
            type: "SEARCH_CONSOLE_PERFORMANCE",
            status: "RUNNING",
            config: {connectionId: connection.id},
          },
        });

        syncSearchConsolePerformance(connection.propertyId, startDate, endDate).catch(console.error);
        started++;
      }
    }

    return NextResponse.json(
      {data: {syncJobsStarted: started, timestamp: new Date().toISOString()}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
