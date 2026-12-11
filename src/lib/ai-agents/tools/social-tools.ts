import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma, SocialProvider } from "@prisma/client";

type DraftSocialPostInput = {provider: SocialProvider; accountId: string; text: string; mediaIds?: string[]; scheduledAt?: string; tags?: string[]; metadata?: Prisma.InputJsonObject};
type PublishingAnalyticsInput = {provider?: SocialProvider; accountId?: string; postId?: string; startDate?: string; endDate?: string; metrics?: string[]};
type SchedulePublishingInput = {postId: string; scheduledAt: string; timezone?: string};
type PublishSocialPostInput = {postId: string; requireApproval?: boolean};

const draftSocialPostInputSchema = {
  type: "object" as const,
  properties: {
    provider: { type: "string", enum: ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "TIKTOK", "YOUTUBE", "PINTEREST", "THREADS"] },
    accountId: { type: "string" },
    text: { type: "string" },
    mediaIds: { type: "array", items: { type: "string" } },
    scheduledAt: { type: "string", format: "date-time" },
    tags: { type: "array", items: { type: "string" } },
    metadata: { type: "object" },
  },
  required: ["provider", "accountId", "text"],
  additionalProperties: false,
};

export class DraftSocialPostTool extends BaseTool {
  readonly definition = {
    name: "social.draftPost",
    displayName: "Draft Social Post",
    description: "Create a draft social media post for review and publishing",
    category: "SOCIAL" as const,
    inputSchema: draftSocialPostInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        provider: { type: "string" },
        accountId: { type: "string" },
        text: { type: "string" },
        status: { type: "string" },
        scheduledAt: { type: "string" },
        createdAt: { type: "string" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["social.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "social.draftPost",
    handlerConfig: {},
    tags: ["social", "draft", "post"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { provider, accountId, text, mediaIds, scheduledAt, tags, metadata } = input as DraftSocialPostInput;
    
    const account = await db.socialAccount.findFirst({
      where: { id: accountId, workspaceId: context.workspaceId, status: "CONNECTED" },
    });
    
    if (!account) {
      throw new Error(`Social account not found or not connected: ${accountId}`);
    }

    const post = await db.socialPost.create({
      data: {
        workspaceId: context.workspaceId,
        brandId: account.brandId,
        accountId,
        provider,
        text,
        mediaIds: mediaIds || [],
        status: scheduledAt ? "SCHEDULED" : "DRAFT",
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        tags: tags || [],
        metadata: { ...metadata, agentId: context.agentId, createdBy: context.userId },
        createdById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "social.draft_created",
        entityType: "SocialPost",
        entityId: post.id,
        metadata: { tool: "social.draftPost", agentId: context.agentId, provider },
      },
    });

    return { id: post.id, provider: post.provider, accountId: post.accountId, text: post.text, status: post.status, scheduledAt: post.scheduledAt?.toISOString(), createdAt: post.createdAt.toISOString() };
  }
}

const getPublishingAnalyticsInputSchema = {
  type: "object" as const,
  properties: {
    provider: { type: "string", enum: ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "TIKTOK", "YOUTUBE", "PINTEREST", "THREADS"] },
    accountId: { type: "string" },
    postId: { type: "string" },
    startDate: { type: "string", format: "date-time" },
    endDate: { type: "string", format: "date-time" },
    metrics: { type: "array", items: { type: "string", enum: ["impressions", "reach", "engagement", "clicks", "likes", "comments", "shares", "saves", "videoViews", "profileVisits"] } },
  },
  required: [],
  additionalProperties: false,
};

export class GetPublishingAnalyticsTool extends BaseTool {
  readonly definition = {
    name: "social.getAnalytics",
    displayName: "Get Social Publishing Analytics",
    description: "Retrieve publishing analytics for social media accounts and posts",
    category: "SOCIAL" as const,
    inputSchema: getPublishingAnalyticsInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        summary: {
          type: "object" as const,
          properties: {
            totalPosts: { type: "number" },
            totalImpressions: { type: "number" },
            totalEngagement: { type: "number" },
            engagementRate: { type: "number" },
          },
        },
        posts: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              text: { type: "string" },
              publishedAt: { type: "string" },
              impressions: { type: "number" },
              reach: { type: "number" },
              engagement: { type: "number" },
              likes: { type: "number" },
              comments: { type: "number" },
              shares: { type: "number" },
              saves: { type: "number" },
              videoViews: { type: "number" },
              profileVisits: { type: "number" },
            },
          },
        },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 20,
    requiresApproval: false,
    requiredPermissions: ["social.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "social.getAnalytics",
    handlerConfig: {},
    tags: ["social", "analytics", "insights"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { provider, accountId, postId, startDate, endDate, metrics } = input as PublishingAnalyticsInput;
    
    const where: Prisma.SocialPostWhereInput = { workspaceId: context.workspaceId, status: "PUBLISHED" };
    
    if (provider) where.provider = provider;
    if (accountId) where.accountId = accountId;
    if (postId) where.id = postId;
    if (startDate || endDate) {
      where.publishedAt = {};
      if (startDate) where.publishedAt.gte = new Date(startDate);
      if (endDate) where.publishedAt.lte = new Date(endDate);
    }

    const posts = await db.socialPost.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      take: 100,
      select: {
        id: true,
        text: true,
        provider: true,
        publishedAt: true,
        impressions: true,
        reach: true,
        likes: true,
        comments: true,
        shares: true,
        saves: true,
        videoViews: true,
        profileVisits: true,
      },
    });

