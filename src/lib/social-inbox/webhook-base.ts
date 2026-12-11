import { createHmac, timingSafeEqual } from "node:crypto";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, ProviderWebhookHandler, WebhookVerificationResult } from "./types";

export abstract class BaseWebhookHandler implements ProviderWebhookHandler {
  protected abstract secret: string;
  protected abstract provider: string;

  abstract verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult>;
  abstract parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[];

  getEventType(event: NormalizedInboxEvent): string {
    return event.eventType;
  }

  protected createNormalizedEvent(
    providerEventId: string,
    eventType: string,
    socialAccountId: string,
    items: NormalizedInboxItem[],
    conversations: NormalizedConversation[] = [],
    rawPayload: Record<string, unknown>
  ): NormalizedInboxEvent {
    return {
      providerEventId,
      providerDeliveryId: undefined,
      eventType,
      socialAccountId,
      items,
      conversations,
      rawPayload,
    };
  }

  protected normalizeItem(
    provider: string,
    rawType: string,
    providerItemId: string,
    content: string,
    providerCreatedAt: Date,
    options: Partial<NormalizedInboxItem> = {}
  ): NormalizedInboxItem {
    return {
      providerItemId,
      providerConversationId: options.providerConversationId,
      providerParentItemId: options.providerParentItemId,
      providerPostId: options.providerPostId,
      providerAuthorId: options.providerAuthorId,
      providerAuthorName: options.providerAuthorName,
      providerAuthorHandle: options.providerAuthorHandle,
      providerAuthorImage: options.providerAuthorImage,
      type: options.type ?? this.mapItemType(provider, rawType),
      content,
      mediaUrls: options.mediaUrls ?? [],
      metadata: options.metadata ?? {},
      providerCreatedAt,
      providerUpdatedAt: options.providerUpdatedAt,
      direction: options.direction ?? "INBOUND",
    };
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    // Default mapping - override in subclasses
    return "COMMENT";
  }
}

/**
 * HMAC-SHA256 signature verification (used by Meta, X, TikTok, etc.)
 */
export async function verifyHmacSha256(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
  options: {
    timestampHeader?: string; // Header name containing timestamp (e.g., "x-hub-signature-256" uses t=)
    signaturePrefix?: string; // Prefix to strip (e.g., "sha256=")
    maxClockSkewSeconds?: number;
  } = {}
): Promise<WebhookVerificationResult> {
  if (!signatureHeader) {
    return { valid: false, error: "Missing signature header" };
  }

  const { timestampHeader, signaturePrefix = "", maxClockSkewSeconds = 300 } = options;

  // Parse signature header (format varies by provider)
  let timestamp: string | undefined;
  let signature = "";

  if (timestampHeader && signatureHeader.includes(",")) {
    // Format: t=timestamp,sha256=signature
    const parts = signatureHeader.split(",");
    for (const part of parts) {
      if (part.startsWith("t=")) timestamp = part.slice(2);
      else if (part.startsWith("sha256=") || part.startsWith("v1,")) signature = part.replace(/^(sha256=|v1,)/, "");
    }
  } else {
    signature = signatureHeader.replace(signaturePrefix, "");
  }

  if (!signature) {
    return { valid: false, error: "Invalid signature format" };
  }

  // Verify timestamp if present
  if (timestamp) {
    const ts = parseInt(timestamp, 10);
    if (isNaN(ts)) {
      return { valid: false, error: "Invalid timestamp" };
    }
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - ts) > maxClockSkewSeconds) {
      return { valid: false, error: "Timestamp skew exceeded" };
    }
    // For timestamp-based signatures, the signed payload is typically "timestamp.body"
    const signedPayload = `${timestamp}.${rawBody}`;
    const expected = createHmac("sha256", secret).update(signedPayload).digest("hex");
    if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) {
      return { valid: false, error: "Signature mismatch" };
    }
    return { valid: true };
  }

  // Simple HMAC of body
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) {
    return { valid: false, error: "Signature mismatch" };
  }

  return { valid: true };
}

/**
 * Verify X (Twitter) webhook signature
 */
export async function verifyXSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<WebhookVerificationResult> {
  return verifyHmacSha256(rawBody, signatureHeader, secret, {
    signaturePrefix: "sha256=",
    timestampHeader: "x-twitter-webhooks-signature",
  });
}

/**
 * Verify Meta (Facebook/Instagram) webhook signature
 */
export async function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<WebhookVerificationResult> {
  return verifyHmacSha256(rawBody, signatureHeader, secret, {
    signaturePrefix: "sha256=",
    timestampHeader: "x-hub-signature-256",
  });
}

/**
 * Verify TikTok webhook signature
 */
export async function verifyTikTokSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<WebhookVerificationResult> {
  // TikTok uses: t=timestamp,s=signature
  return verifyHmacSha256(rawBody, signatureHeader, secret, {
    timestampHeader: "tiktok-signature",
    maxClockSkewSeconds: 300,
  });
}

/**
 * Verify LinkedIn webhook signature (uses SHA256 with client secret)
 */
export async function verifyLinkedInSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<WebhookVerificationResult> {
  return verifyHmacSha256(rawBody, signatureHeader, secret, {
    signaturePrefix: "sha256=",
  });
}

/**
 * Verify Pinterest webhook signature
 */
export async function verifyPinterestSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<WebhookVerificationResult> {
  return verifyHmacSha256(rawBody, signatureHeader, secret, {
    signaturePrefix: "sha256=",
  });
}

/**
 * Verify YouTube webhook signature (uses HMAC-SHA256 with channel secret)
 */
export async function verifyYouTubeSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<WebhookVerificationResult> {
  return verifyHmacSha256(rawBody, signatureHeader, secret, {
    signaturePrefix: "sha256=",
  });
}
