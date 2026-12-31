import { BaseWebhookHandler, verifyLinkedInSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readDate(value: unknown): Date {
  return typeof value === "string" || typeof value === "number" ? new Date(value) : new Date();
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

  parseEvents(rawBody: string, _headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    if (!isRecord(payload)) return [];
    const elements: unknown[] = Array.isArray(payload.elements) ? payload.elements : [];
    const events: NormalizedInboxEvent[] = [];
    for (const element of elements) {
      const event = this.parseElement(element);
      if (event) events.push(event);
    }
    return events;
  }

  private parseElement(value: unknown): NormalizedInboxEvent | null {
    if (!isRecord(value)) return null;
    const element = value;
    const eventType = readString(element.$type)?.split(".").pop()?.toLowerCase();
    const time = readDate(element.createdAt);
    const actor = isRecord(element.actor) ? element.actor : {};
    const authorId = readString(actor.id);
    const authorName = readString(actor.name);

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

    const providerItemId = readString(element.id) ?? `${authorId ?? "unknown"}_${time.getTime()}`;
    const providerConversationId = readString(element.conversationId) ?? readString(element.parentId) ?? readString(element.ugcPostId);
    const message = isRecord(element.message) ? element.message : {};
    const content = readString(message.text) ?? readString(element.commentary) ?? readString(element.text) ?? "[Content]";
    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin", normalizedType, providerItemId, content, time, {
        providerConversationId,
        providerParentItemId: readString(element.parentId),
        providerPostId: readString(element.ugcPostId),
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
      metadata: { elementType: readString(element.$type) },
    };
    return this.createNormalizedEvent(providerItemId, normalizedType, authorId ?? "unknown", [item], [conversation], { element });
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
