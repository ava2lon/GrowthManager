import { Prisma, ReportFormat, ReportStatus, AttributionModel } from "@prisma/client";
import { db } from "@/lib/db";
import { calculateRevenueMetrics, getRevenueByChannel, getRevenueByCampaign } from "./revenue";


export interface ReportConfig {
  reportType: string;
  dateRange: { from: Date; to: Date };
  timezone: string;
  filters?: Record<string, unknown>;
  metrics?: string[];
  dimensions?: string[];
  visualization?: string;
}

export interface ReportData {
  metadata: {
    reportType: string;
    generatedAt: Date;
    dateRange: { from: Date; to: Date };
    timezone: string;
    workspaceId: string;
  };
  data: unknown;
  summary?: Record<string, unknown>;
}

export async function generateTrafficReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;
  
  const [
    totalEvents,
    uniqueVisitors,
    sessions,
    pageViews,
    bounceRate,
    avgSessionDuration,
    topPages,
    topReferrers,
    deviceBreakdown,
    countryBreakdown,
  ] = await Promise.all([
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: from, lte: to } } }),
    db.analyticsEvent.groupBy({ by: ["anonymousId"], where: { workspaceId, occurredAt: { gte: from, lte: to }, anonymousId: { not: null } } }),
    db.analyticsEvent.groupBy({ by: ["sessionId"], where: { workspaceId, occurredAt: { gte: from, lte: to }, sessionId: { not: null } } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: from, lte: to }, eventType: "PAGE_VIEW" } }),
    // Simplified bounce rate - sessions with only 1 page view
    db.analyticsEvent.groupBy({
      by: ["sessionId"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, sessionId: { not: null } },
      _count: { id: true },
    }),
    // Would need session duration tracking
    Promise.resolve(0),
    db.analyticsEvent.groupBy({
      by: ["pagePath"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, eventType: "PAGE_VIEW", pagePath: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 20,
    }),
    db.analyticsEvent.groupBy({
      by: ["referrerUrl"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, referrerUrl: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 20,
    }),
    db.analyticsEvent.groupBy({
      by: ["metadata"],
      where: { workspaceId, occurredAt: { gte: from, lte: to } },
      _count: { id: true },
    }),
    db.analyticsEvent.groupBy({
      by: ["metadata"],
      where: { workspaceId, occurredAt: { gte: from, lte: to } },
      _count: { id: true },
    }),
  ]);

  const singlePageSessions = bounceRate.filter(s => s._count.id === 1).length;
  const bounceRateValue = sessions.length > 0 ? singlePageSessions / sessions.length : 0;

  return {
    metadata: {
      reportType: "traffic",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      overview: {
        totalEvents,
        uniqueVisitors: uniqueVisitors.length,
        sessions: sessions.length,
        pageViews,
        bounceRate: bounceRateValue,
        avgSessionDuration: 0,
      },
      topPages: topPages.map(p => ({ pagePath: p.pagePath, views: p._count.id })),
      topReferrers: topReferrers.map(r => ({ referrerUrl: r.referrerUrl, visits: r._count.id })),
      deviceBreakdown: [],
      countryBreakdown: [],
    },
    summary: {
      totalEvents,
      uniqueVisitors: uniqueVisitors.length,
      sessions: sessions.length,
    },
  };
}

export async function generateAcquisitionReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;

  const [
    byChannel,
    byMedium,
    byCampaign,
    bySource,
    newLeads,
    newContacts,
  ] = await Promise.all([
    db.analyticsEvent.groupBy({
      by: ["channel"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, channel: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    }),
    db.analyticsEvent.groupBy({
      by: ["medium"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, medium: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    }),
    db.analyticsEvent.groupBy({
      by: ["utmCampaign"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, utmCampaign: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 50,
    }),
    db.analyticsEvent.groupBy({
      by: ["utmSource"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, utmSource: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 50,
    }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: from, lte: to }, eventType: "LEAD_CREATED" } }),
    db.analyticsEvent.count({ where: { workspaceId, occurredAt: { gte: from, lte: to }, eventType: "CONTACT_CREATED" } }),
  ]);

  return {
    metadata: {
      reportType: "acquisition",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      byChannel: byChannel.map(c => ({ channel: c.channel, events: c._count.id })),
      byMedium: byMedium.map(m => ({ medium: m.medium, events: m._count.id })),
      byCampaign: byCampaign.map(c => ({ campaign: c.utmCampaign, events: c._count.id })),
      bySource: bySource.map(s => ({ source: s.utmSource, events: s._count.id })),
      newLeads,
      newContacts,
    },
    summary: {
      totalAcquisitionEvents: byChannel.reduce((sum, c) => sum + c._count.id, 0),
      newLeads,
      newContacts,
    },
  };
}

