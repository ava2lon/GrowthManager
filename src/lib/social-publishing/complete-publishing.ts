import "server-only";
import { db } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { SocialProvider } from "@prisma/client";

/**
 * Provider capability matrix - defines what each provider supports
 * This is used to validate publishing requests and show appropriate UI controls
 */
export interface ProviderCapabilities {
  text: boolean;
  images: boolean;
  videos: boolean;
  carousels: boolean;
  stories: boolean;
  reels: boolean;
  shorts: boolean;
  live: boolean;
  documents: boolean;
  scheduling: boolean;
  thumbnails: boolean;
  captions: boolean;
  altText: boolean;
  location: boolean;
  mentions: boolean;
  hashtags: boolean;
  firstComment: boolean;
  analytics: string[];
}

export const PROVIDER_CAPABILITIES: Record<string, ProviderCapabilities> = {
  INSTAGRAM: {
    text: false, // Instagram requires media
    images: true,
    videos: true,
    carousels: true,
    stories: true,
    reels: true,
    shorts: false,
    live: false,
    documents: false,
    scheduling: true,
    thumbnails: true,
    captions: true,
    altText: true,
    location: true,
    mentions: true,
    hashtags: true,
    firstComment: false,
    analytics: ["impressions", "reach", "engagement", "video_views", "profile_visits"],
  },
  FACEBOOK: {
    text: true,
    images: true,
    videos: true,
    carousels: true,
    stories: false,
    reels: false,
    shorts: false,
    live: true,
    documents: false,
    scheduling: true,
    thumbnails: true,
    captions: true,
    altText: true,
    location: true,
    mentions: true,
    hashtags: true,
    firstComment: false,
    analytics: ["impressions", "reach", "engagement", "video_views", "link_clicks"],
  },
  LINKEDIN: {
    text: true,
    images: true,
    videos: true,
    carousels: false,
    stories: false,
    reels: false,
    shorts: false,
    live: false,
    documents: true, // PDF documents
    scheduling: true,
    thumbnails: false,
    captions: true,
    altText: true,
    location: false,
    mentions: true,
    hashtags: true,
    firstComment: false,
    analytics: ["impressions", "clicks", "likes", "comments", "shares", "engagement_rate", "follower_gains"],
  },
  X: {
    text: true,
    images: true,
    videos: true,
    carousels: false,
    stories: false,
    reels: false,
    shorts: false,
    live: false,
    documents: false,
    scheduling: true,
    thumbnails: false,
    captions: true,
    altText: true,
    location: true,
    mentions: true,
    hashtags: true,
    firstComment: false,
    analytics: ["impressions", "engagements", "retweets", "likes", "replies", "video_views"],
  },
  TIKTOK: {
    text: false, // TikTok requires video
    images: false, // Carousel images in beta
    videos: true,
    carousels: false,
    stories: false,
    reels: false,
    shorts: true,
    live: false,
    documents: false,
    scheduling: false, // Creator must complete in app
    thumbnails: true,
    captions: true,
    altText: false,
    location: true,
    mentions: true,
    hashtags: true,
    firstComment: false,
    analytics: ["views", "likes", "comments", "shares", "engagement_rate", "follower_growth"],
  },
  YOUTUBE: {
    text: false, // YouTube requires video
    images: false,
    videos: true,
    carousels: false,
    stories: false,
    reels: false,
    shorts: true,
    live: true,
    documents: false,
    scheduling: true,
    thumbnails: true,
    captions: true,
    altText: false,
    location: true,
    mentions: false,
    hashtags: true,
    firstComment: false,
    analytics: ["views", "watch_time", "subscribers", "engagement", "traffic_sources", "demographics"],
  },
  PINTEREST: {
    text: false, // Pinterest requires image/video
    images: true,
    videos: true,
    carousels: false,
    stories: false,
    reels: false,
    shorts: false,
    live: false,
    documents: false,
    scheduling: true,
    thumbnails: true, // Cover image for videos
    captions: true,
    altText: true,
    location: false,
    mentions: false,
    hashtags: true,
    firstComment: false,
    analytics: ["impressions", "saves", "clicks", "engagement_rate", "video_views"],
  },
};

/**
 * Validate media assets against provider capabilities
 */
