import { BaseWebhookHandler, verifyPinterestSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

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
    const boardId = event.board_id;
    const pinId = event.pin_id;
    const userId = event.user_id;

    let itemType: NormalizedInboxItem["type"] = "COMMENT";
    let normalizedType = "comment_created";

    if (eventType === "pin.comment.created") {
      normalizedType = "comment_created";
      itemType = "COMMENT";
    } else if (eventType === "message.created") {
      normalizedType = "message_created";
      itemType = "MESSAGE";
    }

    const providerItemId = event.id ?? `${pinId}_${time.getTime()}`;
    const providerConversationId = pinId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "pinterest",
      normalizedType,
      providerItemId,
      event.comment?.text ?? event.message?.text ?? "[Content]",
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