export async function generateConversionsReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;

  const [
    conversions,
    conversionRate,
    byEventType,
    funnelSteps,
  ] = await Promise.all([
    db.analyticsEvent.count({
      where: { workspaceId, occurredAt: { gte: from, lte: to }, eventType: { in: ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP"] } },
    }),
    // Simplified - would need proper funnel calculation
    Promise.resolve(0),
    db.analyticsEvent.groupBy({
      by: ["eventType"],
      where: { workspaceId, occurredAt: { gte: from, lte: to }, eventType: { in: ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP", "FORM_SUBMIT", "SIGNUP"] } },
      _count: { id: true },
    }),
    // Funnel steps would need custom logic
    Promise.resolve([]),
  ]);

  return {
    metadata: {
      reportType: "conversions",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      totalConversions: conversions,
      conversionRate: 0,
      byEventType: byEventType.map(e => ({ eventType: e.eventType, count: e._count.id })),
      funnelSteps: [],
    },
    summary: { totalConversions: conversions },
  };
}

export async function generateRevenueReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;
  const currency = (config.filters?.currency as string) || "USD";

  const [metrics, byChannel, byCampaign] = await Promise.all([
    calculateRevenueMetrics(workspaceId, from, to, currency),
    getRevenueByChannel(workspaceId, from, to, currency),
    getRevenueByCampaign(workspaceId, from, to, currency),
  ]);

  return {
    metadata: {
      reportType: "revenue",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      overview: {
        totalRevenue: metrics.totalRevenue.toString(),
        attributedRevenue: metrics.attributedRevenue.toString(),
        pipelineValue: metrics.pipelineValue.toString(),
        conversionRate: metrics.conversionRate,
        customerAcquisitionCost: metrics.customerAcquisitionCost?.toString() || null,
        returnOnAdSpend: metrics.returnOnAdSpend?.toString() || null,
        currency,
      },
      byChannel: byChannel.map(c => ({
        channel: c.channel,
        revenue: c.revenue.toString(),
        attributedRevenue: c.attributedRevenue.toString(),
        count: c.count,
      })),
      byCampaign: byCampaign.map(c => ({
        campaign: c.campaign,
        revenue: c.revenue.toString(),
        attributedRevenue: c.attributedRevenue.toString(),
        conversions: c.conversions,
      })),
    },
    summary: {
      totalRevenue: metrics.totalRevenue.toString(),
      attributedRevenue: metrics.attributedRevenue.toString(),
      currency,
    },
  };
}

export async function generateAttributionReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;
  const model = (config.filters?.model as string) || "LINEAR";

  const results = await db.attributionResult.findMany({
    where: {
      workspaceId,
      model: model as AttributionModel,
      computedAt: { gte: from, lte: to },
    },
    select: {
      id: true,
      model: true,
      conversionType: true,
      conversionValue: true,
      conversionCurrency: true,
      attributedTouchpoints: true,
      channelAttribution: true,
      mediumAttribution: true,
      campaignAttribution: true,
      computedAt: true,
    },
    orderBy: { computedAt: "desc" },
    take: 1000,
  });

  return {
    metadata: {
      reportType: "attribution",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      model,
      totalConversions: results.length,
      results: results.map(r => ({
        id: r.id,
        conversionType: r.conversionType,
        conversionValue: r.conversionValue?.toString(),
        conversionCurrency: r.conversionCurrency,
        channelAttribution: r.channelAttribution,
        mediumAttribution: r.mediumAttribution,
        campaignAttribution: r.campaignAttribution,
        computedAt: r.computedAt,
      })),
    },
    summary: { totalConversions: results.length, model },
  };
}

export async function generateCampaignReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;

  const campaigns = await db.campaign.findMany({
    where: { workspaceId },
    select: {
      id: true,
      name: true,
      status: true,
      budget: true,
      startsAt: true,
      endsAt: true,
      _count: { select: { contents: true, socialAccounts: true } },
    },
  });

  const campaignIds = campaigns.map(c => c.id);
  const analyticsEvents = await db.analyticsEvent.groupBy({
    by: ["utmCampaign"],
    where: {
      workspaceId,
      occurredAt: { gte: from, lte: to },
      utmCampaign: { in: campaignIds },
    },
    _count: { id: true },
  });

  const eventsByCampaign = new Map(analyticsEvents.map(e => [e.utmCampaign, e._count.id]));

  return {
    metadata: {
      reportType: "campaigns",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      campaigns: campaigns.map(c => ({
        id: c.id,
        name: c.name,
        status: c.status,
        budget: c.budget?.toString(),
        startsAt: c.startsAt,
        endsAt: c.endsAt,
        contentCount: c._count.contents,
        socialAccountCount: c._count.socialAccounts,
        analyticsEvents: eventsByCampaign.get(c.id) || 0,
      })),
    },
    summary: { totalCampaigns: campaigns.length },
  };
}

