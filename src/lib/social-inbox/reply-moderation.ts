import "server-only";
import { db } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { decryptIntegrationCredentials } from "@/lib/integration-crypto";
import { getFreshYouTubeCredentials } from "@/lib/youtube-auth";
import { getLinkedInCredentials, linkedinApiHeaders } from "@/lib/linkedin-auth";
import { getPinterestCredentials } from "@/lib/pinterest-auth";
import { Prisma } from "@prisma/client";

type SocialAccountDetails = Prisma.SocialAccountGetPayload<{
  select: {
    status: true;
    id: true;
    provider: true;
    credentialsEncrypted: true;
    metadata: true;
    providerUserId: true;
    scopes: true;
  };
}>;

type InboxItemDetails = Prisma.SocialInboxItemGetPayload<{
  include: {
    socialAccount: {
      select: {
        status: true;
        id: true;
        provider: true;
        credentialsEncrypted: true;
        metadata: true;
        providerUserId: true;
        scopes: true;
      };
    };
  };
}>;
export interface ReplyExecutionResult {
  success: boolean;
  providerReplyId?: string;
  errorCode?: string;
  errorMessage?: string;
  httpStatus?: number;
}

export interface ModerationExecutionResult {
  success: boolean;
  providerActionId?: string;
  errorCode?: string;
  errorMessage?: string;
  httpStatus?: number;
}

/**
 * Execute a reply against the provider's API
 */
export async function executeReply(
  workspaceId: string,
  inboxItemId: string,
  content: string,
  mediaAssetIds: string[],
  actorUserId: string
): Promise<ReplyExecutionResult> {
  // Get the inbox item with social account and credentials
  const item = await db.socialInboxItem.findFirst({
    where: { id: inboxItemId, workspaceId },
    include: {
      socialAccount: {
        select: {
          status: true,
          id: true,
          provider: true,
          credentialsEncrypted: true,
          metadata: true,
          providerUserId: true,
          scopes: true,
        },
      },
    },
  });

  if (!item || !item.socialAccount) {
    return { success: false, errorCode: "INBOX_ITEM_NOT_FOUND", errorMessage: "Inbox item not found" };
  }

  const { socialAccount } = item;
  const provider = socialAccount.provider;

  // Verify account is connected and has credentials
  if (socialAccount.status !== "CONNECTED" || !socialAccount.credentialsEncrypted) {
    return { success: false, errorCode: "ACCOUNT_NOT_CONNECTED", errorMessage: "Social account is not connected" };
  }

  // Decrypt credentials
  let credentials: Record<string, unknown>;
  try {
    credentials = decryptIntegrationCredentials(socialAccount.credentialsEncrypted, workspaceId, socialAccount.id);
  } catch {
    return { success: false, errorCode: "CREDENTIALS_DECRYPTION_FAILED", errorMessage: "Failed to decrypt credentials" };
  }

  const metadata = socialAccount.metadata && typeof socialAccount.metadata === "object" && !Array.isArray(socialAccount.metadata)
    ? socialAccount.metadata as Record<string, unknown>
    : {};

  // Execute provider-specific reply
  switch (provider) {
    case "FACEBOOK":
    case "INSTAGRAM":
      return executeMetaReply(item, content, mediaAssetIds, credentials, metadata);
    case "X":
      return executeXReply(item, content, mediaAssetIds, credentials);
    case "LINKEDIN":
      return executeLinkedInReply(item, content, mediaAssetIds, credentials, metadata);
    case "YOUTUBE":
      return executeYouTubeReply(item, content, credentials);
    case "TIKTOK":
      return executeTikTokReply(item, content, credentials);
    case "PINTEREST":
      return executePinterestReply(item, content, credentials, metadata);
    default:
      return { success: false, errorCode: "PROVIDER_NOT_SUPPORTED", errorMessage: `Replies not supported for ${provider}` };
  }
}

/**
 * Execute a moderation action against the provider's API
 */
