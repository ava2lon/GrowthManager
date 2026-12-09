import { Prisma, AttributionModel, AttributionWindowType } from "@prisma/client";
import { db } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";

export interface AttributionConfig {
  model: AttributionModel;
  windowDays: number;
  windowType: AttributionWindowType;
  positionBasedFirstWeight: number;
  positionBasedLastWeight: number;
  positionBasedMiddleWeight: number;
  timeDecayHalfLifeDays: number;
}

export interface Touchpoint {
  id: string;
  analyticsEventId: string;
  channel: string | null;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  term: string | null;
  referrerUrl: string | null;
  landingPageUrl: string | null;
  occurredAt: Date;
  touchpointIndex: number;
  totalTouchpoints: number;
}

export interface AttributionWeightedTouchpoint {
  touchpoint: Touchpoint;
  weight: number;
}

export interface ConversionEvent {
  id: string;
  eventType: string;
  contactId: string | null;
  dealId: string | null;
  conversionValue: Decimal | null;
  conversionCurrency: string | null;
  occurredAt: Date;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  referrerUrl: string | null;
  landingPageUrl: string | null;
  channel: string | null;
  medium: string | null;
}

export async function getAttributionConfig(workspaceId: string): Promise<AttributionConfig> {
  const config = await db.analyticsConfiguration.findUnique({
    where: { workspaceId },
  });

  return {
    model: config?.defaultAttributionModel || "LINEAR",
    windowDays: config?.attributionWindowDays || 90,
    windowType: config?.attributionWindowType || "DAYS",
    positionBasedFirstWeight: Number(config?.positionBasedFirstWeight) || 0.4,
    positionBasedLastWeight: Number(config?.positionBasedLastWeight) || 0.4,
    positionBasedMiddleWeight: Number(config?.positionBasedMiddleWeight) || 0.2,
    timeDecayHalfLifeDays: config?.timeDecayHalfLifeDays || 7,
  };
}

export async function getTouchpointsForConversion(
  workspaceId: string,
  contactId: string | null,
  anonymousId: string | null,
  conversionOccurredAt: Date,
  windowDays: number,
  windowType: AttributionWindowType
): Promise<Touchpoint[]> {
  const windowStart = new Date(conversionOccurredAt);
  if (windowType === "DAYS") {
    windowStart.setDate(windowStart.getDate() - windowDays);
  } else {
    windowStart.setHours(windowStart.getHours() - windowDays);
  }

  const where: Prisma.AnalyticsEventWhereInput = {
    workspaceId,
    occurredAt: {
      gte: windowStart,
      lt: conversionOccurredAt,
    },
    eventType: {
      in: [
        "PAGE_VIEW",
        "SESSION_START",
        "FORM_SUBMIT",
        "BUTTON_CLICK",
        "SIGNUP",
        "LEAD_CREATED",
        "EMAIL_OPENED",
        "EMAIL_CLICKED",
        "SOCIAL_IMPRESSION",
        "SOCIAL_ENGAGEMENT",
        "SOCIAL_CLICK",
        "CAMPAIGN_INTERACTION",
      ],
    },
    trackingAllowed: true,
  };

  if (contactId) {
    where.contactId = contactId;
  } else if (anonymousId) {
    where.anonymousId = anonymousId;
  } else {
    return [];
  }

  const events = await db.analyticsEvent.findMany({
    where,
    orderBy: { occurredAt: "asc" },
    select: {
      id: true,
      utmSource: true,
      utmMedium: true,
      utmCampaign: true,
      utmTerm: true,
      utmContent: true,
      referrerUrl: true,
      landingPageUrl: true,
      channel: true,
      medium: true,
      occurredAt: true,
    },
  });

  return events.map((event, index) => ({
    id: event.id,
    analyticsEventId: event.id,
    channel: event.channel,
    medium: event.medium,
    campaign: event.utmCampaign,
    content: event.utmContent,
    term: event.utmTerm,
    referrerUrl: event.referrerUrl,
    landingPageUrl: event.landingPageUrl,
    occurredAt: event.occurredAt,
    touchpointIndex: index,
    totalTouchpoints: events.length,
  }));
}

function calculateFirstTouchWeight(touchpoints: Touchpoint[]): AttributionWeightedTouchpoint[] {
  if (touchpoints.length === 0) return [];
  return touchpoints.map((tp, i) => ({
    touchpoint: tp,
    weight: i === 0 ? 1 : 0,
  }));
}

function calculateLastTouchWeight(touchpoints: Touchpoint[]): AttributionWeightedTouchpoint[] {
  if (touchpoints.length === 0) return [];
  return touchpoints.map((tp, i) => ({
    touchpoint: tp,
    weight: i === touchpoints.length - 1 ? 1 : 0,
  }));
}

function calculateLinearWeight(touchpoints: Touchpoint[]): AttributionWeightedTouchpoint[] {
  if (touchpoints.length === 0) return [];
  const weight = 1 / touchpoints.length;
  return touchpoints.map((tp) => ({
    touchpoint: tp,
    weight,
  }));
}

