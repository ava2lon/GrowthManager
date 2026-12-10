import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolExecutionResult } from "../tools";

const getWorkspaceAnalyticsInputSchema = {
  type: "object",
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

export class GetWorkspaceAnalyticsTool extends BaseTool {
  readonly definition = {
    name: "analytics.getWorkspaceAnalytics",
    displayName: "Get Workspace Analytics",
    description: "Retrieve workspace-level analytics and metrics",
    category: "ANALYTICS" as const,
    inputSchema: getWorkspaceAnalyticsInputSchema,
    outputSchema: {
      type: "object",
      properties: {
        summary: {
          type: "object",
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
            type: "object",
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
            type: "object",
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
            type: "object",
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

  protected async run(input: any, context: ToolExecutionContext): Promise<any> {
    const { startDate, endDate, metrics, groupBy = "day", filters } = input;
    
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    const events = await db.analyticsEvent.findMany({
      where: {
        workspaceId: context.workspaceId,
        timestamp: { gte: start, lte: end },
        ...(filters || {}),
      },
      orderBy: { timestamp: "asc" },
      take: 10000,
    });

    const conversions = await db.conversionEvent.findMany({
      where: {
        workspaceId: context.workspaceId,
        timestamp: { gte: start, lte: end },
      },
      take: 10000,
    });

    const revenue = await db.revenueEvent.findMany({
      where: {
        workspaceId: context.workspaceId,
        timestamp: { gte: start, lte: end },
      },
      take: 10000,
    });

    const summary = {
      totalVisitors: new Set(events.map(e => e.visitorId).filter(Boolean)).size,
      totalSessions: new Set(events.map(e => e.sessionId).filter(Boolean)).size,
      totalPageviews: events.filter(e => e.eventType === "pageview").length,
      bounceRate: 0,
      avgSessionDuration: 0,
      conversions: conversions.length,
      conversionRate: 0,
      revenue: revenue.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    };

    if (summary.totalSessions > 0) {
      const bounceSessions = events
        .filter(e => e.eventType === "pageview")
        .reduce((acc, e) => {
          const key = e.sessionId;
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      const bounced = Object.values(bounceSessions).filter(v => v === 1).length;
      summary.bounceRate = bounced / summary.totalSessions;
    }

    const timeSeriesMap = new Map<string, { visitors: Set<string>; sessions: Set<string>; pageviews: number; conversions: number; revenue: number }>();
    
    for (const event of events) {
      const dateKey = event.timestamp.toISOString().split("T")[0];
      if (!timeSeriesMap.has(dateKey)) {
        timeSeriesMap.set(dateKey, { visitors: new Set(), sessions: new Set(), pageviews: 0, conversions: 0, revenue: 0 });
      }
      const entry = timeSeriesMap.get(dateKey)!;
      if (event.visitorId) entry.visitors.add(event.visitorId);
      if (event.sessionId) entry.sessions.add(event.sessionId);
      if (event.eventType === "pageview") entry.pageviews++;
    }

    for (const conv of conversions) {
      const dateKey = conv.timestamp.toISOString().split("T")[0];
      if (timeSeriesMap.has(dateKey)) {
        timeSeriesMap.get(dateKey)!.conversions++;
      }
    }

    for (const rev of revenue) {
      const dateKey = rev.timestamp.toISOString().split("T")[0];
      if (timeSeriesMap.has(dateKey)) {
        timeSeriesMap.get(dateKey)!.revenue += Number(rev.amount || 0);
      }
    }

    const timeSeries = Array.from(timeSeriesMap.entries())
      .map(([date, data]) => ({
        date,
        visitors: data.visitors.size,
        sessions: data.sessions.size,
        pageviews: data.pageviews,
        conversions: data.conversions,
        revenue: data.revenue,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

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

    for (const rev of revenue) {
      const channel = rev.channel || "direct";
      if (channelMap.has(channel)) {
        channelMap.get(channel)!.revenue += Number(rev.amount || 0);
      }
    }

    const byChannel = Array.from(channelMap.entries()).map(([channel, data]) => ({
      channel,
      visitors: data.visitors.size,
      sessions: data.sessions.size,
      conversions: data.conversions,
      revenue: data.revenue,
    }));

    const campaignMap = new Map<string, { name: string; visitors: Set<string>; sessions: Set<string>; conversions: number; revenue: number }>();
    
    for (const event of events) {
      if (event.campaignId) {
        if (!campaignMap.has(event.campaignId)) {
          campaignMap.set(event.campaignId, { name: event.campaignName || event.campaignId, visitors: new Set(), sessions: new Set(), conversions: 0, revenue: 0 });
        }
        const entry = campaignMap.get(event.campaignId)!;
        if (event.visitorId) entry.visitors.add(event.visitorId);
        if (event.sessionId) entry.sessions.add(event.sessionId);
      }
    }

    for (const conv of conversions) {
      if (conv.campaignId && campaignMap.has(conv.campaignId)) {
        campaignMap.get(conv.campaignId)!.conversions++;
      }
    }

    for (const rev of revenue) {
      if (rev.campaignId && campaignMap.has(rev.campaignId)) {
        campaignMap.get(rev.campaignId)!.revenue += Number(rev.amount || 0);
      }
    }

    const byCampaign = Array.from(campaignMap.entries()).map(([campaignId, data]) => ({
      campaignId,
      campaignName: data.name,
      visitors: data.visitors.size,
      sessions: data.sessions.size,
      conversions: data.conversions,
      revenue: data.revenue,
    }));

    return { summary, timeSeries, byChannel, byCampaign };
  }
}

const generateReportInputSchema = {
  type: "object",
  properties: {
    reportType: { type: "string", enum: ["traffic", "conversions", "revenue", "attribution", "campaign", "custom"] },
    name: { type: "string" },
    description: { type: "string" },
    startDate: { type: "string", format: "date-time" },
    endDate: { type: "string", format: "date-time" },
    config: { type: "object" },
    format: { type: "string", enum: ["json", "csv", "pdf"], default: "json" },
    scheduledCron: { type: "string" },
  },
  required: ["reportType", "name", "startDate", "endDate"],
  additionalProperties: false,
};

export class GenerateReportTool extends BaseTool {
  readonly definition = {
    name: "analytics.generateReport",
    displayName: "Generate Analytics Report",
    description: "Generate a custom analytics report",
    category: "ANALYTICS" as const,
    inputSchema: generateReportInputSchema,
    outputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        type: { type: "string" },
        status: { type: "string" },
        fileUrl: { type: "string" },
        generatedAt: { type: "string" },
      },
    },
    timeoutSeconds: 60,
    maxRetries: 1,
    rateLimitPerMinute: 10,
    requiresApproval: false,
    requiredPermissions: ["analytics.read"],
    sensitiveAction: false,
    idempotent: false,
    handler: "analytics.generateReport",
    handlerConfig: {},
    tags: ["analytics", "report", "generate"],
    version: 1,
  };

  protected async run(input: any, context: ToolExecutionContext): Promise<any> {
    const { reportType, name, description, startDate, endDate, config, format = "json", scheduledCron } = input;
    
    const report = await db.savedReport.create({
      data: {
        workspaceId: context.workspaceId,
        name,
        description,
        type: reportType,
        config: { ...config, startDate, endDate, format },
        createdBy: context.userId,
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

    return { id: report.id, name: report.name, type: report.type, status: "PENDING", generatedAt: report.createdAt.toISOString() };
  }
}

const analyzeAttributionInputSchema = {
  type: "object",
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
      type: "object",
      properties: {
        attribution: {
          type: "array",
          items: {
            type: "object",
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

  protected async run(input: any, context: ToolExecutionContext): Promise<any> {
    const { conversionId, lookbackDays = 30, model = "linear" } = input;
    
    const where: any = { workspaceId: context.workspaceId };
    
    if (conversionId) {
      where.id = conversionId;
    }

    const conversions = await db.conversionEvent.findMany({
      where: {
        ...where,
        timestamp: { gte: new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000) },
      },
      include: {
        touchpoints: {
          orderBy: { timestamp: "asc" },
        },
      },
      take: 1000,
    });

    const attribution = [];
    let totalRevenue = 0;
    let totalConversions = 0;

    for (const conv of conversions) {
      totalConversions++;
      totalRevenue += Number(conv.value || 0);
      
      const touchpoints = conv.touchpoints;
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
        const rawWeights = touchpoints.map(tp => Math.exp(-(now - tp.timestamp.getTime()) / halfLife));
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
          channel: tp.channel,
          campaignId: tp.campaignId,
          campaignName: tp.campaignName,
          timestamp: tp.timestamp.toISOString(),
          weight: weights[i],
          revenue: Number(conv.value || 0) * weights[i],
        });
      });
    }

    return { attribution, model, totalRevenue, totalConversions };
  }
}

export function registerAnalyticsTools(registry: any) {
  registry.register(new GetWorkspaceAnalyticsTool());
  registry.register(new GenerateReportTool());
  registry.register(new AnalyzeAttributionTool());
}