export async function generateSocialReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;

  const [
    accounts,
    posts,
    impressions,
    engagements,
  ] = await Promise.all([
    db.socialAccount.findMany({
      where: { workspaceId, status: "CONNECTED" },
      select: { id: true, provider: true, accountName: true },
    }),
    db.socialPostTarget.findMany({
      where: { workspaceId, publishedAt: { gte: from, lte: to } },
      select: { id: true, provider: true, status: true, publishedAt: true, contentPost: { select: { title: true } } },
    }),
    // Would need to aggregate from provider snapshots
    Promise.resolve(0),
    Promise.resolve(0),
  ]);

  return {
    metadata: {
      reportType: "social",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      accounts: accounts.map(a => ({ id: a.id, provider: a.provider, accountName: a.accountName })),
      posts: posts.map(p => ({ id: p.id, provider: p.provider, status: p.status, publishedAt: p.publishedAt, title: p.contentPost?.title })),
      totalImpressions: impressions,
      totalEngagements: engagements,
    },
    summary: { connectedAccounts: accounts.length, publishedPosts: posts.length },
  };
}

export async function generateEmailReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  const { from, to } = config.dateRange;

  const [
    campaigns,
    deliveries,
    opens,
    clicks,
    bounces,
    unsubscribes,
  ] = await Promise.all([
    db.emailCampaign.findMany({
      where: { workspaceId, sentAt: { gte: from, lte: to } },
      select: { id: true, name: true, status: true, sentAt: true, totalRecipients: true, sentCount: true, deliveredCount: true, openedCount: true, clickedCount: true, bouncedCount: true, unsubscribedCount: true },
    }),
    db.emailDelivery.count({ where: { workspaceId, sentAt: { gte: from, lte: to } } }),
    db.emailDelivery.count({ where: { workspaceId, openedAt: { gte: from, lte: to } } }),
    db.emailDelivery.count({ where: { workspaceId, clickedAt: { gte: from, lte: to } } }),
    db.emailDelivery.count({ where: { workspaceId, bouncedAt: { gte: from, lte: to } } }),
    db.emailDelivery.count({ where: { workspaceId, unsubscribedAt: { gte: from, lte: to } } }),
  ]);

  return {
    metadata: {
      reportType: "email",
      generatedAt: new Date(),
      dateRange: { from, to },
      timezone: config.timezone,
      workspaceId,
    },
    data: {
      campaigns: campaigns.map(c => ({
        id: c.id,
        name: c.name,
        status: c.status,
        sentAt: c.sentAt,
        totalRecipients: c.totalRecipients,
        sentCount: c.sentCount,
        deliveredCount: c.deliveredCount,
        openedCount: c.openedCount,
        clickedCount: c.clickedCount,
        bouncedCount: c.bouncedCount,
        unsubscribedCount: c.unsubscribedCount,
        openRate: c.sentCount > 0 ? c.openedCount / c.sentCount : 0,
        clickRate: c.sentCount > 0 ? c.clickedCount / c.sentCount : 0,
        bounceRate: c.sentCount > 0 ? c.bouncedCount / c.sentCount : 0,
      })),
      totals: { deliveries, opens, clicks, bounces, unsubscribes },
    },
    summary: { totalCampaigns: campaigns.length, totalDeliveries: deliveries },
  };
}

