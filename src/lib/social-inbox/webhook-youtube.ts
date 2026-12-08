import { BaseWebhookHandler, verifyYouTubeSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class YouTubeWebhookHandler extends BaseWebhookHandler {
  protected provider = "youtube";
  
  constructor(
    private readonly channelSecret: string
  ) {
    super();
    this.secret = channelSecret;
  }

  verifySignature(rawBody: string, headers: Record<string, string>): WebhookVerificationResult {
    const signature = headers["x-youtube-signature"] ?? headers["X-YouTube-Signature"] ?? headers["x-hub-signature"];
    return verifyYouTubeSignature(rawBody, signature, this.channelSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    // YouTube PubSubHubbub notifications for comments, live chat, etc.
    // The payload is an Atom feed or JSON with entries
    if (payload.feed?.entry) {
      for (const entry of payload.feed.entry) {
        const event = this.parseEntry(entry);
        if (event) events.push(event);
      }
    } else if (Array.isArray(payload)) {
      for (const entry of payload) {
        const event = this.parseEntry(entry);
        if (event) events.push(event);
      }
    }

    return events;
  }

  private parseEntry(entry: any): NormalizedInboxEvent | null {
    // YouTube comment entry
    if (entry["yt:videoId"] || entry.videoId) {
      return this.parseCommentEntry(entry);
    }
    
    // Live chat entry
    if (entry["yt:liveChatId"] || entry.liveChatId) {
      return this.parseLiveChatEntry(entry);
    }

    return null;
  }

  private parseCommentEntry(entry: any): NormalizedInboxEvent | null {
    const videoId = entry["yt:videoId"]?.[0]?.["$t"] ?? entry.videoId;
    const commentId = entry.id?.[0]?.["$t"] ?? entry.id;
    const authorId = entry.author?.[0]?.uri?.[0]?.["$t"]?.split("/").pop() ?? entry.author?.[0]?.id;
    const authorName = entry.author?.[0]?.name?.[0]?.["$t"] ?? entry.authorName;
    const content = entry.content?.[0]?.["$t"] ?? entry.content;
    const published = entry.published?.[0]?.["$t"] ?? entry.published;
    const time = published ? new Date(published) : new Date();
    const providerEventId = `comment_${commentId}_${time.getTime()}`;

    if (!videoId || !commentId) return null;

    const item: NormalizedInboxItem = this.normalizeItem(
      "youtube",
      "comment_created",
      commentId,
      content ?? "[Comment]",
      time,
      {
        providerPostId: videoId,
        providerAuthorId: authorId,
        providerAuthorName: authorName,
        direction: "INBOUND",
        type: "COMMENT",
        metadata: { entry },
      }
    );

    return this.createNormalizedEvent(
      providerEventId,
      "comment.created",
      videoId, // Will be resolved to channel socialAccountId
      [item],
      [],
      { entry }
    );
  }

  private parseLiveChatEntry(entry: any): NormalizedInboxEvent | null {
    const liveChatId = entry["yt:liveChatId"]?.[0]?.["$t"] ?? entry.liveChatId;
    const messageId = entry.id?.[0]?.["$t"] ?? entry.id;
    const authorId = entry.author?.[0]?.uri?.[0]?.["$t"]?.split("/").pop() ?? entry.authorId;
    const authorName = entry.author?.[0]?.name?.[0]?.["$t"] ?? entry.authorName;
    const content = entry.content?.[0]?.["$t"] ?? entry.content;
    const published = entry.published?.[0]?.["$t"] ?? entry.published;
    const time = published ? new Date(published) : new Date();
    const providerEventId = `livechat_${messageId}_${time.getTime()}`;

    if (!liveChatId || !messageId) return null;

    const item: NormalizedInboxItem = this.normalizeItem(
      "youtube",
      "live_chat_message",
      messageId,
      content ?? "[Live chat message]",
      time,
      {
        providerConversationId: liveChatId,
        providerAuthorId: authorId,
        providerAuthorName: authorName,
        direction: "INBOUND",
        type: "LIVE_CHAT",
        metadata: { entry },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId: liveChatId,
      participantCount: 1,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { liveChatId },
    };

    return this.createNormalizedEvent(
      providerEventId,
      "live_chat.message",
      liveChatId,
      [item],
      [conversation],
      { entry }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      comment_created: "COMMENT",
      live_chat_message: "LIVE_CHAT",
    };
    return map[rawType] ?? "COMMENT";
  }
}
