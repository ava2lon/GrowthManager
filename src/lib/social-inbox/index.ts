export * from "./types";
export * from "./service";
export * from "./webhook-base";
export * from "./webhook-meta";
export * from "./webhook-x";
export * from "./webhook-linkedin";
export * from "./webhook-tiktok";
export * from "./webhook-youtube";
export * from "./webhook-pinterest";
export * from "./reply-moderation";

import { MetaWebhookHandler } from "./webhook-meta";
import { XWebhookHandler } from "./webhook-x";
import { LinkedInWebhookHandler } from "./webhook-linkedin";
import { TikTokWebhookHandler } from "./webhook-tiktok";
import { YouTubeWebhookHandler } from "./webhook-youtube";
import { PinterestWebhookHandler } from "./webhook-pinterest";
import type { ProviderWebhookHandler, NormalizedInboxEvent } from "./types";
import type { SocialProvider } from "@prisma/client";

/**
 * Get the appropriate webhook handler for a provider
 */
export function getWebhookHandler(provider: string): ProviderWebhookHandler | null {
  switch (provider.toUpperCase()) {
    case "FACEBOOK":
    case "INSTAGRAM":
      return new MetaWebhookHandler(
        process.env.META_APP_SECRET ?? "",
        process.env.META_APP_ID ?? ""
      );
    case "X":
      return new XWebhookHandler(
        process.env.X_CLIENT_SECRET ?? "",
        process.env.X_BEARER_TOKEN
      );
    case "LINKEDIN":
      return new LinkedInWebhookHandler(
        process.env.LINKEDIN_CLIENT_SECRET ?? "",
        process.env.LINKEDIN_CLIENT_ID ?? ""
      );
    case "TIKTOK":
      return new TikTokWebhookHandler(
        process.env.TIKTOK_CLIENT_SECRET ?? "",
        process.env.TIKTOK_CLIENT_KEY ?? ""
      );
    case "YOUTUBE":
      return new YouTubeWebhookHandler(
        process.env.YOUTUBE_CHANNEL_SECRET ?? "",
        process.env.YOUTUBE_CHANNEL_ID ?? ""
      );
    case "PINTEREST":
      return new PinterestWebhookHandler(
        process.env.PINTEREST_APP_SECRET ?? "",
        process.env.PINTEREST_APP_ID ?? ""
      );
    default:
      return null;
  }
}

/**
 * Process webhook payload for a provider
 */
export async function processWebhookPayload(
  provider: string,
  rawBody: string,
  headers: Record<string, string>
): Promise<NormalizedInboxEvent[]> {
  const handler = getWebhookHandler(provider);
  if (!handler) {
    throw new Error(`No webhook handler for provider: ${provider}`);
  }

  const verification = await handler.verifySignature(rawBody, headers);
  if (!verification.valid) {
    throw new Error(`Webhook signature verification failed: ${verification.error}`);
  }

  return handler.parseEvents(rawBody, headers);
}

/**
 * Map provider name to SocialProvider enum
 */
export function mapProviderToEnum(provider: string): "INSTAGRAM" | "FACEBOOK" | "LINKEDIN" | "X" | "TIKTOK" | "YOUTUBE" | "PINTEREST" | "THREADS" | "SNAPCHAT" | "REDDIT" | "TELEGRAM" {
  const map: Record<string, SocialProvider> = {
    "instagram": "INSTAGRAM",
    "facebook": "FACEBOOK",
    "linkedin": "LINKEDIN",
    "x": "X",
    "twitter": "X",
    "tiktok": "TIKTOK",
    "youtube": "YOUTUBE",
    "pinterest": "PINTEREST",
    "threads": "THREADS",
    "snapchat": "SNAPCHAT",
    "reddit": "REDDIT",
    "telegram": "TELEGRAM",
    "meta": "FACEBOOK", // Meta webhook covers both FB and IG
  };
  return map[provider.toLowerCase()] ?? "FACEBOOK";
}
