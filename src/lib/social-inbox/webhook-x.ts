import { BaseWebhookHandler, verifyXSignature } from "./webhook-base";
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
function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}


export class XWebhookHandler extends BaseWebhookHandler {
  protected provider = "x";
  protected secret = "";

  constructor(
    private readonly consumerSecret: string,
    private readonly bearerToken?: string
  ) {
    super();
    this.secret = consumerSecret;
  }

  async verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult> {
    const signature = headers["x-twitter-webhooks-signature"] ?? headers["X-Twitter-Webhooks-Signature"];
    return verifyXSignature(rawBody, signature, this.consumerSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(rawBody) as unknown);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // Handle direct message events
    if (Array.isArray(payload.direct_message_events)) {
      for (const dmEvent of asRecords(payload.direct_message_events)) {
        const event = this.parseDirectMessageEvent(dmEvent);
        if (event) events.push(event);
      }
    }

    // Handle tweet events (mentions, replies, etc.)
    if (Array.isArray(payload.tweet_create_events)) {
      for (const tweetEvent of asRecords(payload.tweet_create_events)) {
        const event = this.parseTweetEvent(tweetEvent);
        if (event) events.push(event);
      }
    }

    // Handle like events
    if (Array.isArray(payload.favorite_events)) {
      for (const likeEvent of asRecords(payload.favorite_events)) {
        const event = this.parseLikeEvent(likeEvent);
        if (event) events.push(event);
      }
    }

    return events;
  }

  private parseDirectMessageEvent(dmEvent: JsonRecord): NormalizedInboxEvent | null {
    const message = asRecord(dmEvent.message_create);
    const target = asRecord(message.target);
    const messageData = asRecord(message.message_data);
    const sender = asRecord(messageData.sender);
    const senderId = asString(message.sender_id);
    const recipientId = asString(target.recipient_id);
    const time = new Date(Number(asString(dmEvent.created_timestamp)) || Date.now());

    // Only process inbound messages (not from our own account)
    if (senderId === recipientId) return null;

    const providerConversationId = asString(dmEvent.conversation_id, senderId);
    const providerItemId = asString(messageData.id, `${senderId}_${time.getTime()}`);

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      "direct_message",
      providerItemId,
      asString(messageData.text, "[Media]"),
      time,
      {
        providerConversationId,
        providerAuthorId: senderId,
        providerAuthorName: asOptionalString(sender.name),
        providerAuthorHandle: asOptionalString(sender.screen_name),
        direction: "INBOUND",
        type: "MESSAGE",
        metadata: { messageData, dmEvent },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { conversationId: asOptionalString(dmEvent.conversation_id) },
    };

    return this.createNormalizedEvent(
      providerItemId,
      "message.received",
      recipientId || "unknown", // Our account that received the message
      [item],
      [conversation],
      { dmEvent }
    );
  }

  private parseTweetEvent(tweetEvent: JsonRecord): NormalizedInboxEvent | null {
    const time = new Date(asString(tweetEvent.created_at) || Date.now());
    const tweetId = asString(tweetEvent.id_str);
    const user = asRecord(tweetEvent.user);
    const authorId = asOptionalString(user.id_str);
    const authorName = asOptionalString(user.name);
    const authorHandle = asOptionalString(user.screen_name);
    const entities = asRecord(tweetEvent.entities);
    const retweetedStatus = asRecord(tweetEvent.retweeted_status);
    const quotedStatus = asRecord(tweetEvent.quoted_status);

    // Determine event type
    let eventType = "tweet_create";
    let itemType: NormalizedInboxItem["type"] = "MENTION";

    if (tweetEvent.in_reply_to_status_id_str) {
      eventType = "reply";
      itemType = "COMMENT";
    } else if (Object.keys(retweetedStatus).length > 0) {
      eventType = "retweet";
      itemType = "REACTION";
    } else if (Object.keys(quotedStatus).length > 0) {
      eventType = "quote_tweet";
      itemType = "MENTION";
    } else if (asRecords(entities.user_mentions).some((mention) => asString(mention.id_str) === asString(user.id_str))) {
      eventType = "mention";
      itemType = "MENTION";
    }

    const providerConversationId = asString(tweetEvent.conversation_id_str) || asString(tweetEvent.in_reply_to_status_id_str) || tweetId;
    const providerItemId = tweetId || `${asString(authorId)}_${time.getTime()}`;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      eventType,
      providerItemId,
      asString(tweetEvent.text) || asString(tweetEvent.full_text) || "[Content]",
      time,
      {
        providerConversationId,
        providerParentItemId: asOptionalString(tweetEvent.in_reply_to_status_id_str),
        providerPostId: asOptionalString(retweetedStatus.id_str) ?? asOptionalString(quotedStatus.id_str) ?? tweetId,
        providerAuthorId: authorId,
        providerAuthorName: authorName,
        providerAuthorHandle: authorHandle,
        direction: "INBOUND",
        type: itemType,
        metadata: { tweet: tweetEvent },
      }
    );

    return this.createNormalizedEvent(
      providerItemId,
      eventType,
      authorId ?? "unknown",
      [item],
      [],
      { tweet: tweetEvent }
    );
  }

  private parseLikeEvent(likeEvent: JsonRecord): NormalizedInboxEvent | null {
    const time = new Date(asString(likeEvent.created_at) || Date.now());
    const tweetId = asString(likeEvent.tweet_id_str);
    const liker = asRecord(likeEvent.user);
    const likerId = asOptionalString(liker.id_str);
    const likerName = asOptionalString(liker.name);

    const providerItemId = `${tweetId}_like_${likerId ?? "unknown"}`;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      "like",
      providerItemId,
      "[Like]",
      time,
      {
        providerPostId: tweetId,
        providerAuthorId: likerId,
        providerAuthorName: likerName,
        direction: "INBOUND",
        type: "REACTION",
        metadata: { like: likeEvent },
      }
    );

    return this.createNormalizedEvent(
      providerItemId,
      "like.created",
      likerId ?? "unknown",
      [item],
      [],
      { like: likeEvent }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      tweet_create: "MENTION",
      reply: "COMMENT",
      retweet: "REACTION",
      quote_tweet: "MENTION",
      direct_message: "MESSAGE",
      like: "REACTION",
      mention: "MENTION",
    };
    return map[rawType] ?? "COMMENT";
  }
}
