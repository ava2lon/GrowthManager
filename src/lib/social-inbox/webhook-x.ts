import { BaseWebhookHandler, verifyXSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class XWebhookHandler extends BaseWebhookHandler {
  protected provider = "x";
  
  constructor(
    private readonly consumerSecret: string,
    private readonly bearerToken?: string
  ) {
    super();
    this.secret = consumerSecret;
  }

  verifySignature(rawBody: string, headers: Record<string, string>): WebhookVerificationResult {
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

    // Handle different event types from X Account Activity API
    // Tweet create events (for mentions, replies)
    if (payload.tweet_create_events) {
      for (const tweet of payload.tweet_create_events) {
        const event = this.parseTweetEvent(tweet);
        if (event) events.push(event);
      }
    }

    // Direct message events
    if (payload.direct_message_events) {
      for (const dm of payload.direct_message_events) {
        const event = this.parseDirectMessageEvent(dm);
        if (event) events.push(event);
      }
    }

    // Favorite (like) events
    if (payload.favorite_events) {
      for (const fav of payload.favorite_events) {
        const event = this.parseFavoriteEvent(fav);
        if (event) events.push(event);
      }
    }

    // Retweet events
    if (payload.retweet_events) {
      for (const rt of payload.retweet_events) {
        const event = this.parseRetweetEvent(rt);
        if (event) events.push(event);
      }
    }

    // Follow events
    if (payload.follow_events) {
      for (const follow of payload.follow_events) {
        // Follow events are not typically inbox items
      }
    }

    return events;
  }

  private parseTweetEvent(tweet: any): NormalizedInboxEvent | null {
    // Check if this is a mention, reply, or quote tweet of our account
    const isMention = tweet.entities?.user_mentions?.some((m: any) => m.screen_name === "our_account") ?? false;
    const isReply = !!tweet.in_reply_to_status_id_str;
    const isQuote = !!tweet.is_quote_status && tweet.quoted_status_id_str;

    if (!isMention && !isReply && !isQuote) {
      // Not relevant to our inbox unless it's from an account we monitor
      return null;
    }

    const providerItemId = tweet.id_str;
    const providerConversationId = tweet.conversation_id_str ?? tweet.id_str;
    const providerPostId = tweet.in_reply_to_status_id_str ?? tweet.quoted_status_id_str ?? tweet.id_str;
    const time = new Date(tweet.created_at);

    let type: NormalizedInboxItem["type"] = "MENTION";
    if (isReply) type = "COMMENT";
    else if (isQuote) type = "MENTION";

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      type === "COMMENT" ? "reply" : "mention",
      providerItemId,
      tweet.full_text ?? tweet.text ?? "[Tweet]",
      time,
      {
        providerConversationId,
        providerParentItemId: tweet.in_reply_to_status_id_str,
        providerPostId,
        providerAuthorId: tweet.user?.id_str,
        providerAuthorName: tweet.user?.name,
        providerAuthorHandle: tweet.user?.screen_name,
        providerAuthorImage: tweet.user?.profile_image_url_https,
        direction: "INBOUND",
        type,
        metadata: { tweet },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { tweetId: tweet.id_str },
    };

    return this.createNormalizedEvent(
      providerItemId,
      type === "COMMENT" ? "tweet.reply" : "tweet.mention",
      tweet.user?.id_str ?? "unknown", // Will be resolved to socialAccountId
      [item],
      [conversation],
      { tweet }
    );
  }

  private parseDirectMessageEvent(dm: any): NormalizedInboxEvent | null {
    const message = dm.message_create;
    const senderId = message.sender_id;
    const recipientId = message.target.recipient_id;
    const text = message.message_data?.text ?? "[Media]";
    const time = new Date(parseInt(dm.created_timestamp, 10));
    const providerItemId = dm.id;
    const providerConversationId = dm.conversation_id ?? senderId;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      "direct_message",
      providerItemId,
      text,
      time,
      {
        providerConversationId,
        providerAuthorId: senderId,
        direction: "INBOUND",
        type: "MESSAGE",
        metadata: { dm },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { conversationId: dm.conversation_id },
    };

    return this.createNormalizedEvent(
      providerItemId,
      "direct_message.received",
      recipientId, // Our account
      [item],
      [conversation],
      { dm }
    );
  }

  private parseFavoriteEvent(fav: any): NormalizedInboxEvent | null {
    // Like events - could be tracked on the parent tweet
    const tweetId = fav.favorited_status?.id_str;
    if (!tweetId) return null;

    const time = new Date(fav.created_at);
    const providerItemId = `like_${fav.user?.id_str}_${tweetId}_${time.getTime()}`;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      "like",
      providerItemId,
      `Liked: ${fav.favorited_status?.text?.slice(0, 100) ?? "a tweet"}`,
      time,
      {
        providerPostId: tweetId,
        providerAuthorId: fav.user?.id_str,
        providerAuthorName: fav.user?.name,
        providerAuthorHandle: fav.user?.screen_name,
        direction: "INBOUND",
        type: "REACTION",
        metadata: { favorite: fav },
      }
    );

    return this.createNormalizedEvent(
      providerItemId,
      "tweet.liked",
      fav.user?.id_str ?? "unknown",
      [item],
      [],
      { favorite: fav }
    );
  }

  private parseRetweetEvent(rt: any): NormalizedInboxEvent | null {
    const tweetId = rt.retweeted_status?.id_str;
    if (!tweetId) return null;

    const time = new Date(rt.created_at);
    const providerItemId = `retweet_${rt.user?.id_str}_${tweetId}_${time.getTime()}`;

    const item: NormalizedInboxItem = this.normalizeItem(
      "x",
      "retweet",
      providerItemId,
      `Retweeted: ${rt.retweeted_status?.text?.slice(0, 100) ?? "a tweet"}`,
      time,
      {
        providerPostId: tweetId,
        providerAuthorId: rt.user?.id_str,
        providerAuthorName: rt.user?.name,
        providerAuthorHandle: rt.user?.screen_name,
        direction: "INBOUND",
        type: "REACTION",
        metadata: { retweet: rt },
      }
    );

    return this.createNormalizedEvent(
      providerItemId,
      "tweet.retweeted",
      rt.user?.id_str ?? "unknown",
      [item],
      [],
      { retweet: rt }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      reply: "COMMENT",
      mention: "MENTION",
      direct_message: "MESSAGE",
      like: "REACTION",
      retweet: "REACTION",
      quote_tweet: "MENTION",
    };
    return map[rawType] ?? "COMMENT";
  }
}
