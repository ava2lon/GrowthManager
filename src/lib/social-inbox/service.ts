import "server-only";
import { db } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { SocialProvider } from "@prisma/client";
import type {
  NormalizedInboxItem,
  NormalizedConversation,
  InboxFilterOptions,
  ConversationFilterOptions,
  ReplyInput,
  ModerationActionInput,
  AssignmentInput,
  StatusChangeInput,
  NoteInput,
  NormalizedInboxEvent,
} from "./types";

/**
 * Ingest normalized inbox events from webhook handlers.
 * Handles deduplication, conversation threading, and status management.
 */
export async function ingestInboxEvents(
  workspaceId: string,
  events: NormalizedInboxEvent[]
): Promise<{ created: number; updated: number; deduplicated: number }> {
  let created = 0;
  let updated = 0;
  let deduplicated = 0;

  for (const event of events) {
    // Verify social account belongs to workspace
    const socialAccount = await db.socialAccount.findFirst({
      where: { id: event.socialAccountId, workspaceId, status: "CONNECTED" },
      select: { id: true, brandId: true, provider: true },
    });

    if (!socialAccount) continue;

    // Process conversation first (upsert)
    let conversationId: string | null = null;
    if (event.conversations?.length) {
      for (const conv of event.conversations) {
        conversationId = await upsertConversation(workspaceId, socialAccount, conv);
      }
    }

    // Process each inbox item
    for (const item of event.items) {
      const result = await upsertInboxItem(
        workspaceId,
        socialAccount,
        item,
        conversationId,
        event.providerEventId
      );
      if (result === "created") created++;
      else if (result === "updated") updated++;
      else deduplicated++;
    }
  }

  return { created, updated, deduplicated };
}

async function upsertConversation(
  workspaceId: string,
  socialAccount: { id: string; brandId: string | null; provider: SocialProvider },
  conversation: NormalizedConversation
): Promise<string> {
  const existing = await db.socialConversation.findFirst({
    where: {
      workspaceId,
      socialAccountId: socialAccount.id,
      providerConversationId: conversation.providerConversationId,
    },
    select: { id: true },
  });

  if (existing) {
    await db.socialConversation.update({
      where: { id: existing.id },
      data: {
        subject: conversation.subject ?? null,
        participantCount: conversation.participantCount,
        lastMessageAt: conversation.lastMessageAt ?? null,
        lastMessagePreview: conversation.lastMessagePreview ?? null,
        metadata: conversation.metadata as Prisma.InputJsonObject,
        updatedAt: new Date(),
      },
    });
    return existing.id;
  }

  const created = await db.socialConversation.create({
    data: {
      id: randomUUID(),
      workspaceId,
      brandId: socialAccount.brandId,
      socialAccountId: socialAccount.id,
      provider: socialAccount.provider,
      providerConversationId: conversation.providerConversationId,
      subject: conversation.subject ?? null,
      participantCount: conversation.participantCount,
      lastMessageAt: conversation.lastMessageAt ?? null,
      lastMessagePreview: conversation.lastMessagePreview ?? null,
      unreadCount: 1,
      metadata: conversation.metadata as Prisma.InputJsonObject,
    },
    select: { id: true },
  });

  return created.id;
}

