import { Prisma, RevenueEventType, DealStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";

export interface RevenueCalculationResult {
  totalRevenue: Decimal;
  attributedRevenue: Decimal;
  pipelineValue: Decimal;
  conversionRate: number;
  customerAcquisitionCost: Decimal | null;
  returnOnAdSpend: Decimal | null;
  currency: string;
}

export interface CurrencyConversionResult {
  amountUsd: Decimal;
  exchangeRate: Decimal;
  rateRecordedAt: Date;
}

const USD_CURRENCY = "USD";

export async function getExchangeRate(
  workspaceId: string,
  fromCurrency: string,
  toCurrency: string = USD_CURRENCY,
  atDate: Date = new Date()
): Promise<CurrencyConversionResult | null> {
  if (fromCurrency === toCurrency) {
    return {
      amountUsd: new Decimal(1),
      exchangeRate: new Decimal(1),
      rateRecordedAt: atDate,
    };
  }

  const rate = await db.currencyExchangeRate.findFirst({
    where: {
      workspaceId,
      fromCurrency: fromCurrency.toUpperCase(),
      toCurrency: toCurrency.toUpperCase(),
      validFrom: { lte: atDate },
      OR: [{ validUntil: null }, { validUntil: { gte: atDate } }],
    },
    orderBy: { validFrom: "desc" },
  });

  if (!rate) return null;

  return {
    amountUsd: rate.rate,
    exchangeRate: rate.rate,
    rateRecordedAt: rate.recordedAt,
  };
}

export async function convertToUsd(
  workspaceId: string,
  amount: Decimal,
  fromCurrency: string,
  atDate: Date = new Date()
): Promise<{ amountUsd: Decimal; exchangeRate: Decimal } | null> {
  if (fromCurrency.toUpperCase() === USD_CURRENCY) {
    return { amountUsd: amount, exchangeRate: new Decimal(1) };
  }

  const rate = await getExchangeRate(workspaceId, fromCurrency, USD_CURRENCY, atDate);
  if (!rate) return null;

  return {
    amountUsd: amount.mul(rate.exchangeRate),
    exchangeRate: rate.exchangeRate,
  };
}

export async function createRevenueEventFromDeal(
  workspaceId: string,
  dealId: string,
  attributionResultId?: string
): Promise<{ revenueEventId: string; amountUsd: Decimal } | null> {
  const deal = await db.deal.findUnique({
    where: { id: dealId },
    select: {
      id: true,
      workspaceId: true,
      value: true,
      currency: true,
      status: true,
      actualCloseAt: true,
      contactId: true,
      ownerId: true,
    },
  });

  if (!deal || deal.status !== "WON" || !deal.actualCloseAt) {
    return null;
  }

  const conversion = await convertToUsd(workspaceId, deal.value, deal.currency, deal.actualCloseAt);
  if (!conversion) {
    // Can't convert - record without USD normalization
    const revenueEvent = await db.revenueEvent.create({
      data: {
        workspaceId,
        eventType: "DEAL_WON",
        sourceEntityType: "Deal",
        sourceEntityId: deal.id,
        amount: deal.value,
        currency: deal.currency,
        amountUsd: null,
        exchangeRate: null,
        exchangeRateAt: null,
        attributedAmount: null,
        attributedAmountUsd: null,
        attributionResultId,
        contactId: deal.contactId,
        dealId: deal.id,
        status: "VERIFIED",
        verifiedAt: deal.actualCloseAt,
        occurredAt: deal.actualCloseAt,
      },
      select: { id: true },
    });
    return { revenueEventId: revenueEvent.id, amountUsd: new Decimal(0) };
  }

  let attributedAmountUsd: Decimal | null = null;
  if (attributionResultId) {
    const attribution = await db.attributionResult.findUnique({
      where: { id: attributionResultId },
      select: { conversionValue: true, conversionCurrency: true },
    });
    if (attribution?.conversionValue) {
      const attrConversion = await convertToUsd(
        workspaceId,
        attribution.conversionValue,
        attribution.conversionCurrency || deal.currency,
        deal.actualCloseAt
      );
      if (attrConversion) {
        attributedAmountUsd = attrConversion.amountUsd;
      }
    }
  }

  const revenueEvent = await db.revenueEvent.create({
    data: {
      workspaceId,
      eventType: "DEAL_WON",
      sourceEntityType: "Deal",
      sourceEntityId: deal.id,
      amount: deal.value,
      currency: deal.currency,
      amountUsd: conversion.amountUsd,
      exchangeRate: conversion.exchangeRate,
      exchangeRateAt: deal.actualCloseAt,
      attributedAmount: deal.value,
      attributedAmountUsd,
      attributionResultId,
      contactId: deal.contactId,
      dealId: deal.id,
      status: "VERIFIED",
      verifiedAt: deal.actualCloseAt,
      occurredAt: deal.actualCloseAt,
    },
    select: { id: true },
  });

  return { revenueEventId: revenueEvent.id, amountUsd: conversion.amountUsd };
}

export async function calculateRevenueMetrics(
  workspaceId: string,
  fromDate: Date,
  toDate: Date,
  currency: string = USD_CURRENCY
): Promise<RevenueCalculationResult> {
  // Get verified revenue events in date range
  const revenueEvents = await db.revenueEvent.findMany({
    where: {
      workspaceId,
      status: "VERIFIED",
      occurredAt: { gte: fromDate, lte: toDate },
    },
    select: {
      amount: true,
      currency: true,
      amountUsd: true,
      attributedAmount: true,
      attributedAmountUsd: true,
    },
  });

  let totalRevenue = new Decimal(0);
  let attributedRevenue = new Decimal(0);

  for (const event of revenueEvents) {
    if (currency === USD_CURRENCY && event.amountUsd) {
      totalRevenue = totalRevenue.add(event.amountUsd);
    } else if (event.currency === currency) {
      totalRevenue = totalRevenue.add(event.amount);
    } else {
      // Would need conversion - for now skip mixed currencies
      continue;
    }

    if (event.attributedAmountUsd && currency === USD_CURRENCY) {
      attributedRevenue = attributedRevenue.add(event.attributedAmountUsd);
    } else if (event.attributedAmount && event.currency === currency) {
      attributedRevenue = attributedRevenue.add(event.attributedAmount);
    }
  }

  // Get pipeline value (open deals)
  const openDeals = await db.deal.findMany({
    where: {
      workspaceId,
      status: "OPEN",
      isDeleted: false,
    },
    select: { value: true, currency: true, probability: true },
  });

  let pipelineValue = new Decimal(0);
  for (const deal of openDeals) {
    if (deal.currency === currency) {
      pipelineValue = pipelineValue.add(deal.value.mul(deal.probability / 100));
    } else if (currency === USD_CURRENCY) {
      const converted = await convertToUsd(workspaceId, deal.value, deal.currency);
      if (converted) {
        pipelineValue = pipelineValue.add(converted.amountUsd.mul(deal.probability / 100));
      }
    }
  }

  // Calculate conversion rate (won deals / total deals in period)
  const [wonDeals, totalDeals] = await Promise.all([
    db.deal.count({
      where: {
        workspaceId,
        status: "WON",
        actualCloseAt: { gte: fromDate, lte: toDate },
        isDeleted: false,
      },
    }),
    db.deal.count({
      where: {
        workspaceId,
        isDeleted: false,
        OR: [
          { actualCloseAt: { gte: fromDate, lte: toDate } },
          { createdAt: { gte: fromDate, lte: toDate }, status: "OPEN" },
        ],
      },
    }),
  ]);

  const conversionRate = totalDeals > 0 ? wonDeals / totalDeals : 0;

  // CAC and ROAS require spend data which we don't have yet
  // These would come from ad platform integrations
  const customerAcquisitionCost = null;
  const returnOnAdSpend = null;

  return {
    totalRevenue,
    attributedRevenue,
    pipelineValue,
    conversionRate,
    customerAcquisitionCost,
    returnOnAdSpend,
    currency,
  };
}

export async function getRevenueByChannel(
  workspaceId: string,
  fromDate: Date,
  toDate: Date,
  currency: string = USD_CURRENCY
): Promise<Array<{ channel: string; revenue: Decimal; attributedRevenue: Decimal; count: number }>> {
  const attributionResults = await db.attributionResult.findMany({
    where: {
      workspaceId,
      computedAt: { gte: fromDate, lte: toDate },
    },
    select: { channelAttribution: true },
  });

  const channelMap = new Map<string, { revenue: Decimal; attributedRevenue: Decimal; count: number }>();

  for (const result of attributionResults) {
    const attribution = result.channelAttribution as Record<string, { revenue: Decimal; conversions: number; weight: number }> | null;
    if (!attribution) continue;

    for (const [channel, data] of Object.entries(attribution)) {
      const existing = channelMap.get(channel) || { revenue: new Decimal(0), attributedRevenue: new Decimal(0), count: 0 };
      existing.revenue = existing.revenue.add(data.revenue);
      existing.attributedRevenue = existing.attributedRevenue.add(data.revenue); // Same for now
      existing.count += data.conversions;
      channelMap.set(channel, existing);
    }
  }

  return Array.from(channelMap.entries()).map(([channel, data]) => ({
    channel,
    ...data,
  }));
}

export async function getRevenueByCampaign(
  workspaceId: string,
  fromDate: Date,
  toDate: Date,
  currency: string = USD_CURRENCY
): Promise<Array<{ campaign: string; revenue: Decimal; attributedRevenue: Decimal; conversions: number }>> {
  const attributionResults = await db.attributionResult.findMany({
    where: {
      workspaceId,
      computedAt: { gte: fromDate, lte: toDate },
    },
    select: { campaignAttribution: true },
  });

  const campaignMap = new Map<string, { revenue: Decimal; attributedRevenue: Decimal; conversions: number }>();

  for (const result of attributionResults) {
    const attribution = result.campaignAttribution as Record<string, { revenue: Decimal; conversions: number; weight: number }> | null;
    if (!attribution) continue;

    for (const [campaign, data] of Object.entries(attribution)) {
      const existing = campaignMap.get(campaign) || { revenue: new Decimal(0), attributedRevenue: new Decimal(0), conversions: 0 };
      existing.revenue = existing.revenue.add(data.revenue);
      existing.attributedRevenue = existing.attributedRevenue.add(data.revenue);
      existing.conversions += data.conversions;
      campaignMap.set(campaign, existing);
    }
  }

  return Array.from(campaignMap.entries()).map(([campaign, data]) => ({
    campaign,
    ...data,
  }));
}
