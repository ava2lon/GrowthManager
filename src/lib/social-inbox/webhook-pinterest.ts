import { BaseWebhookHandler, verifyPinterestSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class PinterestWebhookHandler extends BaseWebhookHandler {
  protected provider = "pinterest";
  
  constructor(
    private readonly appSecret: string
  ) {
    super();
    this.secret = appSecret;
  }

  verifySignature(rawBody: string, headers: Record<string, string>): WebhookVerificationResult {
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

    // Pinterest sends events as an array
    const eventArray = Array.isArray(payload) ? payload : [payload];

    for (const event of eventArray) {
      const parsed = this.parseEvent(event);
      if (parsed) events.push(parsed);
    }

    return events;
  }

  private parseEvent(event: any): NormalizedInboxEvent | null {
    const eventType = event.event;
    const time = event.timestamp ? new Date(event.timestamp) : new Date();
    const providerEventId = event.event_id ?? `${eventType}_${time.getTime()}`;

    switch (eventType) {
      case "comment.created":
        return this.parseCommentEvent(event, time, providerEventId);
      case "message.created":
        return this.parseMessageEvent(event, time, providerEventId);
      case "pin.created":
        // Pin creation is not an inbox item
        return null;
      default:
        return null;
    }
  }

  private parseCommentEvent(event: any, time: Date, providerEventId: string): NormalizedInboxEvent | null {
    const comment = event.data?.comment ?? event.comment;
    if (!comment) return null;

    const providerItemId = comment.id;
    const providerConversationId = comment.parent_comment_id ?? comment.pin_id;
    const providerPostId = comment.pin_id;

    const item: NormalizedInboxItem = this.normalizeItem(
      "pinterest",
      "comment_created",
      providerItemId,
      comment.text ?? "[Comment]",
      time,
      {
        providerConversationId,
        providerParentItemId: comment.parent_comment_id,
        providerPostId,
        providerAuthorId: comment.user?.id,
        providerAuthorName: comment.user?.username,
        providerAuthorHandle: comment.user?.username,
        direction: "INBOUND",
        type: "COMMENT",
        metadata: { comment },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId: providerConversationId!,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { pinId: providerPostId },
    };

    return this.createNormalizedEvent(
      providerEventId,
      "comment.created",
      comment.user?.id ?? "unknown",
      [item],
      [conversation],
      { event }
    );
  }

  private parseMessageEvent(event: any, time: Date, providerEventId: string): NormalizedInboxEvent | null {
    const message = event.data?.message ?? event.message;
    if (!message) return null;

    const providerItemId = message.id;
    const providerConversationId = message.conversation_id;

    const item: NormalizedInboxItem = this.normalizeItem(
      "pinterest",
      "message_created",
      providerItemId,
      message.text ?? "[Message]",
      time,
      {
        providerConversationId,
        providerAuthorId: message.sender?.id,
        providerAuthorName: message.sender?.username,
        direction: "INBOUND",
        type: "MESSAGE",
        metadata: { message },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId: providerConversationId!,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { conversationId: providerConversationId },
    };

    return this.createNormalizedEvent(
      providerEventId,
      "message.received",
      message.sender?.id ?? "unknown",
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