async function upsertInboxItem(
  workspaceId: string,
  socialAccount: { id: string; brandId: string | null; provider: SocialProvider },
  item: NormalizedInboxItem,
  conversationId: string | null,
  providerEventId: string
): Promise<"created" | "updated" | "deduplicated"> {
  // Check for existing item (deduplication by providerItemId)
  const existing = await db.socialInboxItem.findFirst({
    where: {
      workspaceId,
      socialAccountId: socialAccount.id,
      providerItemId: item.providerItemId,
    },
    select: { id: true, status: true, providerUpdatedAt: true },
  });

  if (existing) {
    // Update if provider has newer data
    if (item.providerUpdatedAt && existing.providerUpdatedAt && 
        item.providerUpdatedAt > existing.providerUpdatedAt) {
      await db.socialInboxItem.update({
        where: { id: existing.id },
        data: {
          content: item.content,
          contentPreview: item.content.slice(0, 200),
          mediaUrls: item.mediaUrls,
          metadata: item.metadata as Prisma.InputJsonObject,
          providerUpdatedAt: item.providerUpdatedAt,
          direction: item.direction,
          updatedAt: new Date(),
        },
      });
      return "updated";
    }
    return "deduplicated";
  }

  // Determine initial status (UNREAD for inbound, READ for outbound)
  const initialStatus = item.direction === "INBOUND" ? "UNREAD" : "READ";

  await db.socialInboxItem.create({
    data: {
      id: randomUUID(),
      workspaceId,
      brandId: socialAccount.brandId,
      socialAccountId: socialAccount.id,
      provider: socialAccount.provider,
      type: item.type,
      status: initialStatus,
      direction: item.direction,
      providerItemId: item.providerItemId,
      providerConversationId: conversationId,
      providerParentItemId: item.providerParentItemId ?? null,
      providerPostId: item.providerPostId ?? null,
      providerAuthorId: item.providerAuthorId ?? null,
      providerAuthorName: item.providerAuthorName ?? null,
      providerAuthorHandle: item.providerAuthorHandle ?? null,
      providerAuthorImage: item.providerAuthorImage ?? null,
      content: item.content,
      contentPreview: item.content.slice(0, 200),
      mediaUrls: item.mediaUrls,
      metadata: item.metadata as Prisma.InputJsonObject,
      providerCreatedAt: item.providerCreatedAt,
      providerUpdatedAt: item.providerUpdatedAt ?? null,
      ingestedAt: new Date(),
    },
  });

  // Update conversation unread count and last message
  if (conversationId) {
    await db.socialConversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: item.providerCreatedAt,
        lastMessagePreview: item.content.slice(0, 200),
        unreadCount: { increment: item.direction === "INBOUND" ? 1 : 0 },
        updatedAt: new Date(),
      },
    });
  }

  return "created";
}

/**
 * Get paginated inbox items with filters
 */