export function validateMediaForProvider(
  provider: string,
  assets: Array<{ mimeType: string; sizeBytes: number; width?: number; height?: number; durationMs?: number }>
): { valid: boolean; errorCode?: string; errorMessage?: string } {
  const caps = PROVIDER_CAPABILITIES[provider];
  if (!caps) {
    return { valid: false, errorCode: "PROVIDER_NOT_SUPPORTED", errorMessage: `Provider ${provider} is not supported` };
  }

  if (assets.length === 0) {
    if (!caps.text) {
      return { valid: false, errorCode: "MEDIA_REQUIRED", errorMessage: `${provider} requires at least one media asset` };
    }
    return { valid: true };
  }

  // Check asset count limits
  if (provider === "INSTAGRAM" && assets.length > 10) {
    return { valid: false, errorCode: "INSTAGRAM_MEDIA_LIMIT_EXCEEDED", errorMessage: "Instagram supports up to 10 media items per carousel" };
  }
  if (provider === "FACEBOOK" && assets.length > 10) {
    return { valid: false, errorCode: "FACEBOOK_MEDIA_LIMIT_EXCEEDED", errorMessage: "Facebook supports up to 10 media items" };
  }
  if (provider === "LINKEDIN" && assets.length > 1) {
    return { valid: false, errorCode: "LINKEDIN_MEDIA_LIMIT_EXCEEDED", errorMessage: "LinkedIn currently supports 1 media item per post" };
  }
  if (provider === "X" && assets.length > 4) {
    return { valid: false, errorCode: "X_MEDIA_LIMIT_EXCEEDED", errorMessage: "X supports up to 4 media items" };
  }
  if (provider === "YOUTUBE" && assets.length > 1) {
    return { valid: false, errorCode: "YOUTUBE_MEDIA_LIMIT_EXCEEDED", errorMessage: "YouTube supports 1 video per post" };
  }
  if (provider === "TIKTOK" && assets.length > 1) {
    return { valid: false, errorCode: "TIKTOK_MEDIA_LIMIT_EXCEEDED", errorMessage: "TikTok supports 1 video per post" };
  }
  if (provider === "PINTEREST" && assets.length > 1) {
    return { valid: false, errorCode: "PINTEREST_MEDIA_LIMIT_EXCEEDED", errorMessage: "Pinterest supports 1 media item per pin" };
  }

  // Check mime types
  for (const asset of assets) {
    if (asset.mimeType.startsWith("image/")) {
      if (!caps.images) {
        return { valid: false, errorCode: "IMAGES_NOT_SUPPORTED", errorMessage: `${provider} does not support images` };
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(asset.mimeType)) {
        return { valid: false, errorCode: "UNSUPPORTED_IMAGE_FORMAT", errorMessage: `${provider} supports JPEG, PNG, and WebP images` };
      }
    } else if (asset.mimeType.startsWith("video/")) {
      if (!caps.videos) {
        return { valid: false, errorCode: "VIDEOS_NOT_SUPPORTED", errorMessage: `${provider} does not support videos` };
      }
      if (!["video/mp4", "video/quicktime"].includes(asset.mimeType)) {
        return { valid: false, errorCode: "UNSUPPORTED_VIDEO_FORMAT", errorMessage: `${provider} supports MP4 and QuickTime videos` };
      }
    } else if (asset.mimeType === "application/pdf") {
      if (!caps.documents) {
        return { valid: false, errorCode: "DOCUMENTS_NOT_SUPPORTED", errorMessage: `${provider} does not support documents` };
      }
    } else {
      return { valid: false, errorCode: "UNSUPPORTED_MEDIA_TYPE", errorMessage: `Unsupported media type: ${asset.mimeType}` };
    }
  }

  return { valid: true };
}

/**
 * Get supported content types for a provider
 */
export function getSupportedContentTypes(provider: string): string[] {
  const caps = PROVIDER_CAPABILITIES[provider];
  if (!caps) return [];
  
  const types: string[] = [];
  if (caps.text) types.push("text");
  if (caps.images) types.push("image");
  if (caps.videos) types.push("video");
  if (caps.carousels) types.push("carousel");
  if (caps.stories) types.push("story");
  if (caps.reels) types.push("reel");
  if (caps.shorts) types.push("short");
  if (caps.live) types.push("live");
  if (caps.documents) types.push("document");
  return types;
}

/**
 * Get scheduling support for a provider
 */
export function getSchedulingSupport(provider: string): { supported: boolean; restrictions?: string[] } {
  const caps = PROVIDER_CAPABILITIES[provider];
  if (!caps) return { supported: false };
  
  if (!caps.scheduling) {
    return { 
      supported: false, 
      restrictions: [`${provider} does not support scheduling - content must be published manually`] 
    };
  }
  
  return { supported: true };
}

/**
 * Check if a provider supports a specific feature
 */
export function providerSupports(provider: string, feature: keyof ProviderCapabilities): boolean {
  const caps = PROVIDER_CAPABILITIES[provider];
  if (!caps) return false;
  return caps[feature] === true;
}

/**
 * Get provider-specific media constraints
 */
