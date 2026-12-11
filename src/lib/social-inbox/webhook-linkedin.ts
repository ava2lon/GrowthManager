import { BaseWebhookHandler, verifyLinkedInSignature } from "./webhook-base";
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


export class LinkedInWebhookHandler extends BaseWebhookHandler {
  protected provider = "linkedin";
  protected secret = "";

  constructor(
    private readonly clientSecret: string,
    private readonly clientId: string
  ) {
    super();
    this.secret = clientSecret;
  }

  async verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult> {
    const signature = headers["x-li-signature"] ?? headers["X-Li-Signature"];
    return verifyLinkedInSignature(rawBody, signature, this.clientSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(rawBody) as unknown);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // LinkedIn sends events in a specific format
    if (Array.isArray(payload.elements)) {
      for (const element of asRecords(payload.elements)) {
        const event = this.parseElement(element);
        if (event) events.push(event);
      }
    }

    return events;
  }

  private parseElement(element: JsonRecord): NormalizedInboxEvent | null {
    const eventType = asString(element.$type).split(".").pop()?.toLowerCase();
    const createdAt = element.createdAt;
    const time = new Date(typeof createdAt === "number" || typeof createdAt === "string" ? createdAt : Date.now());
    const actor = asRecord(element.actor);
    const authorId = asString(actor.id);
    const authorName = asString(actor.name);

    let itemType: NormalizedInboxItem["type"] = "COMMENT";
    let normalizedType = "comment_created";

    if (eventType === "mention") {
      normalizedType = "mention_created";
      itemType = "MENTION";
    } else if (eventType === "message") {
      normalizedType = "message_created";
      itemType = "MESSAGE";
    } else if (eventType === "reaction") {
      normalizedType = "reaction_created";
      itemType = "REACTION";
    }

    const providerItemId = asString(element.id, `${authorId}_${time.getTime()}`);
    const providerConversationId = asString(element.conversationId) || asString(element.parentId) || asString(element.ugcPostId) || providerItemId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin",
      normalizedType,
      providerItemId,
      asString(asRecord(element.message).text) || asString(element.commentary) || asString(element.text) || "[Content]",
      time,
      {
        providerConversationId,
        providerParentItemId: asString(element.parentId) || undefined,
        providerPostId: asString(element.ugcPostId) || undefined,
        providerAuthorId: authorId,
        providerAuthorName: authorName,
        direction: "INBOUND",
        type: itemType,
        metadata: { element },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId: providerConversationId ?? providerItemId,
      participantCount: 1,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { elementType: asString(element.$type) },
    };

    return this.createNormalizedEvent(
      providerItemId,
      normalizedType,
      authorId ?? "unknown",
      [item],
      [conversation],
      { element }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      comment_created: "COMMENT",
      mention_created: "MENTION",
      message_created: "MESSAGE",
      reaction_created: "REACTION",
    };
    return map[rawType] ?? "COMMENT";
  }
}
