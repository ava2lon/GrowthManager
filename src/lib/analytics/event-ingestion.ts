import { Prisma, AnalyticsEventType, AnalyticsEventSource } from "@prisma/client";
import { db } from "@/lib/db";
import { createHash } from "node:crypto";

export interface IngestEventInput {
  workspaceId: string;
  eventType: AnalyticsEventType;
  source: AnalyticsEventSource;
  sourceEventId?: string | null;
  sourceEntityType?: string | null;
  sourceEntityId?: string | null;
  anonymousId?: string | null;
  sessionId?: string | null;
  contactId?: string | null;
  visitorId?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmTerm?: string | null;
  utmContent?: string | null;
  referrerUrl?: string | null;
  landingPageUrl?: string | null;
  channel?: string | null;
  medium?: string | null;
  eventName: string;
  pageUrl?: string | null;
  pagePath?: string | null;
  pageTitle?: string | null;
  metadata?: Prisma.JsonValue | null | undefined;
  revenueAmount?: Prisma.Decimal | null;
  revenueCurrency?: string | null;
  conversionValue?: Prisma.Decimal | null;
  conversionCurrency?: string | null;
  consentGiven?: boolean;
  trackingAllowed?: boolean;
  occurredAt?: Date;
}

export interface IngestResult {
  eventId: string;
  deduplicated: boolean;
}

function generateEventHash(input: IngestEventInput): string {
  const hashInput = [
    input.workspaceId,
    input.sourceEventId || "",
    input.sourceEntityType || "",
    input.sourceEntityId || "",
    input.eventType,
    input.eventName,
    input.occurredAt?.toISOString() || "",
  ].join("|");
  return createHash("sha256").update(hashInput).digest("hex").slice(0, 32);
}

export async function ingestAnalyticsEvent(input: IngestEventInput): Promise<IngestResult> {
  const occurredAt = input.occurredAt || new Date();
  const ingestedAt = new Date();
  
  // Generate deduplication hash for idempotent ingestion
  const eventHash = input.sourceEventId 
    ? createHash("sha256").update(`${input.workspaceId}:${input.source}:${input.sourceEventId}`).digest("hex").slice(0, 32)
    : generateEventHash(input);

  // Check for existing event with same hash (idempotent ingestion)
  const existing = await db.analyticsEvent.findFirst({
    where: {
      workspaceId: input.workspaceId,
      sourceEventId: input.sourceEventId,
      source: input.source,
    },
    select: { id: true },
  });

  if (existing) {
    return { eventId: existing.id, deduplicated: true };
  }

  // Determine channel/medium from UTM if not provided
  let channel = input.channel;
  let medium = input.medium;
  
  if (!channel || !medium) {
    const inferred = inferChannelFromUtm(input.utmSource, input.utmMedium);
    if (inferred && !channel) channel = inferred;
    if (input.utmMedium && !medium) medium = normalizeMedium(input.utmMedium);
  }

  const event = await db.analyticsEvent.create({
    data: {
      workspaceId: input.workspaceId,
      eventType: input.eventType,
      source: input.source,
      sourceEventId: input.sourceEventId,
      sourceEntityType: input.sourceEntityType,
      sourceEntityId: input.sourceEntityId,
      anonymousId: input.anonymousId,
      sessionId: input.sessionId,
      contactId: input.contactId,
      visitorId: input.visitorId,
      utmSource: input.utmSource?.slice(0, 200),
      utmMedium: input.utmMedium?.slice(0, 200),
      utmCampaign: input.utmCampaign?.slice(0, 200),
      utmTerm: input.utmTerm?.slice(0, 200),
      utmContent: input.utmContent?.slice(0, 200),
      referrerUrl: input.referrerUrl?.slice(0, 2048),
      landingPageUrl: input.landingPageUrl?.slice(0, 2048),
      channel: channel?.slice(0, 100),
      medium: medium?.slice(0, 100),
      eventName: input.eventName.slice(0, 100),
      pageUrl: input.pageUrl?.slice(0, 2048),
      pagePath: input.pagePath?.slice(0, 1024),
      pageTitle: input.pageTitle?.slice(0, 300),
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
      revenueAmount: input.revenueAmount,
      revenueCurrency: input.revenueCurrency?.toUpperCase().slice(0, 3),
      conversionValue: input.conversionValue,
      conversionCurrency: input.conversionCurrency?.toUpperCase().slice(0, 3),
      consentGiven: input.consentGiven ?? false,
      trackingAllowed: input.trackingAllowed ?? true,
      occurredAt,
      ingestedAt,
    },
    select: { id: true },
  });

  return { eventId: event.id, deduplicated: false };
}

export async function ingestAnalyticsEventsBatch(
  workspaceId: string,
  events: IngestEventInput[]
): Promise<{ created: number; deduplicated: number; errors: string[] }> {
  const results = { created: 0, deduplicated: 0, errors: [] as string[] };
  
  for (const event of events) {
    try {
      const result = await ingestAnalyticsEvent({ ...event, workspaceId });
      if (result.deduplicated) {
        results.deduplicated++;
      } else {
        results.created++;
      }
    } catch (error) {
      results.errors.push(error instanceof Error ? error.message : "Unknown error");
    }
  }
  
  return results;
}

// Re-export normalization functions
import { inferChannelFromUtm, normalizeMedium } from "@/lib/analytics/config";
