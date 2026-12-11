import { BaseWebhookHandler, verifyXSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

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
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // Handle direct message events
    if (payload.direct_message_events) {
      for (const dmEvent of payload.direct_message_events) {
        const event = this.parseDirectMessageEvent(dmEvent);
        if (event) events.push(event);
      }
    }

    // Handle tweet events (mentions, replies, etc.)
    if (payload.tweet_create_events) {
      for (const tweetEvent of payload.tweet_create_events) {
        const event = this.parseTweetEvent(tweetEvent);
        if (event) events.push(event);
      }
    }

    // Handle like events
    if (payload.favorite_events) {
      for (const likeEvent of payload.favorite_events) {
        const event = this.parseLikeEvent(likeEvent);
        if (event) events.push(event);
      }
    }

    return events;
  }

  private parseDirectMessageEvent(dmEvent: any): NormalizedInboxEvent | null {
    const message = dmEvent.message_create;
    const senderId = message.sender_id;
    const recipientId = message.target.recipient_id;
    const messageData = message.message_data;
    const time = new Date(parseInt(dmEvent.created_timestamp, 10) || Date.now());

    // Only process inbound messages (not from our own account)
    if (senderId === recipientId) return null;

    const providerConversationId = dmEvent.conversation_id ?? senderId;
    const providerItemId = messageData.id ?? `${senderId}_${time.getTime()}`;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      "direct_message",
      providerItemId,
      messageData.text ?? "[Media]",
      time,
      {
        providerConversationId,
        providerAuthorId: senderId,
        providerAuthorName: messageData.sender?.name,
        providerAuthorHandle: messageData.sender?.screen_name,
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
      metadata: { conversationId: dmEvent.conversation_id },
    };

    return this.createNormalizedEvent(
      providerItemId,
      "message.received",
      recipientId, // Our account that received the message
      [item],
      [conversation],
      { dmEvent }
    );
  }

  private parseTweetEvent(tweetEvent: any): NormalizedInboxEvent | null {
    const time = new Date(tweetEvent.created_at);
    const tweetId = tweetEvent.id_str;
    const authorId = tweetEvent.user?.id_str;
    const authorName = tweetEvent.user?.name;
    const authorHandle = tweetEvent.user?.screen_name;

    // Determine event type
    let eventType = "tweet_create";
    let itemType: NormalizedInboxItem["type"] = "MENTION";

    if (tweetEvent.in_reply_to_status_id_str) {
      eventType = "reply";
      itemType = "COMMENT";
    } else if (tweetEvent.retweeted_status) {
      eventType = "retweet";
      itemType = "REACTION";
    } else if (tweetEvent.quoted_status) {
      eventType = "quote_tweet";
      itemType = "MENTION";
    } else if (tweetEvent.entities?.user_mentions?.some((m: any) => m.id_str === tweetEvent.user?.id_str)) {
      eventType = "mention";
      itemType = "MENTION";
    }

    const providerConversationId = tweetEvent.conversation_id_str ?? tweetEvent.in_reply_to_status_id_str ?? tweetId;
    const providerItemId = tweetId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      eventType,
      providerItemId,
      tweetEvent.text ?? tweetEvent.full_text ?? "[Content]",
      time,
      {
        providerConversationId,
        providerParentItemId: tweetEvent.in_reply_to_status_id_str,
        providerPostId: tweetEvent.retweeted_status?.id_str ?? tweetEvent.quoted_status?.id_str ?? tweetId,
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

  private parseLikeEvent(likeEvent: any): NormalizedInboxEvent | null {
    const time = new Date(likeEvent.created_at);
    const tweetId = likeEvent.tweet_id_str;
    const likerId = likeEvent.user?.id_str;
    const likerName = likeEvent.user?.name;

    const providerItemId = `${tweetId}_like_${likerId}`;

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
