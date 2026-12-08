import "server-only";
import {db} from "@/lib/db";
import {decryptIntegrationCredentials} from "@/lib/integration-crypto";
import {getEmailProvider, ResendProvider, SendEmailInput, isRetryable} from "@/lib/email/providers";
import {nanoid} from "nanoid";

const BATCH_SIZE = 50;
const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 60_000; // 1 minute
const MAX_RETRY_DELAY_MS = 24 * 60 * 60_000; // 24 hours
const LOCK_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface DeliveryJob {
  id: string;
  workspaceId: string;
  campaignId: string;
  contactId: string;
  subscriptionId: string | null;
  status: string;
  providerMessageId: string | null;
  retryCount: number;
  nextRetryAt: Date | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  idempotencyKey: string;
  campaign: {
    id: string;
    subject: string;
    htmlContent: string;
    textContent: string | null;
    fromName: string;
    fromEmail: string;
    replyToEmail: string | null;
  };
  contact: {
    id: string;
    email: string;
  };
}

function calculateRetryDelay(attempt: number, deliveryId: string): number {
  const jitter = Math.random() * 0.3 + 0.85; // 85-115%
  const delay = Math.min(
    MAX_RETRY_DELAY_MS,
    BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1)
  );
  return Math.floor(delay * jitter);
}

async function claimDelivery(workspaceId: string, deliveryId: string, now: Date): Promise<DeliveryJob | null> {
  const staleLock = new Date(now.getTime() - LOCK_TTL_MS);

  const claimed = await db.$transaction(async (tx) => {
    const delivery = await tx.emailDelivery.findFirst({
      where: {
        id: deliveryId,
        workspaceId,
        status: {in: ["QUEUED", "RETRY", "SENDING"]},
        nextRetryAt: {lte: now},
        OR: [{lockedAt: null}, {lockedAt: {lte: staleLock}}],
      },
      select: {
        id: true,
        workspaceId: true,
        campaignId: true,
        contactId: true,
        subscriptionId: true,
        status: true,
        providerMessageId: true,
        retryCount: true,
        nextRetryAt: true,
        lastErrorCode: true,
        lastErrorMessage: true,
        idempotencyKey: true,
        campaign: {
          select: {
            id: true,
            subject: true,
            htmlContent: true,
            textContent: true,
            fromName: true,
            fromEmail: true,
            replyToEmail: true,
          },
        },
        contact: {
          select: {
            id: true,
            email: true,
          },
        },
      },
    });

    if (!delivery) return null;

    await tx.emailDelivery.update({
      where: {id: deliveryId, workspaceId},
      data: {
        status: "PROCESSING",
        lockedAt: now,
        retryCount: {increment: 1},
      },
    });

    return delivery as DeliveryJob;
  });

  return claimed;
}

async function processDelivery(
  delivery: DeliveryJob,
  provider: ResendProvider,
  credentials: Record<string, unknown>
): Promise<{success: boolean; messageId?: string; error?: string; retryable: boolean}> {
  try {
    const input: SendEmailInput = {
      to: delivery.contact.email,
      from: credentials.fromEmail as string,
      fromName: (credentials.fromName as string) || delivery.campaign.fromName,
      replyTo: delivery.campaign.replyToEmail || undefined,
      subject: delivery.campaign.subject,
      html: delivery.campaign.htmlContent,
      text: delivery.campaign.textContent || undefined,
      metadata: {
        campaignId: delivery.campaignId,
        deliveryId: delivery.id,
        workspaceId: delivery.workspaceId,
        idempotencyKey: delivery.idempotencyKey,
      },
    };

    const result = await provider.sendEmail(input, credentials);
    return {success: true, messageId: result.messageId, retryable: false};
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isRetryableError = message.includes("rate limit") || 
      message.includes("timeout") || 
      message.includes("network") ||
      message.includes("429") ||
      message.includes("500") ||
      message.includes("502") ||
      message.includes("503") ||
      message.includes("504");
    return {success: false, error: message, retryable: isRetryableError};
  }
}

