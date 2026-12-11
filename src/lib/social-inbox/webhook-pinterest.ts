import { BaseWebhookHandler, verifyPinterestSignature } from "./webhook-base";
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


export class PinterestWebhookHandler extends BaseWebhookHandler {
  protected provider = "pinterest";
  protected secret = "";

  constructor(
    private readonly appSecret: string,
    private readonly appId: string
  ) {
    super();
    this.secret = appSecret;
  }

  async verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult> {
    const signature = headers["x-pinterest-signature"] ?? headers["X-Pinterest-Signature"];
    return verifyPinterestSignature(rawBody, signature, this.appSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(rawBody) as unknown);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    if (Array.isArray(payload.events)) {
      for (const event of asRecords(payload.events)) {
        const parsed = this.parseEvent(event);
        if (parsed) events.push(parsed);
      }
    }

    return events;
  }

  private parseEvent(event: JsonRecord): NormalizedInboxEvent | null {
    const eventType = asString(event.event_type);
    const timestamp = typeof event.timestamp === "number" ? event.timestamp : Number(asString(event.timestamp));
    const time = new Date((timestamp || Date.now() / 1000) * 1000);
    const boardId = asString(event.board_id);
    const pinId = asString(event.pin_id);
    const userId = asString(event.user_id);

    let itemType: NormalizedInboxItem["type"] = "COMMENT";
    let normalizedType = "comment_created";

    if (eventType === "pin.comment.created") {
      normalizedType = "comment_created";
      itemType = "COMMENT";
    } else if (eventType === "message.created") {
      normalizedType = "message_created";
      itemType = "MESSAGE";
    }

    const providerItemId = asString(event.id, `${pinId}_${time.getTime()}`);
    const providerConversationId = pinId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "pinterest",
      normalizedType,
      providerItemId,
      asString(asRecord(event.comment).text) || asString(asRecord(event.message).text) || "[Content]",
      time,
      {
        providerConversationId,
        providerPostId: pinId,
        providerAuthorId: userId,
        direction: "INBOUND",
        type: itemType,
        metadata: { event, boardId },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 1,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { boardId, pinId },
    };

    return this.createNormalizedEvent(
      providerItemId,
      normalizedType,
      userId ?? "unknown",
      [item],
      [conversation],
      { event }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      comment_created: "COMMENT",
      message_created: "MESSAGE",
    };
    return map[rawType] ?? "COMMENT";
  }
}
