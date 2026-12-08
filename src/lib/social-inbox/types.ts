import { SocialProvider, SocialInboxItemType, SocialInboxItemStatus, SocialInboxItemDirection, SocialConversationStatus, SocialInboxAssignmentType, SocialModerationAction } from "@prisma/client";

export interface NormalizedInboxItem {
  providerItemId: string;
  providerConversationId?: string;
  providerParentItemId?: string;
  providerPostId?: string;
  providerAuthorId?: string;
  providerAuthorName?: string;
  providerAuthorHandle?: string;
  providerAuthorImage?: string;
  type: SocialInboxItemType;
  content: string;
  mediaUrls: string[];
  metadata: Record<string, unknown>;
  providerCreatedAt: Date;
  providerUpdatedAt?: Date;
  direction: SocialInboxItemDirection;
}

export interface NormalizedConversation {
  providerConversationId: string;
  subject?: string;
  participantCount: number;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  metadata: Record<string, unknown>;
}

export interface InboxFilterOptions {
  workspaceId: string;
  brandId?: string;
  socialAccountId?: string;
  provider?: SocialProvider;
  type?: SocialInboxItemType;
  status?: SocialInboxItemStatus;
  assignedToUserId?: string;
  assignedToTeamId?: string;
  assignmentType?: SocialInboxAssignmentType;
  dateFrom?: Date;
  dateTo?: Date;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: "providerCreatedAt" | "ingestedAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
}

export interface ConversationFilterOptions {
  workspaceId: string;
  brandId?: string;
  socialAccountId?: string;
  provider?: SocialProvider;
  status?: SocialConversationStatus;
  assignedToUserId?: string;
  assignedToTeamId?: string;
  assignmentType?: SocialInboxAssignmentType;
  hasUnread?: boolean;
  dateFrom?: Date;
  dateTo?: Date;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: "lastMessageAt" | "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
}

export interface ReplyInput {
  inboxItemId: string;
  content: string;
  mediaAssetIds?: string[];
}

export interface ModerationActionInput {
  inboxItemId: string;
  socialAccountId: string;
  action: SocialModerationAction;
  targetType: string;
  targetId: string;
  requestPayload?: Record<string, unknown>;
}

export interface AssignmentInput {
  inboxItemId?: string;
  conversationId?: string;
  assignedToUserId?: string;
  assignedToTeamId?: string;
  assignmentType: SocialInboxAssignmentType;
}

export interface StatusChangeInput {
  inboxItemId?: string;
  conversationId?: string;
  status: SocialInboxItemStatus | SocialConversationStatus;
}

export interface NoteInput {
  inboxItemId?: string;
  conversationId?: string;
  content: string;
  isInternal?: boolean;
}

export interface ProviderWebhookHandler {
  verifySignature(rawBody: string, headers: Record<string, string>): boolean;
  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[];
  getEventType(event: NormalizedInboxEvent): string;
}

export interface NormalizedInboxEvent {
  providerEventId: string;
  providerDeliveryId?: string;
  eventType: string;
  socialAccountId: string;
  items: NormalizedInboxItem[];
  conversations?: NormalizedConversation[];
  rawPayload: Record<string, unknown>;
}

export const PROVIDER_ITEM_TYPE_MAP: Record<string, SocialInboxItemType> = {
  // Meta (Facebook/Instagram)
  "comment": "COMMENT",
  "mention": "MENTION",
  "message": "MESSAGE",
  "reaction": "REACTION",
  "review": "REVIEW",
  "story_reply": "STORY_REPLY",
  "live_chat": "LIVE_CHAT",
  
  // X (Twitter)
  "tweet_create": "MENTION",
  "tweet_delete": "MENTION",
  "direct_message": "MESSAGE",
  "like": "REACTION",
  "retweet": "REACTION",
  "reply": "COMMENT",
  "quote_tweet": "MENTION",
  "mention": "MENTION",
  
  // LinkedIn
  "comment_created": "COMMENT",
  "mention_created": "MENTION",
  "message_created": "MESSAGE",
  "reaction_created": "REACTION",
  
  // TikTok
  "comment_create": "COMMENT",
  "mention_create": "MENTION",
  "message_create": "MESSAGE",
  "like_create": "REACTION",
  
  // YouTube
  "comment_created": "COMMENT",
  "live_chat_message": "LIVE_CHAT",
  
  // Pinterest
  "comment_created": "COMMENT",
  "message_created": "MESSAGE",
};

export function normalizeProviderItemType(provider: SocialProvider, rawType: string): SocialInboxItemType {
  const key = `${provider.toLowerCase()}:${rawType.toLowerCase()}`;
  return PROVIDER_ITEM_TYPE_MAP[key] ?? PROVIDER_ITEM_TYPE_MAP[rawType.toLowerCase()] ?? "COMMENT";
}
