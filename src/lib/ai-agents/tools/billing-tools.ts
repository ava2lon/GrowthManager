import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";

const getSubscriptionInfoInputSchema = {
  type: "object" as const,
  properties: {
    subscriptionId: { type: "string" },
  },
  required: [],
  additionalProperties: false,
};

type SubscriptionInfoInput = {subscriptionId?: string};
type BillingUsageInput = {startDate?: string; endDate?: string; metric?: "all" | "agents" | "executions" | "tokens"};
type BillingPlanLimits = {agents: number; executions: number; tokens: number; storage: number};

export class GetSubscriptionInfoTool extends BaseTool {
  readonly definition = {
    name: "billing.getSubscriptionInfo",
    displayName: "Get Subscription Information",
    description: "Retrieve current subscription and plan information",
    category: "BILLING" as const,
    inputSchema: getSubscriptionInfoInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        subscription: {
          type: "object" as const,
          properties: {
            id: { type: "string" },
            status: { type: "string" },
            planId: { type: "string" },
            planName: { type: "string" },
            currentPeriodStart: { type: "string" },
            currentPeriodEnd: { type: "string" },
            cancelAtPeriodEnd: { type: "boolean" },
            trialEnd: { type: "string" },
          },
        },
        plan: {
          type: "object" as const,
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            price: { type: "number" },
            interval: { type: "string" },
            features: { type: "object" },
            limits: { type: "object" },
          },
        },
        usage: {
          type: "object" as const,
          properties: {
            agents: { type: "number" },
            executions: { type: "number" },
            tokens: { type: "number" },
            storage: { type: "number" },
          },
        },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["billing.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "billing.getSubscriptionInfo",
    handlerConfig: {},
    tags: ["billing", "subscription", "plan"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { subscriptionId } = input as SubscriptionInfoInput;
    
    const where: Prisma.WorkspaceSubscriptionWhereInput = { workspaceId: context.workspaceId };
    if (subscriptionId) where.id = subscriptionId;

    const subscription = await db.workspaceSubscription.findFirst({
      where,
      include: {
        billingPlan: true,
        usageRecords: {
          where: {
            periodStart: { gte: new Date(new Date().setDate(1)) },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!subscription) {
      throw new Error("No subscription found for this workspace");
    }

    const usage = {
      agents: await db.aIAgent.count({ where: { workspaceId: context.workspaceId, status: "ACTIVE" } }),
      executions: await db.aIAgentExecution.count({ 
        where: { 
          workspaceId: context.workspaceId,
          startedAt: { gte: new Date(new Date().setDate(1)) },
        } 
      }),
      tokens: subscription.usageRecords.reduce((sum: number, r: { quantity: number | null }) => sum + (r.quantity || 0), 0),
      storage: 0, // Would need to calculate from media assets
    };

    return {
      subscription: {
        id: subscription.id,
        status: subscription.status,
        planId: subscription.billingPlanId,
        planName: subscription.billingPlan?.name,
        currentPeriodStart: subscription.currentPeriodStart?.toISOString(),
        currentPeriodEnd: subscription.currentPeriodEnd?.toISOString(),
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        trialEnd: subscription.trialEnd?.toISOString(),
      },
      plan: subscription.billingPlan ? {
        id: subscription.billingPlan.id,
        name: subscription.billingPlan.name,
        price: Number(subscription.billingPlan.monthlyPriceCents || 0) / 100,
        interval: subscription.billingInterval,
        features: subscription.billingPlan.features,
        limits: {
          maxSocialAccounts: subscription.billingPlan.maxSocialAccounts || 0,
          maxPublishedPosts: subscription.billingPlan.maxPublishedPosts || 0,
          maxAIGenerations: subscription.billingPlan.maxAIGenerations || 0,
          maxTeamMembers: subscription.billingPlan.maxTeamMembers || 0,
          maxWebsites: subscription.billingPlan.maxWebsites || 0,
          maxTrackedEvents: subscription.billingPlan.maxTrackedEvents || 0,
          maxCRMContacts: subscription.billingPlan.maxCRMContacts || 0,
          maxCRMLeads: subscription.billingPlan.maxCRMLeads || 0,
          maxEmailSends: subscription.billingPlan.maxEmailSends || 0,
          maxAPIRequests: subscription.billingPlan.maxAPIRequests || 0,
          maxStorageGB: subscription.billingPlan.maxStorageGB || 0,
          maxN8NIntegrations: subscription.billingPlan.maxN8NIntegrations || 0,
          maxN8NExecutions: subscription.billingPlan.maxN8NExecutions || 0,
        },
      } : null,
      usage,
    };
  }
}

const getUsageInformationInputSchema = {
  type: "object" as const,
  properties: {
    startDate: { type: "string", format: "date-time" },
    endDate: { type: "string", format: "date-time" },
    metric: { type: "string", enum: ["agents", "executions", "tokens", "storage", "api_calls", "all"] },
  },
  required: [],
  additionalProperties: false,
};

export class GetUsageInformationTool extends BaseTool {
  readonly definition = {
    name: "billing.getUsageInfo",
    displayName: "Get Usage Information",
    description: "Retrieve usage metrics for the current billing period",
    category: "BILLING" as const,
    inputSchema: getUsageInformationInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        period: {
          type: "object" as const,
          properties: {
            start: { type: "string" },
            end: { type: "string" },
          },
        },
        usage: {
          type: "object" as const,
          properties: {
            agents: { type: "number" },
            executions: { type: "number" },
            tokens: { type: "number" },
            tokensByProvider: { type: "object" },
            storage: { type: "number" },
            apiCalls: { type: "number" },
          },
        },
        limits: {
          type: "object" as const,
          properties: {
            agents: { type: "number" },
            executions: { type: "number" },
            tokens: { type: "number" },
            storage: { type: "number" },
          },
        },
        overages: {
          type: "object" as const,
          properties: {
            agents: { type: "number" },
            executions: { type: "number" },
            tokens: { type: "number" },
            storage: { type: "number" },
          },
        },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["billing.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "billing.getUsageInfo",
    handlerConfig: {},
    tags: ["billing", "usage", "metrics"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { startDate, endDate, metric = "all" } = input as BillingUsageInput;
    
    const start = startDate ? new Date(startDate) : new Date(new Date().setDate(1));
    const end = endDate ? new Date(endDate) : new Date();

    const subscription = await db.workspaceSubscription.findFirst({
      where: { workspaceId: context.workspaceId },
      include: { billingPlan: true },
      orderBy: { createdAt: "desc" },
    });

    const planFeatures = subscription?.billingPlan.features;
    const featureLimits = planFeatures !== null && typeof planFeatures === "object" && !Array.isArray(planFeatures)
      ? planFeatures as Prisma.JsonObject
      : {};
    const limits: BillingPlanLimits = {
      agents: typeof featureLimits.maxAgents === "number" ? featureLimits.maxAgents : 10,
      executions: typeof featureLimits.maxExecutions === "number"
        ? featureLimits.maxExecutions
        : subscription?.billingPlan.maxAIGenerations ?? 10000,
      tokens: typeof featureLimits.maxTokens === "number" ? featureLimits.maxTokens : 1000000,
      storage: (subscription?.billingPlan.maxStorageGB ?? 10) * 1024 * 1024 * 1024,
    };

    const [agents, executions, tokens, tokenBreakdown] = await Promise.all([
      metric === "all" || metric === "agents" ? db.aIAgent.count({ where: { workspaceId: context.workspaceId, status: "ACTIVE" } }) : 0,
      metric === "all" || metric === "executions" ? db.aIAgentExecution.count({ where: { workspaceId: context.workspaceId, startedAt: { gte: start, lte: end } } }) : 0,
      metric === "all" || metric === "tokens" ? db.aIAgentUsage.aggregate({
        where: { workspaceId: context.workspaceId, periodStart: { gte: start, lte: end } },
        _sum: { totalTokens: true },
      }) : { _sum: { totalTokens: 0 } },
      metric === "all" || metric === "tokens" ? db.aIAgentUsage.findMany({
        where: { workspaceId: context.workspaceId, periodStart: { gte: start, lte: end } },
        select: { providerBreakdown: true, modelBreakdown: true },
      }) : [],
    ]);

    const tokensByProvider: Record<string, number> = {};
    for (const usage of tokenBreakdown) {
      const providerData = usage.providerBreakdown as Record<string, number> || {};
      for (const [provider, count] of Object.entries(providerData)) {
        tokensByProvider[provider] = (tokensByProvider[provider] || 0) + count;
      }
    }

    const totalTokens = tokens._sum.totalTokens || 0;
    const totalExecutions = executions;
    const totalAgents = agents;

    return {
      period: { start: start.toISOString(), end: end.toISOString() },
      usage: {
        agents: totalAgents,
        executions: totalExecutions,
        tokens: totalTokens,
        tokensByProvider,
        storage: 0,
        apiCalls: 0,
      },
      limits: {
        agents: limits.agents || 10,
        executions: limits.executions || 10000,
        tokens: limits.tokens || 1000000,
        storage: limits.storage || 10737418240,
      },
      overages: {
        agents: Math.max(0, totalAgents - (limits.agents || 10)),
        executions: Math.max(0, totalExecutions - (limits.executions || 10000)),
        tokens: Math.max(0, totalTokens - (limits.tokens || 1000000)),
        storage: 0,
      },
    };
  }
}

export function registerBillingTools(registry: ToolRegistry) {
  registry.register(new GetSubscriptionInfoTool());
  registry.register(new GetUsageInformationTool());
}