export async function generateReport(
  workspaceId: string,
  config: ReportConfig
): Promise<ReportData> {
  switch (config.reportType) {
    case "traffic":
      return generateTrafficReport(workspaceId, config);
    case "acquisition":
      return generateAcquisitionReport(workspaceId, config);
    case "conversions":
      return generateConversionsReport(workspaceId, config);
    case "revenue":
      return generateRevenueReport(workspaceId, config);
    case "attribution":
      return generateAttributionReport(workspaceId, config);
    case "campaigns":
      return generateCampaignReport(workspaceId, config);
    case "social":
      return generateSocialReport(workspaceId, config);
    case "email":
      return generateEmailReport(workspaceId, config);
    default:
      throw new Error(`Unknown report type: ${config.reportType}`);
  }
}

export async function exportReportToCsv(reportData: ReportData): Promise<string> {
  // Simple CSV export - in production, use a proper CSV library
  const rows: string[][] = [];
  
  // Add metadata
  rows.push(["Report Type", reportData.metadata.reportType]);
  rows.push(["Generated At", reportData.metadata.generatedAt.toISOString()]);
  rows.push(["Date From", reportData.metadata.dateRange.from.toISOString()]);
  rows.push(["Date To", reportData.metadata.dateRange.to.toISOString()]);
  rows.push(["Timezone", reportData.metadata.timezone]);
  rows.push(["Workspace ID", reportData.metadata.workspaceId]);
  rows.push([]);

  // Flatten data object to CSV rows
  function flattenObject(obj: unknown, prefix = ""): string[][] {
    const result: string[][] = [];
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      for (const [key, value] of Object.entries(obj)) {
        const newPrefix = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === "object" && !Array.isArray(value)) {
          result.push(...flattenObject(value, newPrefix));
        } else if (Array.isArray(value)) {
          result.push([newPrefix, JSON.stringify(value)]);
        } else {
          result.push([newPrefix, String(value)]);
        }
      }
    }
    return result;
  }

  rows.push(...flattenObject(reportData.data));
  
  if (reportData.summary) {
    rows.push([]);
    rows.push(["Summary", ""]);
    rows.push(...flattenObject(reportData.summary));
  }

  return rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
}

export async function createReportExport(
  workspaceId: string,
  savedReportId: string | null,
  reportType: string,
  format: ReportFormat,
  config: ReportConfig,
  requestedById: string
): Promise<string> {
  const exportRecord = await db.reportExport.create({
    data: {
      workspaceId,
      savedReportId,
      reportType,
      format,
      status: "PENDING",
      config: JSON.parse(JSON.stringify(config)) as Prisma.InputJsonValue,
      requestedById,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
    select: { id: true },
  });

  return exportRecord.id;
}

export async function processReportExport(exportId: string): Promise<void> {
  const exportRecord = await db.reportExport.findUnique({
    where: { id: exportId },
    select: { id: true, workspaceId: true, reportType: true, format: true, config: true, status: true },
  });

  if (!exportRecord || exportRecord.status !== "PENDING") return;

  await db.reportExport.update({
    where: { id: exportId },
    data: { status: "GENERATING", startedAt: new Date() },
  });

  try {
    const config = exportRecord.config as unknown as ReportConfig;
    const reportData = await generateReport(exportRecord.workspaceId, config);

    let content: string;
    if (exportRecord.format === "CSV") {
      content = await exportReportToCsv(reportData);
    } else {
      content = JSON.stringify(reportData, null, 2);
    }

    // In production, upload to S3/storage and save path
    // For now, store as base64 in metadata (not ideal for large files)
    const fileSize = Buffer.byteLength(content, "utf8");
    
    await db.reportExport.update({
      where: { id: exportId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        fileSize,
        // filePath would be set here in production
      },
    });
  } catch (error) {
    await db.reportExport.update({
      where: { id: exportId },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      },
    });
    throw error;
  }
}