export async function executeModerationAction(
  workspaceId: string,
  inboxItemId: string,
  socialAccountId: string,
  action: string,
  targetType: string,
  targetId: string,
  requestPayload?: Record<string, unknown>,
  actorUserId?: string
): Promise<ModerationExecutionResult> {
  // Get the social account with credentials
  const socialAccount = await db.socialAccount.findFirst({
    where: { id: socialAccountId, workspaceId },
    select: {
          status: true,
      id: true,
      provider: true,
      credentialsEncrypted: true,
      metadata: true,
      providerUserId: true,
      scopes: true,
      status: true,
    },
  });

  if (!socialAccount) {
    return { success: false, errorCode: "SOCIAL_ACCOUNT_NOT_FOUND", errorMessage: "Social account not found" };
  }

  if (socialAccount.status !== "CONNECTED" || !socialAccount.credentialsEncrypted) {
    return { success: false, errorCode: "ACCOUNT_NOT_CONNECTED", errorMessage: "Social account is not connected" };
  }

  // Decrypt credentials
  let credentials: Record<string, unknown>;
  try {
    credentials = decryptIntegrationCredentials(socialAccount.credentialsEncrypted, workspaceId, socialAccount.id);
  } catch {
    return { success: false, errorCode: "CREDENTIALS_DECRYPTION_FAILED", errorMessage: "Failed to decrypt credentials" };
  }

  const metadata = socialAccount.metadata && typeof socialAccount.metadata === "object" && !Array.isArray(socialAccount.metadata)
    ? socialAccount.metadata as Record<string, unknown>
    : {};

  // Execute provider-specific moderation action
  switch (socialAccount.provider) {
    case "FACEBOOK":
    case "INSTAGRAM":
      return executeMetaModeration(socialAccount, action, targetType, targetId, credentials, metadata, requestPayload);
    case "X":
      return executeXModeration(socialAccount, action, targetType, targetId, credentials, requestPayload);
    case "LINKEDIN":
      return executeLinkedInModeration(socialAccount, action, targetType, targetId, credentials, metadata, requestPayload);
    case "YOUTUBE":
      return executeYouTubeModeration(socialAccount, action, targetType, targetId, credentials, requestPayload);
    case "TIKTOK":
      return executeTikTokModeration(socialAccount, action, targetType, targetId, credentials, requestPayload);
    case "PINTEREST":
      return executePinterestModeration(socialAccount, action, targetType, targetId, credentials, metadata, requestPayload);
    default:
      return { success: false, errorCode: "PROVIDER_NOT_SUPPORTED", errorMessage: `Moderation not supported for ${socialAccount.provider}` };
  }
}

/**
 * Meta (Facebook/Instagram) Reply Execution
 */
async function executeMetaReply(
  item: InboxItemDetails,
  content: string,
  mediaAssetIds: string[],
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>
): Promise<ReplyExecutionResult> {
  const accessToken = credentials.accessToken as string;
  const version = process.env.META_GRAPH_API_VERSION;
  
  if (!version || !/^v\d+\.\d+$/.test(version)) {
    return { success: false, errorCode: "META_API_NOT_CONFIGURED", errorMessage: "Meta Graph API version not configured" };
  }

  const accountId = metadata.instagramUserId ?? metadata.pageId;
  if (!accountId) {
    return { success: false, errorCode: "META_ACCOUNT_ID_MISSING", errorMessage: "Instagram User ID or Page ID missing" };
  }

  // Check required scopes
  const requiredScope = item.socialAccount.provider === "INSTAGRAM" ? "instagram_manage_comments" : "pages_manage_engagement";
  if (!item.socialAccount.scopes.includes(requiredScope)) {
    return { success: false, errorCode: "META_PERMISSION_DENIED", errorMessage: `Missing required scope: ${requiredScope}` };
  }

  try {
    // For comments, use the comment ID to reply
    // For messages, use the conversation/thread ID
    if (item.type === "COMMENT" && item.providerItemId) {
      // Reply to a comment
      const url = `https://graph.facebook.com/${version}/${item.providerItemId}/comments`;
      const payload = new URLSearchParams({
        message: content,
        access_token: accessToken,
      });

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: payload.toString(),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });

      const result = await response.json().catch(() => null) as { id?: string; error?: { code?: number; message?: string } } | null;
      
      if (!response.ok || !result?.id) {
        const code = result?.error?.code === 190 ? "META_AUTH_FAILED" :
                    result?.error?.code === 10 ? "META_PERMISSION_DENIED" :
                    response.status === 429 ? "META_RATE_LIMITED" : "META_PUBLISH_REJECTED";
        return { success: false, errorCode: code, errorMessage: result?.error?.message ?? "Failed to reply", httpStatus: response.status };
      }

      return { success: true, providerReplyId: result.id };
    }

    if (item.type === "MESSAGE" && item.providerConversationId) {
      // Send a message in a conversation
      const url = `https://graph.facebook.com/${version}/${item.providerConversationId}/messages`;
      const payload = new URLSearchParams({
        message: content,
        access_token: accessToken,
      });

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: payload.toString(),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });

      const result = await response.json().catch(() => null) as { id?: string; error?: { code?: number; message?: string } } | null;
      
      if (!response.ok || !result?.id) {
        const code = result?.error?.code === 190 ? "META_AUTH_FAILED" :
                    result?.error?.code === 10 ? "META_PERMISSION_DENIED" :
                    response.status === 429 ? "META_RATE_LIMITED" : "META_PUBLISH_REJECTED";
        return { success: false, errorCode: code, errorMessage: result?.error?.message ?? "Failed to send message", httpStatus: response.status };
      }

      return { success: true, providerReplyId: result.id };
    }

    return { success: false, errorCode: "META_REPLY_TYPE_UNSUPPORTED", errorMessage: `Cannot reply to ${item.type} on Meta` };
  } catch (error) {
    return { success: false, errorCode: "META_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "Meta API unavailable" };
  }
}

