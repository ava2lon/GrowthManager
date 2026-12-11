import { BaseWebhookHandler, verifyTikTokSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class TikTokWebhookHandler extends BaseWebhookHandler {
  protected provider = "tiktok";
  protected secret = "";

  constructor(
    private readonly clientSecret: string,
    private readonly clientKey: string
  ) {
    super();
    this.secret = clientSecret;
  }

  async verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult> {
    const signature = headers["tiktok-signature"] ?? headers["TikTok-Signature"];
    return verifyTikTokSignature(rawBody, signature, this.clientSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    if (payload.events) {
      for (const event of payload.events) {
        const parsed = this.parseEvent(event);
        if (parsed) events.push(parsed);
      }
    }

    return events;
  }

  private parseEvent(event: any): NormalizedInboxEvent | null {
    const eventType = event.event_type;
    const time = new Date(event.timestamp * 1000 || Date.now());
    const videoId = event.video_id;
    const userId = event.user_id;
    const authorId = event.author_id;
    const authorName = event.author_name;

    let itemType: NormalizedInboxItem["type"] = "COMMENT";
    let normalizedType = "comment_create";

    if (eventType === "comment_create") {
      normalizedType = "comment_create";
      itemType = "COMMENT";
    } else if (eventType === "mention_create") {
      normalizedType = "mention_create";
      itemType = "MENTION";
    } else if (eventType === "message_create") {
      normalizedType = "message_create";
      itemType = "MESSAGE";
    } else if (eventType === "like_create") {
      normalizedType = "like_create";
      itemType = "REACTION";
    }

    const providerItemId = event.id ?? `${videoId}_${time.getTime()}`;
    const providerConversationId = videoId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "tiktok",
      normalizedType,
      providerItemId,
      event.comment_text ?? event.message_text ?? "[Content]",
      time,
      {
        providerConversationId,
        providerPostId: videoId,
        providerAuthorId: authorId,
        providerAuthorName: authorName,
        direction: "INBOUND",
        type: itemType,
        metadata: { event, videoId, userId },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 1,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { videoId },
    };

    return this.createNormalizedEvent(
      providerItemId,
      normalizedType,
      userId ?? authorId ?? "unknown",
      [item],
      [conversation],
      { event }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      comment_create: "COMMENT",
      mention_create: "MENTION",
      message_create: "MESSAGE",
      like_create: "REACTION",
    };
    return map[rawType] ?? "COMMENT";
  }
}