function calculatePositionBasedWeight(
  touchpoints: Touchpoint[],
  firstWeight: number,
  lastWeight: number,
  middleWeight: number
): AttributionWeightedTouchpoint[] {
  if (touchpoints.length === 0) return [];
  if (touchpoints.length === 1) {
    return [{ touchpoint: touchpoints[0], weight: 1 }];
  }
  if (touchpoints.length === 2) {
    return [
      { touchpoint: touchpoints[0], weight: firstWeight },
      { touchpoint: touchpoints[1], weight: lastWeight },
    ];
  }
  
  const middleCount = touchpoints.length - 2;
  const middleWeightEach = middleWeight / middleCount;
  
  return touchpoints.map((tp, i) => {
    if (i === 0) return { touchpoint: tp, weight: firstWeight };
    if (i === touchpoints.length - 1) return { touchpoint: tp, weight: lastWeight };
    return { touchpoint: tp, weight: middleWeightEach };
  });
}

function calculateTimeDecayWeight(
  touchpoints: Touchpoint[],
  halfLifeDays: number,
  conversionOccurredAt: Date
): AttributionWeightedTouchpoint[] {
  if (touchpoints.length === 0) return [];
  
  const weights = touchpoints.map((tp) => {
    const daysDiff = (conversionOccurredAt.getTime() - tp.occurredAt.getTime()) / (1000 * 60 * 60 * 24);
    // Exponential decay: weight = 0.5^(days/halfLife)
    return Math.pow(0.5, daysDiff / halfLifeDays);
  });
  
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  
  return touchpoints.map((tp, i) => ({
    touchpoint: tp,
    weight: totalWeight > 0 ? weights[i] / totalWeight : 1 / touchpoints.length,
  }));
}

export function calculateAttributionWeights(
  touchpoints: Touchpoint[],
  model: AttributionModel,
  config: AttributionConfig,
  conversionOccurredAt: Date
): AttributionWeightedTouchpoint[] {
  switch (model) {
    case "FIRST_TOUCH":
      return calculateFirstTouchWeight(touchpoints);
    case "LAST_TOUCH":
      return calculateLastTouchWeight(touchpoints);
    case "LINEAR":
      return calculateLinearWeight(touchpoints);
    case "POSITION_BASED":
      return calculatePositionBasedWeight(
        touchpoints,
        config.positionBasedFirstWeight,
        config.positionBasedLastWeight,
        config.positionBasedMiddleWeight
      );
    case "TIME_DECAY":
      return calculateTimeDecayWeight(touchpoints, config.timeDecayHalfLifeDays, conversionOccurredAt);
    default:
      return calculateLinearWeight(touchpoints);
  }
}

export async function computeAttributionForConversion(
  workspaceId: string,
  conversionEvent: ConversionEvent,
  config: AttributionConfig
): Promise<{
  attributedTouchpoints: Array<{
    touchpointId: string;
    weight: number;
    channel: string | null;
    medium: string | null;
    campaign: string | null;
    content: string | null;
    term: string | null;
    referrerUrl: string | null;
    landingPageUrl: string | null;
    occurredAt: Date;
  }>;
  channelAttribution: Record<string, { revenue: Decimal; conversions: number; weight: number }>;
  mediumAttribution: Record<string, { revenue: Decimal; conversions: number; weight: number }>;
  campaignAttribution: Record<string, { revenue: Decimal; conversions: number; weight: number }>;
}> {
  const touchpoints = await getTouchpointsForConversion(
    workspaceId,
    conversionEvent.contactId,
    null, // We'd need to track anonymousId on conversion events
    conversionEvent.occurredAt,
    config.windowDays,
    config.windowType
  );

  const weightedTouchpoints = calculateAttributionWeights(
    touchpoints,
    config.model,
    config,
    conversionEvent.occurredAt
  );

  const attributedTouchpoints = weightedTouchpoints.map((wt) => ({
    touchpointId: wt.touchpoint.id,
    weight: wt.weight,
    channel: wt.touchpoint.channel,
    medium: wt.touchpoint.medium,
    campaign: wt.touchpoint.campaign,
    content: wt.touchpoint.content,
    term: wt.touchpoint.term,
    referrerUrl: wt.touchpoint.referrerUrl,
    landingPageUrl: wt.touchpoint.landingPageUrl,
    occurredAt: wt.touchpoint.occurredAt,
  }));

  // Aggregate by channel
  const channelAttribution: Record<string, { revenue: Decimal; conversions: number; weight: number }> = {};
  const mediumAttribution: Record<string, { revenue: Decimal; conversions: number; weight: number }> = {};
  const campaignAttribution: Record<string, { revenue: Decimal; conversions: number; weight: number }> = {};

  const revenue = conversionEvent.conversionValue || new Decimal(0);

  for (const wt of weightedTouchpoints) {
    const channel = wt.touchpoint.channel || "unknown";
    const medium = wt.touchpoint.medium || "unknown";
    const campaign = wt.touchpoint.campaign || "unknown";

    if (!channelAttribution[channel]) {
      channelAttribution[channel] = { revenue: new Decimal(0), conversions: 0, weight: 0 };
    }
    channelAttribution[channel].revenue = channelAttribution[channel].revenue.add(revenue.mul(wt.weight));
    channelAttribution[channel].conversions += 1;
    channelAttribution[channel].weight += wt.weight;

    if (!mediumAttribution[medium]) {
      mediumAttribution[medium] = { revenue: new Decimal(0), conversions: 0, weight: 0 };
    }
    mediumAttribution[medium].revenue = mediumAttribution[medium].revenue.add(revenue.mul(wt.weight));
    mediumAttribution[medium].conversions += 1;
    mediumAttribution[medium].weight += wt.weight;

    if (!campaignAttribution[campaign]) {
      campaignAttribution[campaign] = { revenue: new Decimal(0), conversions: 0, weight: 0 };
    }
    campaignAttribution[campaign].revenue = campaignAttribution[campaign].revenue.add(revenue.mul(wt.weight));
    campaignAttribution[campaign].conversions += 1;
    campaignAttribution[campaign].weight += wt.weight;
  }

  return {
    attributedTouchpoints,
    channelAttribution,
    mediumAttribution,
    campaignAttribution,
  };
}