/**
 * X (Twitter) Reply Execution
 */
async function executeXReply(
  item: InboxItemDetails,
  content: string,
  mediaAssetIds: string[],
  credentials: Record<string, unknown>
): Promise<ReplyExecutionResult> {
  const accessToken = credentials.accessToken as string;

  if (!item.socialAccount.scopes.includes("tweet.write")) {
    return { success: false, errorCode: "X_PUBLISH_SCOPE_MISSING", errorMessage: "Missing tweet.write scope" };
  }

  try {
    // Determine what we're replying to
    const replyTo = item.providerItemId; // Tweet ID
    if (!replyTo) {
      return { success: false, errorCode: "X_REPLY_TARGET_MISSING", errorMessage: "Tweet ID missing for reply" };
    }

    const payload: Record<string, unknown> = {
      text: content,
      reply: { in_reply_to_tweet_id: replyTo },
    };

    // Handle media if provided
    if (mediaAssetIds.length > 0) {
      // Media upload would need to be done first
      // For now, text-only replies
    }

    const response = await fetch("https://api.x.com/2/tweets", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });

    const result = await response.json().catch(() => null) as { data?: { id?: string }; errors?: Array<{ message?: string }> } | null;
    
    if (!response.ok || !result?.data?.id) {
      const code = response.status === 401 ? "X_REAUTHORIZATION_REQUIRED" :
                  response.status === 403 ? "X_PERMISSION_DENIED" :
                  response.status === 429 ? "X_RATE_LIMITED" : "X_PUBLISH_REJECTED";
      return { success: false, errorCode: code, errorMessage: result?.errors?.[0]?.message ?? "Failed to reply", httpStatus: response.status };
    }

    return { success: true, providerReplyId: result.data.id };
  } catch (error) {
    return { success: false, errorCode: "X_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "X API unavailable" };
  }
}

/**
 * LinkedIn Reply Execution
 */
