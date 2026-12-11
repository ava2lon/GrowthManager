import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";
import { AnalyticsEventType } from "@prisma/client";

const getWorkspaceAnalyticsInputSchema = {
  type: "object" as const,
  properties: {
    startDate: { type: "string", format: "date-time" },
    endDate: { type: "string", format: "date-time" },
    metrics: { type: "array", items: { type: "string" } },
    groupBy: { type: "string", enum: ["day", "week", "month", "channel", "campaign"] },
    filters: { type: "object" },
  },
  required: [],
  additionalProperties: false,
};

type WorkspaceAnalyticsInput = {startDate?: string; endDate?: string; metrics?: string[]; groupBy?: "day" | "week" | "month" | "channel" | "campaign"; filters?: Prisma.AnalyticsEventWhereInput};
type GenerateReportInput = {reportType: string; name: string; description?: string; startDate?: string; endDate?: string; format?: string; scheduledCron?: string; config?: Record<string, unknown>};
type AnalyzeAttributionInput = {conversionId?: string; lookbackDays?: number; model?: "first_touch" | "last_touch" | "linear" | "time_decay" | "position_based"};

export class GetWorkspaceAnalyticsTool extends BaseTool {
  readonly definition = {
    name: "analytics.getWorkspaceAnalytics",
    displayName: "Get Workspace Analytics",
    description: "Retrieve workspace-level analytics and metrics",
    category: "ANALYTICS" as const,
    inputSchema: getWorkspaceAnalyticsInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        summary: {
          type: "object" as const,
          properties: {
            totalVisitors: { type: "number" },
            totalSessions: { type: "number" },
            totalPageviews: { type: "number" },
            bounceRate: { type: "number" },
            avgSessionDuration: { type: "number" },
            conversions: { type: "number" },
            conversionRate: { type: "number" },
            revenue: { type: "number" },
          },
        },
        timeSeries: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              date: { type: "string" },
              visitors: { type: "number" },
              sessions: { type: "number" },
              pageviews: { type: "number" },
              conversions: { type: "number" },
              revenue: { type: "number" },
            },
          },
        },
        byChannel: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              channel: { type: "string" },
              visitors: { type: "number" },
              sessions: { type: "number" },
              conversions: { type: "number" },
              revenue: { type: "number" },
            },
          },
        },
        byCampaign: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              campaignId: { type: "string" },
              campaignName: { type: "string" },
              visitors: { type: "number" },
              sessions: { type: "number" },
              conversions: { type: "number" },
              revenue: { type: "number" },
            },
          },
        },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 20,
    requiresApproval: false,
    requiredPermissions: ["analytics.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "analytics.getWorkspaceAnalytics",
    handlerConfig: {},
    tags: ["analytics", "workspace", "metrics"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { startDate, endDate, metrics, groupBy = "day", filters } = input as WorkspaceAnalyticsInput;

    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    const events = await db.analyticsEvent.findMany({
      where: {
        workspaceId: context.workspaceId,
        occurredAt: { gte: start, lte: end },
        ...(filters || {}),
      },
      orderBy: { occurredAt: "asc" },
      take: 10000,
    });

    const conversions = await db.analyticsEvent.findMany({
      where: {
        workspaceId: context.workspaceId,
        eventType: { in: ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP", "REVENUE"] },
        occurredAt: { gte: start, lte: end },
      },
      take: 10000,
    });

    const revenueEvents = await db.revenueEvent.findMany({
      where: {
        workspaceId: context.workspaceId,
        occurredAt: { gte: start, lte: end },
      },
      take: 10000,
    });

    const summary = {
      totalVisitors: new Set(events.map(e => e.visitorId).filter(Boolean)).size,
      totalSessions: new Set(events.map(e => e.sessionId).filter(Boolean)).size,
      totalPageviews: events.filter(e => e.eventType === AnalyticsEventType.PAGE_VIEW).length,
      bounceRate: 0,
      avgSessionDuration: 0,
      conversions: conversions.length,
      conversionRate: 0,
      revenue: revenueEvents.reduce((sum, r) => sum + Number(r.amountUsd || 0), 0),
    };

    if (summary.totalSessions > 0) {
      const bounceSessions = events
        .filter(e => e.eventType === AnalyticsEventType.PAGE_VIEW)
        .reduce((acc, e) => {
          const key = e.sessionId || "";
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      const bounced = Object.values(bounceSessions).filter(v => v === 1).length;
      summary.bounceRate = bounced / summary.totalSessions;
    }

    const timeSeriesMap = new Map<string, { visitors: Set<string>; sessions: Set<string>; pageviews: number; conversions: number; revenue: number }>();

    for (const event of events) {
      const dateKey = event.occurredAt.toISOString().split("T")[0];
      if (!timeSeriesMap.has(dateKey)) {
        timeSeriesMap.set(dateKey, { visitors: new Set(), sessions: new Set(), pageviews: 0, conversions: 0, revenue: 0 });
      }
      const entry = timeSeriesMap.get(dateKey)!;
      if (event.visitorId) entry.visitors.add(event.visitorId);
      if (event.sessionId) entry.sessions.add(event.sessionId);
      if (event.eventType === AnalyticsEventType.PAGE_VIEW) entry.pageviews++;
    }

    for (const conv of conversions) {
      const dateKey = conv.occurredAt.toISOString().split("T")[0];
      if (timeSeriesMap.has(dateKey)) {
        timeSeriesMap.get(dateKey)!.conversions++;
      }
    }

    for (const rev of revenueEvents) {
      const dateKey = rev.occurredAt.toISOString().split("T")[0];
      if (timeSeriesMap.has(dateKey)) {
        timeSeriesMap.get(dateKey)!.revenue += Number(rev.amountUsd || 0);
      }
    }

    const timeSeries = Array.from(timeSeriesMap.entries()).map(([date, entry]) => ({
      date,
      visitors: entry.visitors.size,
      sessions: entry.sessions.size,
      pageviews: entry.pageviews,
      conversions: entry.conversions,
      revenue: entry.revenue,
    }));

    const channelMap = new Map<string, { visitors: Set<string>; sessions: Set<string>; conversions: number; revenue: number }>();
    for (const event of events) {
      const channel = event.channel || "direct";
      if (!channelMap.has(channel)) {
        channelMap.set(channel, { visitors: new Set(), sessions: new Set(), conversions: 0, revenue: 0 });
      }
      const entry = channelMap.get(channel)!;
      if (event.visitorId) entry.visitors.add(event.visitorId);
      if (event.sessionId) entry.sessions.add(event.sessionId);
    }

    for (const conv of conversions) {
      const channel = conv.channel || "direct";
      if (channelMap.has(channel)) {
        channelMap.get(channel)!.conversions++;
      }
    }

    for (const rev of revenueEvents) {
      const channel = rev.currency || "direct";
      if (channelMap.has(channel)) {
        channelMap.get(channel)!.revenue += Number(rev.amountUsd || 0);
      }
    }

    const byChannel = Array.from(channelMap.entries()).map(([channel, entry]) => ({
      channel,
      visitors: entry.visitors.size,
      sessions: entry.sessions.size,
      conversions: entry.conversions,
      revenue: entry.revenue,
    }));

    const campaignMap = new Map<string, { campaignId: string; campaignName: string; visitors: Set<string>; sessions: Set<string>; conversions: number; revenue: number }>();
    for (const event of events) {
      const campaignId = event.utmCampaign || "unknown";
      if (!campaignMap.has(campaignId)) {
        campaignMap.set(campaignId, { campaignId, campaignName: campaignId, visitors: new Set(), sessions: new Set(), conversions: 0, revenue: 0 });
      }
      const entry = campaignMap.get(campaignId)!;
      if (event.visitorId) entry.visitors.add(event.visitorId);
      if (event.sessionId) entry.sessions.add(event.sessionId);
    }

    for (const conv of conversions) {
      const campaignId = conv.utmCampaign || "unknown";
      if (campaignMap.has(campaignId)) {
        campaignMap.get(campaignId)!.conversions++;
      }
    }

    for (const rev of revenueEvents) {
      const campaignId = rev.metadata as { campaignId?: string } | null;
      const cid = campaignId?.campaignId || "unknown";
      if (campaignMap.has(cid)) {
        campaignMap.get(cid)!.revenue += Number(rev.amountUsd || 0);
      }
    }

    const byCampaign = Array.from(campaignMap.entries()).map(([_, entry]) => ({
      campaignId: entry.campaignId,
      campaignName: entry.campaignName,
      visitors: entry.visitors.size,
      sessions: entry.sessions.size,
      conversions: entry.conversions,
      revenue: entry.revenue,
    }));

    return { summary, timeSeries, byChannel, byCampaign };
  }
}

const generateReportInputSchema = {
  type: "object" as const,
  properties: {
    reportType: { type: "string", enum: ["traffic", "acquisition", "conversions", "revenue", "attribution", "campaigns", "social", "email"] },
    name: { type: "string" },
    description: { type: "string" },
    startDate: { type: "string", format: "date-time" },
    endDate: { type: "string", format: "date-time" },
    format: { type: "string", enum: ["CSV", "JSON"] },
    scheduledCron: { type: "string" },
  },
  required: [],
  additionalProperties: false,
};

export class GenerateReportTool extends BaseTool {
  readonly definition = {
    name: "analytics.generateReport",
    displayName: "Generate Report",
    description: "Generate a scheduled or on-demand report",
    category: "ANALYTICS" as const,
    inputSchema: generateReportInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        type: { type: "string" },
        status: { type: "string" },
        generatedAt: { type: "string" },
      },
    },
    timeoutSeconds: 60,
    maxRetries: 2,
    rateLimitPerMinute: 5,
    requiresApproval: false,
    requiredPermissions: ["analytics.read"],
    sensitiveAction: false,
    idempotent: false,
    handler: "analytics.generateReport",
    handlerConfig: {},
    tags: ["analytics", "report"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { reportType, name, description, startDate, endDate, format, scheduledCron, config } = input as GenerateReportInput;

    const report = await db.savedReport.create({
      data: {
        workspaceId: context.workspaceId,
        name,
        description: description ?? null,
        reportType,
        config: { ...(config ?? {}), startDate, endDate, format },
        isScheduled: !!scheduledCron,
        nextRunAt: scheduledCron ? new Date() : null,
        createdById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "analytics.report_generated",
        entityType: "SavedReport",
        entityId: report.id,
        metadata: { tool: "analytics.generateReport", agentId: context.agentId, reportType },
      },
    });

    return { id: report.id, name: report.name, type: report.reportType, status: "PENDING", generatedAt: report.createdAt.toISOString() };
  }
}

const analyzeAttributionInputSchema = {
  type: "object" as const,
  properties: {
    conversionId: { type: "string" },
    lookbackDays: { type: "number", minimum: 1, maximum: 365, default: 30 },
    model: { type: "string", enum: ["first_touch", "last_touch", "linear", "time_decay", "position_based"], default: "linear" },
  },
  required: [],
  additionalProperties: false,
};

export class AnalyzeAttributionTool extends BaseTool {
  readonly definition = {
    name: "analytics.analyzeAttribution",
    displayName: "Analyze Attribution",
    description: "Analyze marketing attribution for conversions",
    category: "ANALYTICS" as const,
    inputSchema: analyzeAttributionInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        attribution: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              touchpointId: { type: "string" },
              channel: { type: "string" },
              campaignId: { type: "string" },
              campaignName: { type: "string" },
              timestamp: { type: "string" },
              weight: { type: "number" },
              revenue: { type: "number" },
            },
          },
        },
        model: { type: "string" },
        totalRevenue: { type: "number" },
        totalConversions: { type: "number" },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 20,
    requiresApproval: false,
    requiredPermissions: ["analytics.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "analytics.analyzeAttribution",
    handlerConfig: {},
    tags: ["analytics", "attribution", "analysis"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { conversionId, lookbackDays = 30, model = "linear" } = input as AnalyzeAttributionInput;

    const where: Prisma.AnalyticsEventWhereInput = { workspaceId: context.workspaceId };

    if (conversionId) {
      where.id = conversionId;
    }

    const conversions = await db.analyticsEvent.findMany({
      where: {
        ...where,
        eventType: { in: ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP", "REVENUE"] },
        occurredAt: { gte: new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000) },
      },
      take: 1000,
    });

    const attribution: Array<{
      touchpointId: string;
      channel: string;
      campaignId: string;
      campaignName: string;
      timestamp: string;
      weight: number;
      revenue: number;
    }> = [];
    let totalRevenue = 0;
    let totalConversions = 0;

    for (const conv of conversions) {
      totalConversions++;
      totalRevenue += Number(conv.conversionValue || 0);

      const touchpoints = await db.analyticsEvent.findMany({
        where: {
          workspaceId: context.workspaceId,
          sessionId: conv.sessionId,
          occurredAt: { lte: conv.occurredAt },
        },
        orderBy: { occurredAt: "asc" },
        take: 100,
      });

      if (touchpoints.length === 0) continue;

      let weights: number[];
      if (model === "first_touch") {
        weights = touchpoints.map((_, i) => i === 0 ? 1 : 0);
      } else if (model === "last_touch") {
        weights = touchpoints.map((_, i) => i === touchpoints.length - 1 ? 1 : 0);
      } else if (model === "linear") {
        weights = touchpoints.map(() => 1 / touchpoints.length);
      } else if (model === "time_decay") {
        const halfLife = 7 * 24 * 60 * 60 * 1000;
        const now = Date.now();
        const rawWeights = touchpoints.map(tp => Math.exp(-(now - tp.occurredAt.getTime()) / halfLife));
        const sum = rawWeights.reduce((a, b) => a + b, 0);
        weights = rawWeights.map(w => w / sum);
      } else if (model === "position_based") {
        weights = touchpoints.map((_, i) => {
          if (touchpoints.length === 1) return 1;
          if (i === 0 || i === touchpoints.length - 1) return 0.4;
          return 0.2 / (touchpoints.length - 2);
        });
      } else {
        weights = touchpoints.map(() => 1 / touchpoints.length);
      }

      touchpoints.forEach((tp, i) => {
        attribution.push({
          touchpointId: tp.id,
          channel: tp.channel || "direct",
          campaignId: tp.utmCampaign || "",
          campaignName: tp.utmCampaign || "",
          timestamp: tp.occurredAt.toISOString(),
          weight: weights[i],
          revenue: Number(conv.conversionValue || 0) * weights[i],
        });
      });
    }

    return { attribution, model, totalRevenue, totalConversions };
  }
}

export function registerAnalyticsTools(registry: ToolRegistry) {
  registry.register(new GetWorkspaceAnalyticsTool());
  registry.register(new GenerateReportTool());
  registry.register(new AnalyzeAttributionTool());
}