export async function storeAttributionResult(
  workspaceId: string,
  conversionEvent: ConversionEvent,
  config: AttributionConfig,
  attribution: Awaited<ReturnType<typeof computeAttributionForConversion>>
): Promise<string> {
  const result = await db.attributionResult.create({
    data: {
      workspaceId,
      model: config.model,
      attributionWindowDays: config.windowDays,
      attributionWindowType: config.windowType,
      conversionEventId: conversionEvent.id,
      conversionType: conversionEvent.eventType,
      conversionValue: conversionEvent.conversionValue,
      conversionCurrency: conversionEvent.conversionCurrency,
      contactId: conversionEvent.contactId,
      dealId: conversionEvent.dealId,
      attributedTouchpoints: attribution.attributedTouchpoints as Prisma.InputJsonValue,
      channelAttribution: attribution.channelAttribution as Prisma.InputJsonValue,
      mediumAttribution: attribution.mediumAttribution as Prisma.InputJsonValue,
      campaignAttribution: attribution.campaignAttribution as Prisma.InputJsonValue,
      computedAt: new Date(),
      computationVersion: "1.0",
    },
    select: { id: true },
  });

  return result.id;
}

export async function recomputeAttributionForWorkspace(
  workspaceId: string,
  model?: AttributionModel,
  since?: Date
): Promise<{ processed: number; failed: number }> {
  const config = await getAttributionConfig(workspaceId);
  const targetModel = model || config.model;

  const where: Prisma.AnalyticsEventWhereInput = {
    workspaceId,
    eventType: {
      in: ["DEAL_WON", "LEAD_CONVERTED", "CONVERSION", "REVENUE", "SIGNUP"],
    },
  };

  if (since) {
    where.occurredAt = { gte: since };
  }

  const conversions = await db.analyticsEvent.findMany({
    where,
    orderBy: { occurredAt: "asc" },
    select: {
      id: true,
      eventType: true,
      contactId: true,
      conversionValue: true,
      conversionCurrency: true,
      occurredAt: true,
      utmSource: true,
      utmMedium: true,
      utmCampaign: true,
      utmTerm: true,
      utmContent: true,
      referrerUrl: true,
      landingPageUrl: true,
      channel: true,
      medium: true,
    },
  });

  let processed = 0;
  let failed = 0;

  for (const conversion of conversions) {
    try {
      const conversionEvent: ConversionEvent = {
        id: conversion.id,
        eventType: conversion.eventType,
        contactId: conversion.contactId,
        dealId: null, // Would need to link from metadata
        conversionValue: conversion.conversionValue,
        conversionCurrency: conversion.conversionCurrency,
        occurredAt: conversion.occurredAt,
        utmSource: conversion.utmSource,
        utmMedium: conversion.utmMedium,
        utmCampaign: conversion.utmCampaign,
        utmTerm: conversion.utmTerm,
        utmContent: conversion.utmContent,
        referrerUrl: conversion.referrerUrl,
        landingPageUrl: conversion.landingPageUrl,
        channel: conversion.channel,
        medium: conversion.medium,
      };

      const attribution = await computeAttributionForConversion(workspaceId, conversionEvent, config);
      await storeAttributionResult(workspaceId, conversionEvent, config, attribution);
      processed++;
    } catch (error) {
      console.error(`Failed to compute attribution for conversion ${conversion.id}:`, error);
      failed++;
    }
  }

  return { processed, failed };
}
