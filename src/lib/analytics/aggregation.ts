import { Prisma, AggregationJobType, AggregationJobStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { recomputeAttributionForWorkspace } from "./attribution";
import { createRevenueEventFromDeal } from "./revenue";

export interface HourlyRollupResult {
  workspaceId: string;
  periodStart: Date;
  periodEnd: Date;
  metrics: {
    totalEvents: number;
    uniqueVisitors: number;
    sessions: number;
    pageViews: number;
    conversions: number;
    revenue: Prisma.Decimal;
  };
}

export interface DailyRollupResult {
  workspaceId: string;
  date: Date;
  metrics: {
    totalEvents: number;
    uniqueVisitors: number;
    sessions: number;
    pageViews: number;
    formSubmissions: number;
    signups: number;
    leadsCreated: number;
    dealsWon: number;
    dealsLost: number;
    revenue: Prisma.Decimal;
    emailSent: number;
    emailOpened: number;
    emailClicked: number;
    socialImpressions: number;
    socialEngagements: number;
  };
}

export async function runHourlyRollup(workspaceId: string, periodStart: Date, periodEnd: Date): Promise<HourlyRollupResult> {
  const [
    totalEvents,
    uniqueVisitors,
    sessions,
    pageViews,
    conversions,
    revenueEvents,
  ] = await Promise.all([
    db.analyticsEvent.count({
      where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd } },
    }),
    db.analyticsEvent.groupBy({
      by: ["anonymousId"],
      where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, anonymousId: { not: null } },
    }),
    db.analyticsEvent.groupBy({
      by: ["sessionId"],
      where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, sessionId: { not: null } },
    }),
    db.analyticsEvent.count({
      where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "PAGE_VIEW" },
    }),
    db.analyticsEvent.count({
      where: { 
        workspaceId, 
        occurredAt: { gte: periodStart, lt: periodEnd }, 
        eventType: { in: ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP"] } 
      },
    }),
    db.revenueEvent.aggregate({
      where: { workspaceId, status: "VERIFIED", occurredAt: { gte: periodStart, lt: periodEnd } },
      _sum: { amountUsd: true },
    }),
  ]);

  return {
    workspaceId,
    periodStart,
    periodEnd,
    metrics: {
      totalEvents,
      uniqueVisitors: uniqueVisitors.length,
      sessions: sessions.length,
      pageViews,
      conversions,
      revenue: revenueEvents._sum.amountUsd || new Prisma.Decimal(0),
    },
  };
}

export async function runDailyRollup(workspaceId: string, date: Date): Promise<DailyRollupResult> {
  const periodStart = new Date(date);
  periodStart.setUTCHours(0, 0, 0, 0);
  const periodEnd = new Date(periodStart);
  periodEnd.setUTCDate(periodEnd.getUTCDate() + 1);

  const [
    totalEvents,
    uniqueVisitors,
    sessions,
    pageViews,
    formSubmissions,
    signups,
    leadsCreated,
    dealsWon,
    dealsLost,
    revenueEvents,
    emailSent,
    emailOpened,
    emailClicked,
    socialImpressions,
    socialEngagements,
  ] = await Promise.all([
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd } } }),
    db.analyticsEvent.groupBy({ by: ["anonymousId"], where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, anonymousId: { not: null } } }),
    db.analyticsEvent.groupBy({ by: ["sessionId"], where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, sessionId: { not: null } } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "PAGE_VIEW" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "FORM_SUBMIT" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "SIGNUP" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "LEAD_CREATED" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "DEAL_WON" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "DEAL_LOST" } }),
    db.revenueEvent.aggregate({ where: { workspaceId, status: "VERIFIED", occurredAt: { gte: periodStart, lt: periodEnd } }, _sum: { amountUsd: true } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "EMAIL_SENT" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "EMAIL_OPENED" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "EMAIL_CLICKED" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: "SOCIAL_IMPRESSION" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: periodStart, lt: periodEnd }, eventType: { in: ["SOCIAL_ENGAGEMENT", "SOCIAL_CLICK", "SOCIAL_SHARE", "SOCIAL_COMMENT"] } } }),
  ]);

  return {
    workspaceId,
    date,
    metrics: {
      totalEvents,
      uniqueVisitors: uniqueVisitors.length,
      sessions: sessions.length,
      pageViews,
      formSubmissions,
      signups,
      leadsCreated,
      dealsWon,
      dealsLost,
      revenue: revenueEvents._sum.amountUsd || new Prisma.Decimal(0),
      emailSent,
      emailOpened,
      emailClicked,
      socialImpressions,
      socialEngagements,
    },
  };
}

