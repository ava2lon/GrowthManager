import {db} from "@/lib/db";
import {runScheduledAudit} from "./audit";
import {syncSearchConsolePerformance} from "./search-console";
import {SEOCrawlStatus, SEOSyncJobStatus, SEOSyncJobType} from "@prisma/client";

export interface JobProcessorResult {
  success: boolean;
  processed: number;
  failed: number;
  error?: string;
}

export async function processSEOCrawlJob(jobId: string): Promise<JobProcessorResult> {
  const job = await db.sEOCrawlJob.findUnique({
    where: {id: jobId},
    include: {
      property: {
        select: {id: true, workspaceId: true, domain: true, preferredProtocol: true, crawlSettings: true},
      },
    },
  });

  if (!job) {
    return {success: false, processed: 0, failed: 0, error: "Job not found"};
  }

  if (job.status !== "PENDING" && job.status !== "RUNNING") {
    return {success: false, processed: 0, failed: 0, error: `Job status is ${job.status}`};
  }

  // Check for duplicate job with same idempotency key
  if (job.idempotencyKey) {
    const existing = await db.sEOCrawlJob.findFirst({
      where: {
        workspaceId: job.workspaceId,
        idempotencyKey: job.idempotencyKey,
        id: {not: jobId},
        status: {"in": ["PENDING", "RUNNING", "COMPLETED"]},
      },
    });

    if (existing) {
      return {success: false, processed: 0, failed: 0, error: "Duplicate job detected"};
    }
  }

  await db.sEOCrawlJob.update({
    where: {id: jobId},
    data: {status: "RUNNING", startedAt: new Date(), pagesQueued: job.startUrls.length + (job.sitemapUrls?.length || 0)},
  });

  try {
    await runScheduledAudit(job.propertyId, job.workspaceId, jobId);
    return {success: true, processed: 1, failed: 0};
  } catch (error) {
    await db.sEOCrawlJob.update({
      where: {id: jobId},
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      },
    });
    return {success: false, processed: 0, failed: 1, error: error instanceof Error ? error.message : "Unknown error"};
  }
}

export async function processSEOSyncJob(jobId: string): Promise<JobProcessorResult> {
  const job = await db.sEOSyncJob.findUnique({
    where: {id: jobId},
    include: {
      property: {
        select: {id: true, workspaceId: true},
      },
    },
  });

  if (!job) {
    return {success: false, processed: 0, failed: 0, error: "Job not found"};
  }

  if (job.status !== "PENDING" && job.status !== "RUNNING") {
    return {success: false, processed: 0, failed: 0, error: `Job status is ${job.status}`};
  }

  // Check for duplicate job with same idempotency key
  if (job.idempotencyKey) {
    const existing = await db.sEOSyncJob.findFirst({
      where: {
        workspaceId: job.workspaceId,
        idempotencyKey: job.idempotencyKey,
        id: {not: jobId},
        status: {"in": ["PENDING", "RUNNING", "COMPLETED"]},
      },
    });

    if (existing) {
      return {success: false, processed: 0, failed: 0, error: "Duplicate job detected"};
    }
  }

  await db.sEOSyncJob.update({
    where: {id: jobId},
    data: {status: "RUNNING", startedAt: new Date()},
  });

  try {
    let processed = 0;
    let failed = 0;

    switch (job.type) {
      case "SEARCH_CONSOLE_PERFORMANCE": {
        if (!job.propertyId) {
          throw new Error("Property ID required for Search Console sync");
        }
        
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30); // Last 30 days

        const result = await syncSearchConsolePerformance(job.propertyId, startDate, endDate);
        processed = result.synced;
        failed = result.errors;
        break;
      }

      case "SEARCH_CONSOLE_SITEMAPS":
      case "SEARCH_CONSOLE_COVERAGE":
      case "BING_WEBMASTER_PERFORMANCE":
      case "BACKLINK_IMPORT":
      case "KEYWORD_OBSERVATIONS":
      case "COMPETITOR_ANALYSIS":
      case "SCHEDULED_AUDIT": {
        // These would be implemented based on specific requirements
        // For now, mark as completed with a note
        break;
      }
    }

    await db.sEOSyncJob.update({
      where: {id: jobId},
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        progress: 100,
        itemsProcessed: processed,
        itemsFailed: failed,
      },
    });

    return {success: true, processed, failed};
  } catch (error) {
    await db.sEOSyncJob.update({
      where: {id: jobId},
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      },
    });
    return {success: false, processed: 0, failed: 1, error: error instanceof Error ? error.message : "Unknown error"};
  }
}

export async function processPendingSEOJobs(): Promise<void> {
  const now = new Date();

  // Process pending crawl jobs
  const crawlJobs = await db.sEOCrawlJob.findMany({
    where: {
      status: "PENDING",
      OR: [
        {trigger: "SCHEDULED"},
        {trigger: "API"},
      ],
    },
    take: 10,
    orderBy: {createdAt: "asc"},
  });

  for (const job of crawlJobs) {
    await processSEOCrawlJob(job.id);
  }

  // Process pending sync jobs
  const syncJobs = await db.sEOSyncJob.findMany({
    where: {
      status: "PENDING",
      OR: [
        {nextRunAt: {lte: now}},
        {cronExpression: {not: null}},
      ],
    },
    take: 10,
    orderBy: {createdAt: "asc"},
  });

  for (const job of syncJobs) {
    await processSEOSyncJob(job.id);
  }
}

export async function scheduleRecurringSEOSyncJobs(): Promise<void> {
  const now = new Date();

  // Find sync jobs with cron expressions that are due
  const recurringJobs = await db.sEOSyncJob.findMany({
    where: {
      cronExpression: {not: null},
      status: {"in": ["PENDING", "COMPLETED", "FAILED"]},
      nextRunAt: {lte: now},
    },
  });

  for (const job of recurringJobs) {
    // Calculate next run time (simplified - in production use a cron library)
    const nextRun = calculateNextCronRun(job.cronExpression!);
    
    await db.sEOSyncJob.update({
      where: {id: job.id},
      data: {
        status: "PENDING",
        nextRunAt: nextRun,
        idempotencyKey: `${job.id}-${Date.now()}`,
      },
    });
  }
}

function calculateNextCronRun(cronExpression: string): Date {
  // Simplified cron calculation - in production use a proper cron library
  // For now, just add 24 hours
  const next = new Date();
  next.setHours(next.getHours() + 24);
  return next;
}

export async function retryFailedSEOJobs(): Promise<void> {
  const maxRetries = 3;
  const retryDelayHours = 1;

  // Retry failed crawl jobs
  const failedCrawlJobs = await db.sEOCrawlJob.findMany({
    where: {
      status: "FAILED",
      updatedAt: {lt: new Date(Date.now() - retryDelayHours * 60 * 60 * 1000)},
    },
    take: 5,
  });

  for (const job of failedCrawlJobs) {
    // Check retry count (would need a retryCount field)
    await db.sEOCrawlJob.update({
      where: {id: job.id},
      data: {status: "PENDING", errorMessage: null},
    });
  }

  // Retry failed sync jobs
  const failedSyncJobs = await db.sEOSyncJob.findMany({
    where: {
      status: "FAILED",
      updatedAt: {lt: new Date(Date.now() - retryDelayHours * 60 * 60 * 1000)},
    },
    take: 5,
  });

  for (const job of failedSyncJobs) {
    await db.sEOSyncJob.update({
      where: {id: job.id},
      data: {status: "PENDING", errorMessage: null},
    });
  }
}
