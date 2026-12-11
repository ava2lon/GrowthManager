import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";

const prepareEmailDraftInputSchema = {
  type: "object" as const,
  properties: {
    subject: { type: "string" },
    preheader: { type: "string" },
    htmlContent: { type: "string" },
    textContent: { type: "string" },
    fromName: { type: "string" },
    fromEmail: { type: "string", format: "email" },
    replyTo: { type: "string", format: "email" },
    tags: { type: "array", items: { type: "string" } },
    metadata: { type: "object" },
  },
  required: ["subject", "htmlContent"],
  additionalProperties: false,
};

type PrepareEmailDraftInput = {subject: string; preheaderText?: string; htmlContent: string; textContent?: string; fromName?: string; fromEmail?: string; replyTo?: string; tags?: string[]; metadata?: Record<string, unknown>};
type SearchAudienceInput = {listId?: string; segmentId?: string; query?: string; filters?: Record<string, unknown>; limit?: number; offset?: number};
type CreateCampaignInput = {name: string; subject: string; preheaderText?: string; htmlContent: string; textContent?: string; fromName?: string; fromEmail?: string; replyTo?: string; listIds: string[]; segmentIds?: string[]; scheduledAt?: string; tags?: string[]; metadata?: Record<string, unknown>};
type DeliveryResultsInput = {campaignId: string; status?: string; limit?: number; offset?: number};

export class PrepareEmailDraftTool extends BaseTool {
  readonly definition = {
    name: "email.prepareDraft",
    displayName: "Prepare Email Draft",
    description: "Create an email draft for review and sending",
    category: "EMAIL" as const,
    inputSchema: prepareEmailDraftInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        subject: { type: "string" },
        status: { type: "string" },
        createdAt: { type: "string" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["email.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "email.prepareDraft",
    handlerConfig: {},
    tags: ["email", "draft", "create"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { subject, preheaderText: preheader, htmlContent, textContent, fromName, fromEmail, replyTo, tags, metadata } = input as PrepareEmailDraftInput;
    
    const campaign = await db.emailCampaign.create({
      data: {
        workspaceId: context.workspaceId,
        name: subject,
        subject,
        preheaderText: preheader,
        htmlContent,
        textContent: textContent || htmlContent.replace(/<[^>]*>/g, ""),
        fromName: fromName || "GrowthManager",
        fromEmail: fromEmail || "noreply@growthmanager.app",
        replyTo,
        status: "DRAFT",
        
        metadata: { ...metadata, agentId: context.agentId, createdBy: context.userId },
        createdById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "email.draft_created",
        entityType: "EmailCampaign",
        entityId: campaign.id,
        metadata: { tool: "email.prepareDraft", agentId: context.agentId },
      },
    });

    return { id: campaign.id, subject: campaign.subject, status: campaign.status, createdAt: campaign.createdAt.toISOString() };
  }
}

const searchAudienceInputSchema = {
  type: "object" as const,
  properties: {
    listId: { type: "string" },
    segmentId: { type: "string" },
    query: { type: "string" },
    filters: { type: "object" },
    limit: { type: "number", minimum: 1, maximum: 10000, default: 100 },
    offset: { type: "number", minimum: 0, default: 0 },
  },
  required: [],
  additionalProperties: false,
};

export class SearchEligibleAudienceTool extends BaseTool {
  readonly definition = {
    name: "email.searchAudience",
    displayName: "Search Eligible Email Audience",
    description: "Search for eligible email subscribers based on lists, segments, or custom filters",
    category: "EMAIL" as const,
    inputSchema: searchAudienceInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        subscribers: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              email: { type: "string" },
              firstName: { type: "string" },
              lastName: { type: "string" },
              status: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
              customFields: { type: "object" },
              subscribedAt: { type: "string" },
            },
          },
        },
        total: { type: "number" },
        hasMore: { type: "boolean" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["email.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "email.searchAudience",
    handlerConfig: {},
    tags: ["email", "audience", "search"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { listId, segmentId, query, filters, limit = 100, offset = 0 } = input as SearchAudienceInput;
    
    const where: Prisma.EmailSubscriptionWhereInput = { workspaceId: context.workspaceId, status: "SUBSCRIBED" };
    
    if (listId) {
      where.listMemberships = { some: { listId } };
    }
    
    if (segmentId) {
      where.segments = { some: { segmentId } };
    }
    
    if (query) {
      where.OR = [
        { email: { contains: query, mode: "insensitive" } },
        { firstName: { contains: query, mode: "insensitive" } },
        { lastName: { contains: query, mode: "insensitive" } },
      ];
    }

    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        where.customFields = { ...where.customFields, [key]: value };
      });
    }

    const [subscribers, total] = await Promise.all([
      db.emailSubscription.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          source: true,
          createdAt: true,
          contact: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      db.emailSubscription.count({ where }),
    ]);

    return { subscribers, total, hasMore: offset + subscribers.length < total };
  }
}