export async function runAttributionComputation(workspaceId: string, since?: Date): Promise<{ processed: number; failed: number }> {
  const config = await db.analyticsConfiguration.findUnique({ where: { workspaceId } });
  if (!config?.attributionRecomputeEnabled) {
    return { processed: 0, failed: 0 };
  }

  return recomputeAttributionForWorkspace(workspaceId, undefined, since);
}

export async function runRevenueAttribution(workspaceId: string, since?: Date): Promise<{ processed: number; failed: number }> {
  const where: Prisma.DealWhereInput = {
    workspaceId,
    status: "WON",
    isDeleted: false,
  };

  if (since) {
    where.actualCloseAt = { gte: since };
  }

  const deals = await db.deal.findMany({
    where,
    select: { id: true, actualCloseAt: true },
    orderBy: { actualCloseAt: "asc" },
  });

  let processed = 0;
  let failed = 0;

  for (const deal of deals) {
    try {
      // Check if revenue event already exists
      const existing = await db.revenueEvent.findFirst({
        where: { workspaceId, sourceEntityType: "Deal", sourceEntityId: deal.id },
        select: { id: true },
      });

      if (!existing) {
        await createRevenueEventFromDeal(workspaceId, deal.id);
      }
      processed++;
    } catch (error) {
      console.error(`Failed to create revenue event for deal ${deal.id}:`, error);
      failed++;
    }
  }

  return { processed, failed };
}

export async function scheduleAggregationJob(
  workspaceId: string,
  jobType: AggregationJobType,
  config: Record<string, unknown> = {},
  scheduledAt: Date = new Date(),
  periodStart?: Date,
  periodEnd?: Date
): Promise<string> {
  const job = await db.aggregationJob.create({
    data: {
      workspaceId,
      jobType,
      status: "PENDING",
      config: config as Prisma.InputJsonValue,
      periodStart,
      periodEnd,
      scheduledAt,
    },
    select: { id: true },
  });

  return job.id;
}

export async function processAggregationJob(jobId: string): Promise<void> {
  const job = await db.aggregationJob.findUnique({
    where: { id: jobId },
    select: { id: true, workspaceId: true, jobType: true, config: true, periodStart: true, periodEnd: true, status: true },
  });

  if (!job || job.status !== "PENDING") return;

  await db.aggregationJob.update({
    where: { id: jobId },
    data: { status: "RUNNING", startedAt: new Date() },
  });

  try {
    let result: { processed: number; failed: number } | HourlyRollupResult | DailyRollupResult;

    switch (job.jobType) {
      case "HOURLY_ROLLUP":
        result = await runHourlyRollup(job.workspaceId, job.periodStart!, job.periodEnd!);
        break;
      case "DAILY_ROLLUP":
        result = await runDailyRollup(job.workspaceId, job.periodStart!);
        break;
      case "ATTRIBUTION_COMPUTE":
        result = await runAttributionComputation(job.workspaceId, job.periodStart ?? undefined);
        break;
      case "REVENUE_ATTRIBUTION":
        result = await runRevenueAttribution(job.workspaceId, job.periodStart ?? undefined);
        break;
      case "REPORT_GENERATION":
        // Handled separately
        result = { processed: 0, failed: 0 };
        break;
      default:
        throw new Error(`Unknown job type: ${job.jobType}`);
    }

    await db.aggregationJob.update({
      where: { id: jobId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        processedCount: "processed" in result ? result.processed : 1,
        failedCount: "failed" in result ? result.failed : 0,
      },
    });
  } catch (error) {
    await db.aggregationJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      },
    });
    throw error;
  }
}

export async function getPendingAggregationJobs(limit = 100): Promise<Array<{ id: string; workspaceId: string; jobType: AggregationJobType }>> {
  const jobs = await db.aggregationJob.findMany({
    where: { status: "PENDING", scheduledAt: { lte: new Date() } },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    select: { id: true, workspaceId: true, jobType: true },
  });

  return jobs;
}