export async function getInboxItems(options: InboxFilterOptions) {
  const {
    workspaceId,
    brandId,
    socialAccountId,
    provider,
    type,
    status,
    assignedToUserId,
    assignedToTeamId,
    assignmentType,
    dateFrom,
    dateTo,
    search,
    page = 1,
    limit = 20,
    sortBy = "providerCreatedAt",
    sortOrder = "desc",
  } = options;

  const where: Prisma.SocialInboxItemWhereInput = {
    workspaceId,
    ...(brandId ? { brandId } : {}),
    ...(socialAccountId ? { socialAccountId } : {}),
    ...(provider ? { provider } : {}),
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(assignedToUserId ? { assignedToUserId } : {}),
    ...(assignedToTeamId ? { assignedToTeamId } : {}),
    ...(assignmentType ? { assignmentType } : {}),
    ...(dateFrom || dateTo
      ? {
          providerCreatedAt: {
            ...(dateFrom ? { gte: dateFrom } : {}),
            ...(dateTo ? { lte: dateTo } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { content: { contains: search, mode: "insensitive" } },
            { providerAuthorName: { contains: search, mode: "insensitive" } },
            { providerAuthorHandle: { contains: search, mode: "insensitive" } },
            { providerItemId: { contains: search } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    db.socialInboxItem.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        socialAccount: { select: { id: true, accountName: true, provider: true } },
        assignedToUser: { select: { id: true, name: true, email: true, image: true } },
        conversation: { select: { id: true, subject: true, status: true } },
        _count: { select: { replies: true, notes: true, moderationActions: true } },
      },
    }),
    db.socialInboxItem.count({ where }),
  ]);

  return {
    data: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get paginated conversations with filters
 */
export async function getConversations(options: ConversationFilterOptions) {
  const {
    workspaceId,
    brandId,
    socialAccountId,
    provider,
    status,
    assignedToUserId,
    assignedToTeamId,
    assignmentType,
    hasUnread,
    dateFrom,
    dateTo,
    search,
    page = 1,
    limit = 20,
    sortBy = "lastMessageAt",
    sortOrder = "desc",
  } = options;

  const where: Prisma.SocialConversationWhereInput = {
    workspaceId,
    ...(brandId ? { brandId } : {}),
    ...(socialAccountId ? { socialAccountId } : {}),
    ...(provider ? { provider } : {}),
    ...(status ? { status } : {}),
    ...(assignedToUserId ? { assignedToUserId } : {}),
    ...(assignedToTeamId ? { assignedToTeamId } : {}),
    ...(assignmentType ? { assignmentType } : {}),
    ...(hasUnread ? { unreadCount: { gt: 0 } } : {}),
    ...(dateFrom || dateTo
      ? {
          lastMessageAt: {
            ...(dateFrom ? { gte: dateFrom } : {}),
            ...(dateTo ? { lte: dateTo } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { subject: { contains: search, mode: "insensitive" } },
            { lastMessagePreview: { contains: search, mode: "insensitive" } },
            { providerConversationId: { contains: search } },
          ],
        }
      : {}),
  };

  const [conversations, total] = await Promise.all([
    db.socialConversation.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        socialAccount: { select: { id: true, accountName: true, provider: true } },
        assignedToUser: { select: { id: true, name: true, email: true, image: true } },
        _count: { select: { items: true, notes: true } },
      },
    }),
    db.socialConversation.count({ where }),
  ]);

  return {
    data: conversations,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get a single inbox item with full details
 */
export async function getInboxItem(workspaceId: string, itemId: string) {
  return db.socialInboxItem.findFirst({
    where: { id: itemId, workspaceId },
    include: {
      socialAccount: { select: { id: true, accountName: true, provider: true, metadata: true } },
      assignedToUser: { select: { id: true, name: true, email: true, image: true } },
      assignedByUser: { select: { id: true, name: true, email: true, image: true } },
      resolvedByUser: { select: { id: true, name: true, email: true, image: true } },
      archivedByUser: { select: { id: true, name: true, email: true, image: true } },
      conversation: {
        include: {
          socialAccount: { select: { id: true, accountName: true, provider: true } },
          assignedToUser: { select: { id: true, name: true, email: true, image: true } },
        },
      },
      replies: {
        orderBy: { createdAt: "asc" },
        include: { createdByUser: { select: { id: true, name: true, email: true, image: true } } },
      },
      moderationActions: {
        orderBy: { performedAt: "desc" },
        include: { actorUser: { select: { id: true, name: true, email: true, image: true } } },
      },
      notes: {
        orderBy: { createdAt: "desc" },
        include: { createdByUser: { select: { id: true, name: true, email: true, image: true } } },
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { actorUser: { select: { id: true, name: true, email: true, image: true } } },
      },
    },
  });
}

/**
 * Get a single conversation with full details
 */
export async function getConversation(workspaceId: string, conversationId: string) {
  return db.socialConversation.findFirst({
    where: { id: conversationId, workspaceId },
    include: {
      socialAccount: { select: { id: true, accountName: true, provider: true, metadata: true } },
      assignedToUser: { select: { id: true, name: true, email: true, image: true } },
      assignedByUser: { select: { id: true, name: true, email: true, image: true } },
      items: {
        orderBy: { providerCreatedAt: "asc" },
        include: {
          assignedToUser: { select: { id: true, name: true, email: true, image: true } },
          _count: { select: { replies: true, notes: true, moderationActions: true } },
        },
      },
      notes: {
        orderBy: { createdAt: "desc" },
        include: { createdByUser: { select: { id: true, name: true, email: true, image: true } } },
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { actorUser: { select: { id: true, name: true, email: true, image: true } } },
      },
    },
  });
}

/**
 * Update inbox item status
 */
export async function updateInboxItemStatus(
  workspaceId: string,
  itemId: string,
  status: "UNREAD" | "READ" | "OPEN" | "RESOLVED" | "ARCHIVED",
  actorUserId: string
) {
  const item = await db.socialInboxItem.findFirst({
    where: { id: itemId, workspaceId },
    select: { status: true, providerConversationId: true },
  });

  if (!item) throw new Error("Inbox item not found");

  const now = new Date();
  const updateData: Prisma.SocialInboxItemUpdateInput = {
    status,
    updatedAt: now,
  };

  if (status === "READ" && item.status === "UNREAD") {
    updateData.readAt = now;
  }
  if (status === "OPEN" && item.status === "UNREAD") {
    updateData.openedAt = now;
    updateData.readAt = now;
  }
  if (status === "RESOLVED") {
    updateData.resolvedAt = now;
    updateData.resolvedByUser = { connect: { id: actorUserId } };
  }
  if (status === "ARCHIVED") {
    updateData.archivedAt = now;
    updateData.archivedByUser = { connect: { id: actorUserId } };
  }

  await db.$transaction(async (tx) => {
    await tx.socialInboxItem.update({
      where: { id: itemId },
      data: updateData,
    });

    // Create audit log
    await tx.socialInboxAuditLog.create({
      data: {
        id: randomUUID(),
        workspaceId,
        inboxItemId: itemId,
        action: "STATUS_CHANGED",
        previousValue: { status: item.status },
        newValue: { status },
        actorUserId,
      },
    });

    // Update conversation unread count
    if (item.providerConversationId && status === "READ" && item.status === "UNREAD") {
      await tx.socialConversation.update({
        where: { id: item.providerConversationId },
        data: { unreadCount: { decrement: 1 } },
      });
    }
  });
}

/**
 * Assign inbox item or conversation
 */
export async function assignInboxItem(
  workspaceId: string,
  input: AssignmentInput,
  actorUserId: string
) {
  if (input.inboxItemId) {
    const item = await db.socialInboxItem.findFirst({
      where: { id: input.inboxItemId, workspaceId },
      select: { assignedToUserId: true, assignedToTeamId: true, assignmentType: true },
    });

    if (!item) throw new Error("Inbox item not found");

    await db.$transaction(async (tx) => {
      await tx.socialInboxItem.update({
        where: { id: input.inboxItemId },
        data: {
          assignedToUserId: input.assignedToUserId ?? null,
          assignedToTeamId: input.assignedToTeamId ?? null,
          assignmentType: input.assignmentType,
          assignedAt: input.assignedToUserId || input.assignedToTeamId ? new Date() : null,
          assignedByUserId: input.assignedToUserId || input.assignedToTeamId ? actorUserId : null,
          updatedAt: new Date(),
        },
      });

      await tx.socialInboxAuditLog.create({
        data: {
          id: randomUUID(),
          workspaceId,
          inboxItemId: input.inboxItemId,
          action: "ASSIGNED",
          previousValue: {
            assignedToUserId: item.assignedToUserId,
            assignedToTeamId: item.assignedToTeamId,
            assignmentType: item.assignmentType,
          },
          newValue: {
            assignedToUserId: input.assignedToUserId,
            assignedToTeamId: input.assignedToTeamId,
            assignmentType: input.assignmentType,
          },
          actorUserId,
        },
      });
    });
  } else if (input.conversationId) {
    const conv = await db.socialConversation.findFirst({
      where: { id: input.conversationId, workspaceId },
      select: { assignedToUserId: true, assignedToTeamId: true, assignmentType: true },
    });

    if (!conv) throw new Error("Conversation not found");

    await db.$transaction(async (tx) => {
      await tx.socialConversation.update({
        where: { id: input.conversationId },
        data: {
          assignedToUserId: input.assignedToUserId ?? null,
          assignedToTeamId: input.assignedToTeamId ?? null,
          assignmentType: input.assignmentType,
          assignedAt: input.assignedToUserId || input.assignedToTeamId ? new Date() : null,
          assignedByUserId: input.assignedToUserId || input.assignedToTeamId ? actorUserId : null,
          updatedAt: new Date(),
        },
      });

      await tx.socialInboxAuditLog.create({
        data: {
          id: randomUUID(),
          workspaceId,
          conversationId: input.conversationId,
          action: "ASSIGNED",
          previousValue: {
            assignedToUserId: conv.assignedToUserId,
            assignedToTeamId: conv.assignedToTeamId,
            assignmentType: conv.assignmentType,
          },
          newValue: {
            assignedToUserId: input.assignedToUserId,
            assignedToTeamId: input.assignedToTeamId,
            assignmentType: input.assignmentType,
          },
          actorUserId,
        },
      });
    });
  }
}

/**
 * Add a note to an inbox item or conversation
 */
export async function addInboxNote(
  workspaceId: string,
  input: NoteInput,
  actorUserId: string
) {
  const note = await db.socialInboxNote.create({
    data: {
      id: randomUUID(),
      workspaceId,
      inboxItemId: input.inboxItemId ?? null,
      conversationId: input.conversationId ?? null,
      content: input.content,
      createdByUserId: actorUserId,
      isInternal: input.isInternal ?? true,
    },
    include: {
      createdByUser: { select: { id: true, name: true, email: true, image: true } },
    },
  });

  await db.socialInboxAuditLog.create({
    data: {
      id: randomUUID(),
      workspaceId,
      inboxItemId: input.inboxItemId ?? null,
      conversationId: input.conversationId ?? null,
      action: "NOTE_ADDED",
      newValue: { noteId: note.id, isInternal: note.isInternal },
      actorUserId,
    },
  });

  return note;
}

/**
 * Create a reply to an inbox item
 */
export async function createInboxReply(
  workspaceId: string,
  input: ReplyInput,
  actorUserId: string
) {
  const item = await db.socialInboxItem.findFirst({
    where: { id: input.inboxItemId, workspaceId },
    include: {
      socialAccount: { select: { id: true, provider: true, credentialsEncrypted: true, metadata: true } },
    },
  });

  if (!item) throw new Error("Inbox item not found");

  const reply = await db.socialInboxReply.create({
    data: {
      id: randomUUID(),
      workspaceId,
      inboxItemId: input.inboxItemId,
      content: input.content,
      mediaAssetIds: input.mediaAssetIds ?? [],
      status: "DRAFT",
      createdByUserId: actorUserId,
    },
    include: {
      createdByUser: { select: { id: true, name: true, email: true, image: true } },
    },
  });

  await db.socialInboxAuditLog.create({
    data: {
      id: randomUUID(),
      workspaceId,
      inboxItemId: input.inboxItemId,
      action: "REPLY_SENT",
      newValue: { replyId: reply.id, status: "DRAFT" },
      actorUserId,
    },
  });

  return reply;
}

/**
 * Log a moderation action
 */
export async function logModerationAction(
  workspaceId: string,
  input: ModerationActionInput,
  actorUserId: string
) {
  const item = await db.socialInboxItem.findFirst({
    where: { id: input.inboxItemId, workspaceId },
    select: { id: true },
  });

  if (!item) throw new Error("Inbox item not found");

  const log = await db.socialModerationActionLog.create({
    data: {
      id: randomUUID(),
      workspaceId,
      inboxItemId: input.inboxItemId,
      socialAccountId: input.socialAccountId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      status: "PENDING",
      requestPayload: input.requestPayload as Prisma.InputJsonValue,
      actorUserId,
    },
    include: {
      actorUser: { select: { id: true, name: true, email: true, image: true } },
    },
  });

  await db.socialInboxAuditLog.create({
    data: {
      id: randomUUID(),
      workspaceId,
      inboxItemId: input.inboxItemId,
      action: "MODERATION_ACTION",
      newValue: { logId: log.id, action: input.action, targetType: input.targetType, targetId: input.targetId },
      actorUserId,
    },
  });

  return log;
}

/**
 * Update moderation action result
 */
export async function updateModerationActionResult(
  workspaceId: string,
  logId: string,
  status: "COMPLETED" | "FAILED",
  providerActionId: string | null,
  responsePayload: Record<string, unknown> | null,
  errorCode?: string,
  errorDetails?: Record<string, unknown>
) {
  await db.$transaction(async (tx) => {
    await tx.socialModerationActionLog.update({
      where: { id: logId, workspaceId },
      data: {
        status,
        providerActionId,
        responsePayload: responsePayload as Prisma.InputJsonValue,
        errorCode: errorCode ?? null,
        errorDetails: errorDetails as Prisma.InputJsonValue,
      },
    });

    await tx.socialInboxAuditLog.create({
      data: {
        id: randomUUID(),
        workspaceId,
        // We don't have direct inboxItemId here, could fetch it
        action: "MODERATION_ACTION_RESULT",
        newValue: { logId, status, providerActionId, errorCode },
        actorUserId: "", // Will be set by caller if needed
      },
    });
  });
}

/**
 * Get unread count for workspace
 */
export async function getUnreadCounts(workspaceId: string) {
  const [totalUnread, byProvider, byAccount] = await Promise.all([
    db.socialInboxItem.count({
      where: { workspaceId, status: "UNREAD" },
    }),
    db.socialInboxItem.groupBy({
      by: ["provider"],
      where: { workspaceId, status: "UNREAD" },
      _count: { provider: true },
    }),
    db.socialInboxItem.groupBy({
      by: ["socialAccountId"],
      where: { workspaceId, status: "UNREAD" },
      _count: { socialAccountId: true },
    }),
  ]);

  return {
    totalUnread,
    byProvider: byProvider.reduce((acc, item) => {
      acc[item.provider] = item._count.provider;
      return acc;
    }, {} as Record<string, number>),
    byAccount: byAccount.reduce((acc, item) => {
      acc[item.socialAccountId] = item._count.socialAccountId;
      return acc;
    }, {} as Record<string, number>),
  };
}