export function getMediaConstraints(provider: string): Record<string, unknown> {
  const constraints: Record<string, Record<string, unknown>> = {
    INSTAGRAM: {
      maxImages: 10,
      maxVideoSizeMB: 100,
      maxVideoDurationSec: 900, // 15 minutes for reels, 60 minutes for IGTV
      maxVideoWidth: 1920,
      maxVideoHeight: 1920,
      minVideoDurationSec: 3,
      supportedImageFormats: ["jpeg", "png"],
      supportedVideoFormats: ["mp4", "mov"],
      aspectRatios: {
        feed: ["1:1", "4:5", "1.91:1"],
        story: ["9:16"],
        reel: ["9:16"],
      },
    },
    FACEBOOK: {
      maxImages: 10,
      maxVideoSizeMB: 4096, // 4GB
      maxVideoDurationSec: 7200, // 2 hours
      supportedImageFormats: ["jpeg", "png", "webp", "gif"],
      supportedVideoFormats: ["mp4", "mov"],
    },
    LINKEDIN: {
      maxImages: 1,
      maxVideoSizeMB: 5120, // 5GB
      maxVideoDurationSec: 600, // 10 minutes
      maxDocumentSizeMB: 100,
      supportedImageFormats: ["jpeg", "png"],
      supportedVideoFormats: ["mp4"],
      supportedDocumentFormats: ["pdf"],
    },
    X: {
      maxImages: 4,
      maxVideoSizeMB: 512, // 512MB
      maxVideoDurationSec: 140, // 2 minutes 20 seconds
      supportedImageFormats: ["jpeg", "png", "webp", "gif"],
      supportedVideoFormats: ["mp4", "mov"],
      maxTextLength: 280,
    },
    TIKTOK: {
      maxVideos: 1,
      maxVideoSizeMB: 287, // ~287MB
      maxVideoDurationSec: 600, // 10 minutes (was 3 min, now 10 min)
      minVideoDurationSec: 3,
      supportedVideoFormats: ["mp4", "mov"],
      aspectRatios: ["9:16", "1:1", "16:9"],
    },
    YOUTUBE: {
      maxVideos: 1,
      maxVideoSizeMB: 256000, // 256GB
      maxVideoDurationSec: 43200, // 12 hours
      supportedVideoFormats: ["mp4", "mov", "mpeg", "avi", "wmv", "flv", "3gp", "webm"],
      maxTitleLength: 100,
      maxDescriptionLength: 5000,
      maxTagsLength: 500,
    },
    PINTEREST: {
      maxImages: 1,
      maxVideoSizeMB: 2048, // 2GB
      maxVideoDurationSec: 900, // 15 minutes
      supportedImageFormats: ["jpeg", "png", "webp"],
      supportedVideoFormats: ["mp4", "mov"],
      aspectRatios: ["2:3", "1:1", "16:9", "9:16", "4:5"],
    },
  };
  
  return constraints[provider] || {};
}

/**
 * Validate text content for provider
 */
export function validateTextForProvider(provider: string, text: string): { valid: boolean; errorCode?: string; errorMessage?: string } {
  const caps = PROVIDER_CAPABILITIES[provider];
  if (!caps) {
    return { valid: false, errorCode: "PROVIDER_NOT_SUPPORTED" };
  }
  
  // Check if text-only is allowed
  if (!caps.text && !text.trim()) {
    return { valid: false, errorCode: "TEXT_REQUIRED_WITH_MEDIA", errorMessage: `${provider} requires media with text` };
  }
  
  // Provider-specific length limits
  const limits: Record<string, number> = {
    X: 280,
    INSTAGRAM: 2200,
    FACEBOOK: 63206,
    LINKEDIN: 3000,
    TIKTOK: 2200,
    YOUTUBE: 5000, // description
    PINTEREST: 500,
  };
  
  const limit = limits[provider];
  if (limit && text.length > limit) {
    return { 
      valid: false, 
      errorCode: "TEXT_TOO_LONG", 
      errorMessage: `${provider} text exceeds ${limit} character limit` 
    };
  }
  
  return { valid: true };
}

/**
 * Get available analytics metrics for a provider
 */
export function getAnalyticsMetrics(provider: string): string[] {
  const caps = PROVIDER_CAPABILITIES[provider];
  return caps?.analytics || [];
}

/**
 * Normalize provider-specific post metadata
 */
