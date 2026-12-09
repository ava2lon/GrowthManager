import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { processAggregationJob, getPendingAggregationJobs, scheduleAggregationJob } from "@/lib/analytics/aggregation";
import { runAttributionComputation, runRevenueAttribution } from "@/lib/analytics/aggregation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CRON_SECRET = process.env.CRON_SECRET || "";

async function verifyCronAuth(request: Request): Promise<boolean> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return false;
  const token = authHeader.slice(7);
  return token === CRON_SECRET;
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    if (!verifyCronAuth(request)) {
      return apiErrorResponse("UNAUTHENTICATED", "Invalid cron secret.", 401, requestId);
    }

    const url = new URL(request.url);
    const action = url.searchParams.get("action") || "process";

    if (action === "process") {
      const jobs = await getPendingAggregationJobs(50);
      const results = [];

      for (const job of jobs) {
        try {
          await processAggregationJob(job.id);
          results.push({ jobId: job.id, status: "completed" });
        } catch (error) {
          results.push({ jobId: job.id, status: "failed", error: error instanceof Error ? error.message : "Unknown error" });
        }
      }

      return NextResponse.json({ data: { processed: results.length, results }, request_id: requestId });
    }

    if (action === "schedule") {
      const workspaces = await db.workspace.findMany({ select: { id: true } });
      const yesterday = new Date();
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      yesterday.setUTCHours(0, 0, 0, 0);

      const scheduled = [];
      for (const ws of workspaces) {
        const jobId = await scheduleAggregationJob(ws.id, "DAILY_ROLLUP", {}, new Date(), yesterday, new Date(yesterday.getTime() + 24 * 60 * 60 * 1000));
        scheduled.push({ workspaceId: ws.id, jobId });
      }

      return NextResponse.json({ data: { scheduled: scheduled.length, jobs: scheduled }, request_id: requestId });
    }

    if (action === "attribution") {
      const workspaces = await db.workspace.findMany({ select: { id: true } });
      const results = [];

      for (const ws of workspaces) {
        try {
          const result = await runAttributionComputation(ws.id);
          results.push({ workspaceId: ws.id, ...result });
        } catch (error) {
          results.push({ workspaceId: ws.id, error: error instanceof Error ? error.message : "Unknown error" });
        }
      }

      return NextResponse.json({ data: { workspaces: results.length, results }, request_id: requestId });
    }

    if (action === "revenue") {
      const workspaces = await db.workspace.findMany({ select: { id: true } });
      const results = [];

      for (const ws of workspaces) {
        try {
          const result = await runRevenueAttribution(ws.id);
          results.push({ workspaceId: ws.id, ...result });
        } catch (error) {
          results.push({ workspaceId: ws.id, error: error instanceof Error ? error.message : "Unknown error" });
        }
      }

      return NextResponse.json({ data: { workspaces: results.length, results }, request_id: requestId });
    }

    return apiErrorResponse("VALIDATION_ERROR", "Unknown action.", 400, requestId);
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(request: Request) {
  return GET(request);
}
