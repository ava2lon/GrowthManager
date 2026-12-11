import { BaseWebhookHandler, verifyYouTubeSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class YouTubeWebhookHandler extends BaseWebhookHandler {
  protected provider = "youtube";
  protected secret = "";

  constructor(
    private readonly channelSecret: string,
    private readonly channelId: string
  ) {
    super();
    this.secret = channelSecret;
  }

  async verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult> {
    const signature = headers["x-hub-signature"] ?? headers["X-Hub-Signature"];
    return verifyYouTubeSignature(rawBody, signature, this.channelSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // YouTube PubSubHubbub sends feed entries
    if (payload.feed?.entry) {
      for (const entry of payload.feed.entry) {
        const parsed = this.parseEntry(entry);
        if (parsed) events.push(parsed);
      }
    }

    return events;
  }

  private parseEntry(entry: any): NormalizedInboxEvent | null {
    const time = new Date(entry.published || entry.updated || Date.now());
    const videoId = entry["yt:videoId"] || entry.id;
    const authorId = entry.author?.uri?.split("/").pop() || entry.author?.['yt:userId'];
    const authorName = entry.author?.name;
    const content = entry.content?._text || entry.summary?._text || "[Content]";

    let itemType: NormalizedInboxItem["type"] = "COMMENT";
    let normalizedType = "comment_created";

    if (entry["yt:action"] === "live_chat") {
      normalizedType = "live_chat_message";
      itemType = "LIVE_CHAT";
    }

    const providerItemId = entry.id ?? `${videoId}_${time.getTime()}`;
    const providerConversationId = videoId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "youtube",
      normalizedType,
      providerItemId,
      content,
      time,
      {
        providerConversationId,
        providerPostId: videoId,
        providerAuthorId: authorId,
        providerAuthorName: authorName,
        direction: "INBOUND",
        type: itemType,
        metadata: { entry },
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
      authorId ?? "unknown",
      [item],
      [conversation],
      { entry }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      comment_created: "COMMENT",
      live_chat_message: "LIVE_CHAT",
    };
    return map[rawType] ?? "COMMENT";
  }
}