    const summary = {
      totalPosts: posts.length,
      totalImpressions: 0,
      totalEngagement: 0,
      engagementRate: 0,
    };

    return { summary, posts };
  }
}

const schedulePublishingInputSchema = {
  type: "object" as const,
  properties: {
    postId: { type: "string" },
    scheduledAt: { type: "string", format: "date-time" },
    timezone: { type: "string", default: "UTC" },
  },
  required: ["postId", "scheduledAt"],
  additionalProperties: false,
};

export class SchedulePublishingTool extends BaseTool {
  readonly definition = {
    name: "social.schedulePost",
    displayName: "Schedule Social Post",
    description: "Schedule a draft social media post for publishing at a specific time",
    category: "SOCIAL" as const,
    inputSchema: schedulePublishingInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        status: { type: "string" },
        scheduledAt: { type: "string" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["social.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "social.schedulePost",
    handlerConfig: {},
    tags: ["social", "schedule", "publish"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { postId, scheduledAt, timezone = "UTC" } = input as SchedulePublishingInput;
    
    const post = await db.socialPost.findFirst({
      where: { id: postId, workspaceId: context.workspaceId },
    });
    
    if (!post) {
      throw new Error(`Post not found: ${postId}`);
    }

    if (post.status !== "DRAFT" && post.status !== "SCHEDULED") {
      throw new Error(`Cannot schedule post with status: ${post.status}`);
    }

    const updated = await db.socialPost.update({
      where: { id: postId },
      data: {
        status: "SCHEDULED",
        scheduledAt: new Date(scheduledAt),
        updatedById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "social.post_scheduled",
        entityType: "SocialPost",
        entityId: postId,
        metadata: { tool: "social.schedulePost", agentId: context.agentId, scheduledAt },
      },
    });

    return { id: updated.id, status: updated.status, scheduledAt: updated.scheduledAt?.toISOString() };
  }
}

const publishPostInputSchema = {
  type: "object" as const,
  properties: {
    postId: { type: "string" },
    requireApproval: { type: "boolean", default: true },
  },
  required: ["postId"],
  additionalProperties: false,
};

export class PublishSocialPostTool extends BaseTool {
  readonly definition = {
    name: "social.publishPost",
    displayName: "Publish Social Post",
    description: "Publish a social media post immediately (requires approval by default)",
    category: "SOCIAL" as const,
    inputSchema: publishPostInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        status: { type: "string" },
        publishedAt: { type: "string" },
        externalId: { type: "string" },
        approvalRequired: { type: "boolean" },
      },
    },
    timeoutSeconds: 60,
    maxRetries: 1,
    rateLimitPerMinute: 10,
    requiresApproval: true,
    requiredPermissions: ["social.write"],
    sensitiveAction: true,
    idempotent: false,
    handler: "social.publishPost",
    handlerConfig: {},
    tags: ["social", "publish", "post"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { postId, requireApproval = true } = input as PublishSocialPostInput;
    
    const post = await db.socialPost.findFirst({
      where: { id: postId, workspaceId: context.workspaceId },
    });
    if (!post) {
      throw new Error(`Post not found: ${postId}`);
    }

    if (post.status === "PUBLISHED") {
      throw new Error("Post is already published");
    }

    if (post.status === "PUBLISHING") {
      throw new Error("Post is currently being published");
    }

    if (requireApproval) {
      return {
        id: post.id,
        status: "WAITING_APPROVAL",
        publishedAt: null,
        externalId: null,
        approvalRequired: true,
      };
    }

    await db.socialPost.update({
      where: { id: postId },
      data: { status: "PUBLISHING", updatedById: context.userId },
    });

    // In a real implementation, this would call the appropriate provider's publishing API
    // For now, we'll simulate the publishing process
    const externalId = `ext_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    await db.socialPost.update({
      where: { id: postId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        externalId,
        updatedById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "social.post_published",
        entityType: "SocialPost",
        entityId: postId,
        metadata: { tool: "social.publishPost", agentId: context.agentId, provider: post.provider, externalId },
      },
    });

    return { id: post.id, status: "PUBLISHED", publishedAt: new Date().toISOString(), externalId, approvalRequired: false };
  }
}

export function registerSocialTools(registry: ToolRegistry) {
  registry.register(new DraftSocialPostTool());
  registry.register(new GetPublishingAnalyticsTool());
  registry.register(new SchedulePublishingTool());
  registry.register(new PublishSocialPostTool());
}
