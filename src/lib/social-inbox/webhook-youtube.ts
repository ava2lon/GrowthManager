import { BaseWebhookHandler, verifyYouTubeSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

type JsonRecord = Record<string, unknown>;
function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
}
function asRecords(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.filter((item): item is JsonRecord => item !== null && typeof item === "object" && !Array.isArray(item)) : [];
}
function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;
}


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
    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(rawBody) as unknown);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // YouTube PubSubHubbub sends feed entries
    const feed = asRecord(payload.feed);
    if (Array.isArray(feed.entry)) {
      for (const entry of asRecords(feed.entry)) {
        const parsed = this.parseEntry(entry);
        if (parsed) events.push(parsed);
      }
    }

    return events;
  }

  private parseEntry(entry: JsonRecord): NormalizedInboxEvent | null {
    const time = new Date(asString(entry.published) || asString(entry.updated) || Date.now());
    const videoId = asString(entry["yt:videoId"]) || asString(entry.id);
    const author = asRecord(entry.author);
    const authorUri = asString(author.uri);
    const authorId = authorUri.split("/").pop() || asString(author["yt:userId"]);
    const authorName = asString(author.name);
    const content = asString(asRecord(entry.content)._text) || asString(asRecord(entry.summary)._text) || "[Content]";

    let itemType: NormalizedInboxItem["type"] = "COMMENT";
    let normalizedType = "comment_created";

    if (entry["yt:action"] === "live_chat") {
      normalizedType = "live_chat_message";
      itemType = "LIVE_CHAT";
    }

    const providerItemId = asString(entry.id, `${videoId}_${time.getTime()}`);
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