export function normalizePostMetadata(provider: string, metadata: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  
  // Common fields
  if (metadata.title) normalized.title = metadata.title;
  if (metadata.description) normalized.description = metadata.description;
  if (metadata.tags) normalized.tags = metadata.tags;
  if (metadata.hashtags) normalized.hashtags = metadata.hashtags;
  if (metadata.mentions) normalized.mentions = metadata.mentions;
  if (metadata.location) normalized.location = metadata.location;
  if (metadata.altText) normalized.altText = metadata.altText;
  if (metadata.thumbnail) normalized.thumbnail = metadata.thumbnail;
  if (metadata.publishAt) normalized.publishAt = metadata.publishAt;
  if (metadata.privacyStatus) normalized.privacyStatus = metadata.privacyStatus;
  if (metadata.categoryId) normalized.categoryId = metadata.categoryId;
  
  // Provider-specific fields
  switch (provider) {
    case "YOUTUBE":
      if (metadata.madeForKids !== undefined) normalized.madeForKids = metadata.madeForKids;
      if (metadata.license !== undefined) normalized.license = metadata.license;
      if (metadata.embeddable !== undefined) normalized.embeddable = metadata.embeddable;
      if (metadata.publicStatsViewable !== undefined) normalized.publicStatsViewable = metadata.publicStatsViewable;
      break;
    case "LINKEDIN":
      if (metadata.articleUrl) normalized.articleUrl = metadata.articleUrl;
      if (metadata.documentTitle) normalized.documentTitle = metadata.documentTitle;
      break;
    case "PINTEREST":
      if (metadata.boardId) normalized.boardId = metadata.boardId;
      if (metadata.link) normalized.link = metadata.link;
      break;
    case "INSTAGRAM":
      if (metadata.reelCoverUrl) normalized.reelCoverUrl = metadata.reelCoverUrl;
      if (metadata.shareToFeed !== undefined) normalized.shareToFeed = metadata.shareToFeed;
      break;
    case "TIKTOK":
      if (metadata.allowComments !== undefined) normalized.allowComments = metadata.allowComments;
      if (metadata.allowDuet !== undefined) normalized.allowDuet = metadata.allowDuet;
      if (metadata.allowStitch !== undefined) normalized.allowStitch = metadata.allowStitch;
      if (metadata.visibility !== undefined) normalized.visibility = metadata.visibility;
      break;
  }
  
  return normalized;
}

/**
 * Create publishing target with provider-specific validation
 */
export async function createPublishingTarget(
  workspaceId: string,
  contentPostId: string,
  socialAccountId: string,
  provider: string,
  metadata: Record<string, unknown> = {}
): Promise<{ targetId: string } | { error: string; errorCode: string }> {
  // Validate provider
  if (!PROVIDER_CAPABILITIES[provider]) {
    return { error: `Provider ${provider} is not supported`, errorCode: "PROVIDER_NOT_SUPPORTED" };
  }

  // Verify content post exists
  const contentPost = await db.contentPost.findFirst({
    where: { id: contentPostId, workspaceId },
    include: {
      mediaAssets: {
        orderBy: { position: "asc" },
        include: { mediaAsset: true },
      },
    },
  });

  if (!contentPost) {
    return { error: "Content post not found", errorCode: "CONTENT_POST_NOT_FOUND" };
  }

  // Verify social account
  const socialAccount = await db.socialAccount.findFirst({
    where: { id: socialAccountId, workspaceId },
  });

  if (!socialAccount || socialAccount.provider !== provider) {
    return { error: "Social account not found or provider mismatch", errorCode: "SOCIAL_ACCOUNT_MISMATCH" };
  }

  if (socialAccount.status !== "CONNECTED") {
    return { error: "Social account is not connected", errorCode: "SOCIAL_ACCOUNT_NOT_CONNECTED" };
  }

  // Validate media assets
  const assets = contentPost.mediaAssets.map(ma => ({
    mimeType: ma.mediaAsset.mimeType,
    sizeBytes: Number(ma.mediaAsset.sizeBytes),
    width: ma.mediaAsset.width ?? undefined,
    height: ma.mediaAsset.height ?? undefined,
    durationMs: ma.mediaAsset.durationMs ?? undefined,
  }));

  const mediaValidation = validateMediaForProvider(provider, assets);
  if (!mediaValidation.valid) {
    return { error: mediaValidation.errorMessage || "Media validation failed", errorCode: mediaValidation.errorCode || "MEDIA_VALIDATION_FAILED" };
  }

  // Validate text
  const textValidation = validateTextForProvider(provider, contentPost.body);
  if (!textValidation.valid) {
    return { error: textValidation.errorMessage || "Text validation failed", errorCode: textValidation.errorCode || "TEXT_VALIDATION_FAILED" };
  }

  // Create target
  const target = await db.socialPostTarget.create({
    data: {
      id: randomUUID(),
      workspaceId,
      contentPostId,
      socialAccountId,
      provider: provider as SocialProvider,
      status: "DRAFT",
      uploadMetadata: normalizePostMetadata(provider, metadata) as Prisma.InputJsonObject,
    },
    select: { id: true },
  });

  return { targetId: target.id };
}
