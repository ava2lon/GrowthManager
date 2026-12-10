import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {updateKeywordObservations} from "@/lib/seo/keywords";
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

    // Find tracked keywords that haven't been observed recently
    const cutoffDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours
    
    const keywords = await db.sEOKeyword.findMany({
      where: {
        isTracked: true,
        OR: [
          {lastObservedAt: null},
          {lastObservedAt: {lt: cutoffDate}},
        ],
      },
      take: 100,
      include: {
        property: {select: {id: true, workspaceId: true, searchConsolePropertyId: true}},
      },
    });

    let updated = 0;
    for (const keyword of keywords) {
      if (keyword.property?.searchConsolePropertyId) {
        try {
          await updateKeywordObservations(keyword.id);
          updated++;
        } catch {
          // Log error but continue with other keywords
        }
      }
    }

    return NextResponse.json(
      {data: {keywordsUpdated: updated, timestamp: new Date().toISOString()}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