async function executeLinkedInReply(
  item: InboxItemDetails,
  content: string,
  mediaAssetIds: string[],
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>
): Promise<ReplyExecutionResult> {
  const accessToken = credentials.accessToken as string;
  const version = process.env.LINKEDIN_API_VERSION;

  if (!version || !/^\d{6}$/.test(version)) {
    return { success: false, errorCode: "LINKEDIN_NOT_CONFIGURED", errorMessage: "LinkedIn API version not configured" };
  }

  // LinkedIn comments API
  if (item.type === "COMMENT" && item.providerItemId) {
    try {
      const url = `https://api.linkedin.com/rest/socialActions/${encodeURIComponent(item.providerItemId)}/comments`;
      const payload = {
        actor: metadata.authorUrn,
        message: { text: content },
      };

      const response = await fetch(url, {
        method: "POST",
        headers: {
          ...linkedinApiHeaders(accessToken),
          "Content-Type": "application/json",
          "LinkedIn-Version": version,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });

      const result = await response.json().catch(() => null) as { id?: string; $recipeType?: string } | null;
      
      if (!response.ok) {
        const code = response.status === 401 ? "LINKEDIN_AUTH_FAILED" :
                    response.status === 403 ? "LINKEDIN_PERMISSION_DENIED" :
                    response.status === 429 ? "LINKEDIN_RATE_LIMITED" : "LINKEDIN_PUBLISH_REJECTED";
        return { success: false, errorCode: code, errorMessage: "Failed to post comment", httpStatus: response.status };
      }

      const commentId = response.headers.get("x-restli-id");
      return { success: true, providerReplyId: commentId ?? "unknown" };
    } catch (error) {
      return { success: false, errorCode: "LINKEDIN_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "LinkedIn API unavailable" };
    }
  }

  return { success: false, errorCode: "LINKEDIN_REPLY_TYPE_UNSUPPORTED", errorMessage: `Cannot reply to ${item.type} on LinkedIn` };
}

/**
 * YouTube Reply Execution
 */
async function executeYouTubeReply(
  item: InboxItemDetails,
  content: string,
  credentials: Record<string, unknown>
): Promise<ReplyExecutionResult> {
  const { accessToken } = await getFreshYouTubeCredentials({
    workspaceId: "", // Will be passed from caller
    accountId: item.socialAccount.id,
  });

  if (item.type === "COMMENT" && item.providerItemId) {
    try {
      const url = "https://www.googleapis.com/youtube/v3/comments";
      const payload = {
        snippet: {
          parentId: item.providerItemId,
          textOriginal: content,
        },
      };

      const response = await fetch(`${url}?part=snippet`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });

      const result = await response.json().catch(() => null) as { id?: string; error?: { code?: number; message?: string } } | null;
      
      if (!response.ok || !result?.id) {
        const code = result?.error?.code === 401 ? "YOUTUBE_AUTH_FAILED" :
                    result?.error?.code === 403 ? "YOUTUBE_PERMISSION_DENIED" :
                    response.status === 429 ? "YOUTUBE_RATE_LIMITED" : "YOUTUBE_PUBLISH_REJECTED";
        return { success: false, errorCode: code, errorMessage: result?.error?.message ?? "Failed to reply", httpStatus: response.status };
      }

      return { success: true, providerReplyId: result.id };
    } catch (error) {
      return { success: false, errorCode: "YOUTUBE_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "YouTube API unavailable" };
    }
  }

  return { success: false, errorCode: "YOUTUBE_REPLY_TYPE_UNSUPPORTED", errorMessage: `Cannot reply to ${item.type} on YouTube` };
}

/**
 * TikTok Reply Execution
 * Note: TikTok doesn't currently support comment replies via API
 */
async function executeTikTokReply(
  item: InboxItemDetails,
  content: string,
  credentials: Record<string, unknown>
): Promise<ReplyExecutionResult> {
  return { success: false, errorCode: "TIKTOK_REPLY_UNSUPPORTED", errorMessage: "TikTok does not support comment replies via API" };
}

/**
 * Pinterest Reply Execution
 */
async function executePinterestReply(
  item: InboxItemDetails,
  content: string,
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>
): Promise<ReplyExecutionResult> {
  return { success: false, errorCode: "PINTEREST_REPLY_UNSUPPORTED", errorMessage: "Pinterest does not support comment/message replies via API" };
}

/**
 * Meta Moderation Execution
 */
async function executeMetaModeration(
  socialAccount: SocialAccountDetails,
  action: string,
  targetType: string,
  targetId: string,
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>,
  requestPayload?: Record<string, unknown>
): Promise<ModerationExecutionResult> {
  const accessToken = credentials.accessToken as string;
  const version = process.env.META_GRAPH_API_VERSION;

  if (!version || !/^v\d+\.\d+$/.test(version)) {
    return { success: false, errorCode: "META_API_NOT_CONFIGURED", errorMessage: "Meta Graph API version not configured" };
  }

  try {
    let url: string;
    let method = "POST";
    const payload = new URLSearchParams({ access_token: accessToken });

    switch (action) {
      case "HIDE":
        if (targetType === "COMMENT") {
          url = `https://graph.facebook.com/${version}/${targetId}`;
          payload.set("is_hidden", "true");
          method = "POST"; // Use POST with is_hidden parameter
        } else {
          return { success: false, errorCode: "META_MODERATION_UNSUPPORTED", errorMessage: `Cannot hide ${targetType} on Meta` };
        }
        break;
      case "DELETE":
        if (targetType === "COMMENT") {
          url = `https://graph.facebook.com/${version}/${targetId}`;
          method = "DELETE";
        } else {
          return { success: false, errorCode: "META_MODERATION_UNSUPPORTED", errorMessage: `Cannot delete ${targetType} on Meta` };
        }
        break;
      case "BLOCK_USER":
        // Blocking users requires Page-level permissions
        if (targetType === "USER" && metadata.pageId) {
          url = `https://graph.facebook.com/${version}/${metadata.pageId}/blocked`;
          payload.set("user", targetId);
        } else {
          return { success: false, errorCode: "META_MODERATION_UNSUPPORTED", errorMessage: "Cannot block user - page ID required" };
        }
        break;
      default:
        return { success: false, errorCode: "META_MODERATION_UNSUPPORTED", errorMessage: `Action ${action} not supported on Meta` };
    }

    const response = await fetch(url, {
      method,
      headers: method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {},
      body: method === "POST" ? payload.toString() : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });

    const result = await response.json().catch(() => null) as { success?: boolean; error?: { code?: number; message?: string } } | null;
    
    if (!response.ok) {
      const code = result?.error?.code === 190 ? "META_AUTH_FAILED" :
                  result?.error?.code === 10 ? "META_PERMISSION_DENIED" :
                  response.status === 429 ? "META_RATE_LIMITED" : "META_MODERATION_REJECTED";
      return { success: false, errorCode: code, errorMessage: result?.error?.message ?? "Moderation action failed", httpStatus: response.status };
    }

    return { success: true, providerActionId: targetId };
  } catch (error) {
    return { success: false, errorCode: "META_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "Meta API unavailable" };
  }
}

/**
 * X Moderation Execution
 */
async function executeXModeration(
  socialAccount: SocialAccountDetails,
  action: string,
  targetType: string,
  targetId: string,
  credentials: Record<string, unknown>,
  requestPayload?: Record<string, unknown>
): Promise<ModerationExecutionResult> {
  const accessToken = credentials.accessToken as string;

  try {
    let url: string;
    let method = "POST";

    switch (action) {
      case "HIDE":
        // X doesn't have a direct "hide" for replies, but can hide replies to own tweets
        return { success: false, errorCode: "X_MODERATION_UNSUPPORTED", errorMessage: "Hide action not supported on X" };
      case "DELETE":
        if (targetType === "TWEET" || targetType === "REPLY") {
          url = `https://api.x.com/2/tweets/${targetId}`;
          method = "DELETE";
        } else {
          return { success: false, errorCode: "X_MODERATION_UNSUPPORTED", errorMessage: `Cannot delete ${targetType} on X` };
        }
        break;
      case "BLOCK_USER":
        if (targetType === "USER") {
          url = "https://api.x.com/2/users/me/blocking";
          const payload = { target_user_id: targetId };
          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(20000),
          });
          const result = await response.json().catch(() => null) as { data?: { blocking?: boolean }; errors?: Array<{ message?: string }> } | null;
          if (!response.ok || !result?.data?.blocking) {
            const code = response.status === 401 ? "X_REAUTHORIZATION_REQUIRED" :
                        response.status === 403 ? "X_PERMISSION_DENIED" :
                        response.status === 429 ? "X_RATE_LIMITED" : "X_MODERATION_REJECTED";
            return { success: false, errorCode: code, errorMessage: result?.errors?.[0]?.message ?? "Block failed", httpStatus: response.status };
          }
          return { success: true, providerActionId: targetId };
        }
        return { success: false, errorCode: "X_MODERATION_UNSUPPORTED", errorMessage: "Block user requires USER target type" };
      case "LIKE":
        if (targetType === "TWEET") {
          url = `https://api.x.com/2/users/me/likes`;
          const payload = { tweet_id: targetId };
          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(20000),
          });
          const result = await response.json().catch(() => null) as { data?: { liked?: boolean }; errors?: Array<{ message?: string }> } | null;
          if (!response.ok || !result?.data?.liked) {
            const code = response.status === 401 ? "X_REAUTHORIZATION_REQUIRED" :
                        response.status === 403 ? "X_PERMISSION_DENIED" :
                        response.status === 429 ? "X_RATE_LIMITED" : "X_MODERATION_REJECTED";
            return { success: false, errorCode: code, errorMessage: result?.errors?.[0]?.message ?? "Like failed", httpStatus: response.status };
          }
          return { success: true, providerActionId: targetId };
        }
        return { success: false, errorCode: "X_MODERATION_UNSUPPORTED", errorMessage: "Like requires TWEET target type" };
      case "UNLIKE":
        if (targetType === "TWEET") {
          url = `https://api.x.com/2/users/me/likes/${targetId}`;
          method = "DELETE";
        } else {
          return { success: false, errorCode: "X_MODERATION_UNSUPPORTED", errorMessage: "Unlike requires TWEET target type" };
        }
        break;
      default:
        return { success: false, errorCode: "X_MODERATION_UNSUPPORTED", errorMessage: `Action ${action} not supported on X` };
    }

    const response = await fetch(url, {
      method,
      headers: { "Authorization": `Bearer ${accessToken}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });

    const result = await response.json().catch(() => null) as { data?: { deleted?: boolean }; errors?: Array<{ message?: string }> } | null;
    
    if (!response.ok) {
      const code = response.status === 401 ? "X_REAUTHORIZATION_REQUIRED" :
                  response.status === 403 ? "X_PERMISSION_DENIED" :
                  response.status === 429 ? "X_RATE_LIMITED" : "X_MODERATION_REJECTED";
      return { success: false, errorCode: code, errorMessage: result?.errors?.[0]?.message ?? "Moderation action failed", httpStatus: response.status };
    }

    return { success: true, providerActionId: targetId };
  } catch (error) {
    return { success: false, errorCode: "X_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "X API unavailable" };
  }
}

/**
 * LinkedIn Moderation Execution
 */
async function executeLinkedInModeration(
  socialAccount: SocialAccountDetails,
  action: string,
  targetType: string,
  targetId: string,
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>,
  requestPayload?: Record<string, unknown>
): Promise<ModerationExecutionResult> {
  return { success: false, errorCode: "LINKEDIN_MODERATION_UNSUPPORTED", errorMessage: "LinkedIn moderation actions not available via API" };
}

/**
 * YouTube Moderation Execution
 */
async function executeYouTubeModeration(
  socialAccount: SocialAccountDetails,
  action: string,
  targetType: string,
  targetId: string,
  credentials: Record<string, unknown>,
  requestPayload?: Record<string, unknown>
): Promise<ModerationExecutionResult> {
  const { accessToken } = await getFreshYouTubeCredentials({
    workspaceId: "",
    accountId: socialAccount.id,
  });

  try {
    let url: string;
    let method = "POST";

    switch (action) {
      case "DELETE":
        if (targetType === "COMMENT") {
          url = `https://www.googleapis.com/youtube/v3/comments?id=${targetId}`;
          method = "DELETE";
        } else {
          return { success: false, errorCode: "YOUTUBE_MODERATION_UNSUPPORTED", errorMessage: `Cannot delete ${targetType} on YouTube` };
        }
        break;
      case "MARK_SPAM":
        // YouTube doesn't have a direct mark spam API for comments
        return { success: false, errorCode: "YOUTUBE_MODERATION_UNSUPPORTED", errorMessage: "Mark spam not supported on YouTube" };
      default:
        return { success: false, errorCode: "YOUTUBE_MODERATION_UNSUPPORTED", errorMessage: `Action ${action} not supported on YouTube` };
    }

    const response = await fetch(url, {
      method,
      headers: { "Authorization": `Bearer ${accessToken}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      const code = response.status === 401 ? "YOUTUBE_AUTH_FAILED" :
                  response.status === 403 ? "YOUTUBE_PERMISSION_DENIED" :
                  response.status === 429 ? "YOUTUBE_RATE_LIMITED" : "YOUTUBE_MODERATION_REJECTED";
      return { success: false, errorCode: code, errorMessage: "Moderation action failed", httpStatus: response.status };
    }

    return { success: true, providerActionId: targetId };
  } catch (error) {
    return { success: false, errorCode: "YOUTUBE_PROVIDER_UNAVAILABLE", errorMessage: error instanceof Error ? error.message : "YouTube API unavailable" };
  }
}

/**
 * TikTok Moderation Execution
 */
async function executeTikTokModeration(
  socialAccount: SocialAccountDetails,
  action: string,
  targetType: string,
  targetId: string,
  credentials: Record<string, unknown>,
  requestPayload?: Record<string, unknown>
): Promise<ModerationExecutionResult> {
  return { success: false, errorCode: "TIKTOK_MODERATION_UNSUPPORTED", errorMessage: "TikTok moderation actions not available via API" };
}

/**
 * Pinterest Moderation Execution
 */
async function executePinterestModeration(
  socialAccount: SocialAccountDetails,
  action: string,
  targetType: string,
  targetId: string,
  credentials: Record<string, unknown>,
  metadata: Record<string, unknown>,
  requestPayload?: Record<string, unknown>
): Promise<ModerationExecutionResult> {
  return { success: false, errorCode: "PINTEREST_MODERATION_UNSUPPORTED", errorMessage: "Pinterest moderation actions not available via API" };
}
