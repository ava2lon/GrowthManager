import { BaseWebhookHandler, verifyLinkedInSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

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
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // LinkedIn sends events in a specific format
    if (payload.elements) {
      for (const element of payload.elements) {
        const event = this.parseElement(element);
        if (event) events.push(event);
      }
    }

    return events;
  }

  private parseElement(element: any): NormalizedInboxEvent | null {
    const eventType = element.$type?.split(".").pop()?.toLowerCase();
    const time = new Date(element.createdAt || Date.now());
    const authorId = element.actor?.id;
    const authorName = element.actor?.name;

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

    const providerItemId = element.id ?? `${authorId}_${time.getTime()}`;
    const providerConversationId = element.conversationId ?? element.parentId ?? element.ugcPostId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin",
      normalizedType,
      providerItemId,
      element.message?.text ?? element.commentary ?? element.text ?? "[Content]",
      time,
      {
        providerConversationId,
        providerParentItemId: element.parentId,
        providerPostId: element.ugcPostId,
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
      metadata: { elementType: element.$type },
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
