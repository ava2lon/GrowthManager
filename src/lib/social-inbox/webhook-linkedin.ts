import { BaseWebhookHandler, verifyLinkedInSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class LinkedInWebhookHandler extends BaseWebhookHandler {
  protected provider = "linkedin";
  
  constructor(
    private readonly clientSecret: string
  ) {
    super();
    this.secret = clientSecret;
  }

  verifySignature(rawBody: string, headers: Record<string, string>): WebhookVerificationResult {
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

    // LinkedIn sends events as an array
    const eventArray = Array.isArray(payload) ? payload : [payload];

    for (const event of eventArray) {
      const parsed = this.parseEvent(event);
      if (parsed) events.push(parsed);
    }

    return events;
  }

  private parseEvent(event: any): NormalizedInboxEvent | null {
    const eventType = event.eventType ?? event.type;
    const time = event.eventTime ? new Date(event.eventTime) : new Date();
    const providerEventId = event.eventId ?? event.id ?? `${eventType}_${time.getTime()}`;

    switch (eventType) {
      case "COMMENT_CREATED":
      case "comment.created":
        return this.parseCommentEvent(event, time, providerEventId);
      case "MENTION_CREATED":
      case "mention.created":
        return this.parseMentionEvent(event, time, providerEventId);
      case "MESSAGE_CREATED":
      case "message.created":
        return this.parseMessageEvent(event, time, providerEventId);
      case "REACTION_CREATED":
      case "reaction.created":
        return this.parseReactionEvent(event, time, providerEventId);
      default:
        return null;
    }
  }

  private parseCommentEvent(event: any, time: Date, providerEventId: string): NormalizedInboxEvent | null {
    const comment = event.comment ?? event;
    const providerItemId = comment.id;
    const providerConversationId = comment.parentCommentId ?? comment.ugcPostId;
    const providerPostId = comment.ugcPostId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin",
      "comment_created",
      providerItemId,
      comment.message?.text ?? comment.body?.text ?? "[Comment]",
      time,
      {
        providerConversationId,
        providerParentItemId: comment.parentCommentId,
        providerPostId,
        providerAuthorId: comment.author?.id ?? comment.actor,
        providerAuthorName: comment.author?.name ?? comment.authorName,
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
      metadata: { postId: providerPostId },
    };

    return this.createNormalizedEvent(
      providerItemId,
      "comment.created",
      comment.author?.id ?? "unknown",
      [item],
      [conversation],
      { event }
    );
  }

  private parseMentionEvent(event: any, time: Date, providerEventId: string): NormalizedInboxEvent | null {
    const mention = event.mention ?? event;
    const providerItemId = mention.id;
    const providerPostId = mention.postId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin",
      "mention_created",
      providerItemId,
      mention.text ?? mention.content ?? "[Mention]",
      time,
      {
        providerPostId,
        providerAuthorId: mention.author?.id,
        providerAuthorName: mention.author?.name,
        direction: "INBOUND",
        type: "MENTION",
        metadata: { mention },
      }
    );

    return this.createNormalizedEvent(
      providerItemId,
      "mention.created",
      mention.author?.id ?? "unknown",
      [item],
      [],
      { event }
    );
  }

  private parseMessageEvent(event: any, time: Date, providerEventId: string): NormalizedInboxEvent | null {
    const message = event.message ?? event;
    const providerItemId = message.id;
    const providerConversationId = message.conversationId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin",
      "message_created",
      providerItemId,
      message.body?.text ?? message.text ?? "[Message]",
      time,
      {
        providerConversationId,
        providerAuthorId: message.sender?.id,
        providerAuthorName: message.sender?.name,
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
      providerItemId,
      "message.received",
      message.sender?.id ?? "unknown",
      [item],
      [conversation],
      { event }
    );
  }

  private parseReactionEvent(event: any, time: Date, providerEventId: string): NormalizedInboxEvent | null {
    const reaction = event.reaction ?? event;
    const providerItemId = reaction.id;
    const providerPostId = reaction.postId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "linkedin",
      "reaction_created",
      providerItemId,
      `Reacted with ${reaction.type}: ${reaction.postText?.slice(0, 100) ?? "a post"}`,
      time,
      {
        providerPostId,
        providerAuthorId: reaction.actor?.id,
        providerAuthorName: reaction.actor?.name,
        direction: "INBOUND",
        type: "REACTION",
        metadata: { reaction },
      }
    );

    return this.createNormalizedEvent(
      providerItemId,
      "reaction.created",
      reaction.actor?.id ?? "unknown",
      [item],
      [],
      { event }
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