const createCampaignInputSchema = {
  type: "object" as const,
  properties: {
    name: { type: "string" },
    subject: { type: "string" },
    preheader: { type: "string" },
    htmlContent: { type: "string" },
    textContent: { type: "string" },
    fromName: { type: "string" },
    fromEmail: { type: "string", format: "email" },
    replyTo: { type: "string", format: "email" },
    listIds: { type: "array", items: { type: "string" } },
    segmentIds: { type: "array", items: { type: "string" } },
    scheduledAt: { type: "string", format: "date-time" },
    tags: { type: "array", items: { type: "string" } },
    metadata: { type: "object" },
  },
  required: ["name", "subject", "htmlContent", "listIds"],
  additionalProperties: false,
};

export class CreateEmailCampaignTool extends BaseTool {
  readonly definition = {
    name: "email.createCampaign",
    displayName: "Create Email Campaign",
    description: "Create an email campaign for sending to subscribers",
    category: "EMAIL" as const,
    inputSchema: createCampaignInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        subject: { type: "string" },
        status: { type: "string" },
        scheduledAt: { type: "string" },
        createdAt: { type: "string" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 1,
    rateLimitPerMinute: 20,
    requiresApproval: true,
    requiredPermissions: ["email.write"],
    sensitiveAction: true,
    idempotent: false,
    handler: "email.createCampaign",
    handlerConfig: {},
    tags: ["email", "campaign", "create"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { name, subject, preheaderText: preheader, htmlContent, textContent, fromName, fromEmail, replyTo, listIds, segmentIds, scheduledAt, tags, metadata } = input as CreateCampaignInput;
    
    if (!listIds || listIds.length === 0) {
      throw new Error("At least one listId is required");
    }

    const campaign = await db.emailCampaign.create({
      data: {
        workspaceId: context.workspaceId,
        name,
        subject,
        preheaderText: preheader,
        htmlContent,
        textContent: textContent || htmlContent.replace(/<[^>]*>/g, ""),
        fromName: fromName || "GrowthManager",
        fromEmail: fromEmail || "noreply@growthmanager.app",
        replyTo,
        status: scheduledAt ? "SCHEDULED" : "DRAFT",
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        
        metadata: { ...metadata, agentId: context.agentId, createdById: context.userId, listIds, segmentIds },
        createdById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "email.campaign_created",
        entityType: "EmailCampaign",
        entityId: campaign.id,
        metadata: { tool: "email.createCampaign", agentId: context.agentId, scheduled: !!scheduledAt },
      },
    });

    return { id: campaign.id, name: campaign.name, subject: campaign.subject, status: campaign.status, scheduledAt: campaign.scheduledAt?.toISOString(), createdAt: campaign.createdAt.toISOString() };
  }
}

const getDeliveryResultsInputSchema = {
  type: "object" as const,
  properties: {
    campaignId: { type: "string" },
    status: { type: "string", enum: ["QUEUED", "SENDING", "SENT", "DELIVERED", "BOUNCED", "COMPLAINED", "DEFERRED", "FAILED", "SUPPRESSED"] },
    limit: { type: "number", minimum: 1, maximum: 1000, default: 100 },
    offset: { type: "number", minimum: 0, default: 0 },
  },
  required: ["campaignId"],
  additionalProperties: false,
};

export class GetDeliveryResultsTool extends BaseTool {
  readonly definition = {
    name: "email.getDeliveryResults",
    displayName: "Get Email Delivery Results",
    description: "Retrieve delivery results and analytics for an email campaign",
    category: "EMAIL" as const,
    inputSchema: getDeliveryResultsInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        campaign: {
          type: "object" as const,
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            subject: { type: "string" },
            status: { type: "string" },
            sentAt: { type: "string" },
            stats: {
              type: "object" as const,
              properties: {
                sent: { type: "number" },
                delivered: { type: "number" },
                opened: { type: "number" },
                clicked: { type: "number" },
                bounced: { type: "number" },
                complained: { type: "number" },
                unsubscribed: { type: "number" },
              },
            },
          },
        },
        deliveries: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              email: { type: "string" },
              status: { type: "string" },
              sentAt: { type: "string" },
              deliveredAt: { type: "string" },
              openedAt: { type: "string" },
              clickedAt: { type: "string" },
              bounceType: { type: "string" },
              errorMessage: { type: "string" },
            },
          },
        },
        total: { type: "number" },
        hasMore: { type: "boolean" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["email.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "email.getDeliveryResults",
    handlerConfig: {},
    tags: ["email", "delivery", "analytics"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { campaignId, status, limit = 100, offset = 0 } = input as DeliveryResultsInput;
    
    const campaign = await db.emailCampaign.findFirst({
      where: { id: campaignId, workspaceId: context.workspaceId },
      include: {
        _count: {
          select: { deliveries: true },
        },
      },
    });
    
    if (!campaign) {
      throw new Error(`Campaign not found: ${campaignId}`);
    }

    const where: Prisma.EmailDeliveryWhereInput = { campaignId };
    if (status) where.status = status;

    const [deliveries, total] = await Promise.all([
      db.emailDelivery.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { sentAt: "desc" },
        select: {
          id: true,
          contactId: true,
          status: true,
          sentAt: true,
          deliveredAt: true,
          openedAt: true,
          clickedAt: true,
          bounceType: true,
          errorMessage: true,
        },
      }),
      db.emailDelivery.count({ where }),
    ]);

    const stats = {
      sent: await db.emailDelivery.count({ where: { campaignId, status: { in: ["SENT", "DELIVERED"] } } }),
      delivered: await db.emailDelivery.count({ where: { campaignId, status: "DELIVERED" } }),
      opened: await db.emailDelivery.count({ where: { campaignId, openedAt: { not: null } } }),
      clicked: await db.emailDelivery.count({ where: { campaignId, clickedAt: { not: null } } }),
      bounced: await db.emailDelivery.count({ where: { campaignId, status: "BOUNCED" } }),
      complained: await db.emailDelivery.count({ where: { campaignId, status: "COMPLAINED" } }),
      unsubscribed: await db.emailDelivery.count({ where: { campaignId, status: "SUPPRESSED" } }),
    };

    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        subject: campaign.subject,
        status: campaign.status,
        sentAt: campaign.sentAt?.toISOString(),
        stats,
      },
      deliveries,
      total,
      hasMore: offset + deliveries.length < total,
    };
  }
}

export function registerEmailTools(registry: ToolRegistry) {
  registry.register(new PrepareEmailDraftTool());
  registry.register(new SearchEligibleAudienceTool());
  registry.register(new CreateEmailCampaignTool());
  registry.register(new GetDeliveryResultsTool());
}