async function completeDelivery(
  workspaceId: string,
  deliveryId: string,
  result: {success: boolean; messageId?: string; error?: string; retryable: boolean},
  now: Date
) {
  if (result.success) {
    await db.emailDelivery.update({
      where: {id: deliveryId, workspaceId},
      data: {
        status: "SENT",
        providerMessageId: result.messageId,
        sentAt: now,
        lockedAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    });

    await db.emailCampaign.update({
      where: {id: delivery.campaignId},
      data: {
        sentCount: {increment: 1},
      },
    });
  } else {
    const deliveryRecord = await db.emailDelivery.findUnique({
      where: {id: deliveryId, workspaceId},
      select: {retryCount: true, campaignId: true},
    });

    const retryCount = deliveryRecord?.retryCount || 1;
    const canRetry = result.retryable && retryCount <= MAX_RETRIES;
    const retryAt = canRetry ? new Date(now.getTime() + calculateRetryDelay(retryCount, deliveryId)) : null;

    await db.emailDelivery.update({
      where: {id: deliveryId, workspaceId},
      data: {
        status: canRetry ? "RETRY" : "FAILED",
        lockedAt: null,
        nextAttemptAt: retryAt,
        lastErrorCode: canRetry ? "RETRYABLE_ERROR" : "PERMANENT_FAILURE",
        lastErrorMessage: result.error,
      },
    });

    if (!canRetry) {
      await db.emailCampaign.update({
        where: {id: delivery.campaignId},
        data: {
          // Track failed deliveries
        },
      });
    }
  }
}

async function checkCampaignCompletion(campaignId: string, workspaceId: string) {
  const counts = await db.emailDelivery.groupBy({
    by: ["status"],
    where: {campaignId, workspaceId},
    _count: true,
  });

  const total = counts.reduce((sum, c) => sum + c._count, 0);
  const completed = counts.filter((c) => 
    ["SENT", "DELIVERED", "BOUNCED", "COMPLAINED", "FAILED", "SUPPRESSED"].includes(c.status)
  ).reduce((sum, c) => sum + c._count, 0);

  if (total > 0 && completed === total) {
    const campaign = await db.emailCampaign.findUnique({
      where: {id: campaignId, workspaceId},
      select: {status: true},
    });

    if (campaign && campaign.status === "SENDING") {
      const hasFailures = counts.some((c) => c.status === "FAILED");
      await db.emailCampaign.update({
        where: {id: campaignId, workspaceId},
        data: {
          status: hasFailures ? "FAILED" : "SENT",
          completedAt: new Date(),
        },
      });
    }
  }
}

export async function processDeliveryQueue(): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
  retried: number;
}> {
  const now = new Date();
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let retried = 0;

  // Find workspace with queued deliveries
  const workspacesWithQueue = await db.emailDelivery.groupBy({
    by: ["workspaceId"],
    where: {
      status: {in: ["QUEUED", "RETRY", "SENDING"]},
      nextRetryAt: {lte: now},
      OR: [{lockedAt: null}, {lockedAt: {lte: new Date(now.getTime() - LOCK_TTL_MS)}}],
    },
    _count: true,
    take: 10,
    orderBy: {_count: {workspaceId: "desc"}},
  });

  for (const {workspaceId, _count: count} of workspacesWithQueue) {
    const toProcess = Math.min(count, BATCH_SIZE);

    // Get Resend integration for this workspace
    const integration = await db.integration.findFirst({
      where: {
        workspaceId,
        provider: "resend",
        status: "CONNECTED",
        credentialsEncrypted: {not: null},
      },
      select: {id: true, credentialsEncrypted: true},
    });

    if (!integration?.credentialsEncrypted) {
      // Mark deliveries as failed if no integration
      await db.emailDelivery.updateMany({
        where: {
          workspaceId,
          status: {in: ["QUEUED", "RETRY", "SENDING"]},
          nextRetryAt: {lte: now},
        },
        data: {
          status: "FAILED",
          lastErrorCode: "NO_PROVIDER",
          lastErrorMessage: "No connected Resend integration",
        },
      });
      continue;
    }

    const credentials = decryptIntegrationCredentials(
      integration.credentialsEncrypted,
      workspaceId,
      integration.id
    );

    const provider = getEmailProvider("resend");
    if (!provider) continue;

    // Get queued deliveries for this workspace
    const queuedDeliveries = await db.emailDelivery.findMany({
      where: {
        workspaceId,
        status: {in: ["QUEUED", "RETRY", "SENDING"]},
        nextRetryAt: {lte: now},
        OR: [{lockedAt: null}, {lockedAt: {lte: new Date(now.getTime() - LOCK_TTL_MS)}}],
      },
      select: {id: true},
      take: toProcess,
      orderBy: {createdAt: "asc"},
    });

    for (const {id: deliveryId} of queuedDeliveries) {
      const delivery = await claimDelivery(workspaceId, deliveryId, now);
      if (!delivery) continue;

      processed++;

      const result = await processDelivery(delivery, provider, credentials);
      await completeDelivery(workspaceId, deliveryId, result, new Date());

      if (result.success) {
        succeeded++;
      } else if (result.retryable) {
        retried++;
      } else {
        failed++;
      }

      await checkCampaignCompletion(delivery.campaignId, workspaceId);
    }
  }

  return {processed, succeeded, failed, retried};
}

export async function retryFailedDeliveries(): Promise<number> {
  const now = new Date();
  
  const failedDeliveries = await db.emailDelivery.findMany({
    where: {
      status: "FAILED",
      retryCount: {lt: MAX_RETRIES},
      nextRetryAt: {not: null, lte: now},
    },
    select: {id: true, workspaceId: true},
    take: 100,
  });

  let retried = 0;
  for (const delivery of failedDeliveries) {
    const updated = await db.emailDelivery.updateMany({
      where: {
        id: delivery.id,
        workspaceId: delivery.workspaceId,
        status: "FAILED",
        retryCount: {lt: MAX_RETRIES},
      },
      data: {
        status: "RETRY",
        nextAttemptAt: new Date(now.getTime() + calculateRetryDelay(1, delivery.id)),
      },
    });
    if (updated.count > 0) retried++;
  }

  return retried;
}
