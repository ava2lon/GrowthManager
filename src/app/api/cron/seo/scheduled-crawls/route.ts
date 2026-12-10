import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {processSEOCrawlJob} from "@/lib/seo/jobs";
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

    // Find scheduled crawl jobs that are due
    const now = new Date();
    const dueJobs = await db.sEOCrawlJob.findMany({
      where: {
        trigger: "SCHEDULED",
        status: "PENDING",
      },
      take: 10,
      include: {
        property: {select: {id: true, workspaceId: true}},
      },
    });

    let started = 0;
    for (const job of dueJobs) {
      await db.sEOCrawlJob.update({
        where: {id: job.id},
        data: {status: "IN_PROGRESS", startedAt: new Date()},
      });

      processSEOCrawlJob(job.id).catch(console.error);
      started++;
    }

    return NextResponse.json(
      {data: {jobsStarted: started, timestamp: now.toISOString()}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
