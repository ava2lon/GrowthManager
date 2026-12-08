import { BaseWebhookHandler, verifyTikTokSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class TikTokWebhookHandler extends BaseWebhookHandler {
  protected provider = "tiktok";
  
  constructor(
    private readonly clientSecret: string,
    private readonly clientKey: string
  ) {
    super();
    this.secret = clientSecret;
  }

  verifySignature(rawBody: string, headers: Record<string, string>): WebhookVerificationResult {
    const signature = headers["tiktok-signature"] ?? headers["Tiktok-Signature"];
    return verifyTikTokSignature(rawBody, signature, this.clientSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    // TikTok webhook format for Login Kit events
    // Content Posting API uses status polling, not webhooks for inbox
    const events: NormalizedInboxEvent[] = [];

    if (payload.event) {
      const event = this.parseEvent(payload, new Date(payload.create_time * 1000));
      if (event) events.push(event);
    }

    return events;
  }

  private parseEvent(payload: any, time: Date): NormalizedInboxEvent | null {
    const eventType = payload.event;
    const providerEventId = `${eventType}_${payload.user_openid}_${time.getTime()}`;
    const userOpenId = payload.user_openid;

    switch (eventType) {
      case "comment.create":
      case "comment.created":
        return this.parseCommentEvent(payload, time, providerEventId, userOpenId);
      case "mention.create":
      case "mention.created":
        return this.parseMentionEvent(payload, time, providerEventId, userOpenId);
      case "message.create":
      case "message.created":
        return this.parseMessageEvent(payload, time, providerEventId, userOpenId);
      case "like.create":
      case "like.created":
        return this.parseLikeEvent(payload, time, providerEventId, userOpenId);
      case "authorization.removed":
        // This is handled separately for account disconnection
        return null;
      default:
        return null;
    }
  }

  private parseCommentEvent(payload: any, time: Date, providerEventId: string, userOpenId: string): NormalizedInboxEvent | null {
    const comment = payload.comment ?? payload.content;
    if (!comment) return null;

    const providerItemId = comment.id;
    const providerConversationId = comment.reply_to_comment_id ?? comment.video_id;
    const providerPostId = comment.video_id;

    const item: NormalizedInboxItem = this.normalizeItem(
      "tiktok",
      "comment_create",
      providerItemId,
      comment.text ?? "[Comment]",
      time,
      {
        providerConversationId,
        providerParentItemId: comment.reply_to_comment_id,
        providerPostId,
        providerAuthorId: comment.user?.open_id,
        providerAuthorName: comment.user?.nickname,
        providerAuthorHandle: comment.user?.unique_id,
        providerAuthorImage: comment.user?.avatar_url,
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
      metadata: { videoId: providerPostId },
    };

    return this.createNormalizedEvent(
      providerEventId,
      "comment.created",
      userOpenId,
      [item],
      [conversation],
      { payload }
    );
  }

  private parseMentionEvent(payload: any, time: Date, providerEventId: string, userOpenId: string): NormalizedInboxEvent | null {
    const mention = payload.mention ?? payload.content;
    if (!mention) return null;

    const providerItemId = mention.id;
    const providerPostId = mention.video_id;

    const item: NormalizedInboxItem = this.normalizeItem(
      "tiktok",
      "mention_create",
      providerItemId,
      mention.text ?? "[Mention]",
      time,
      {
        providerPostId,
        providerAuthorId: mention.user?.open_id,
        providerAuthorName: mention.user?.nickname,
        providerAuthorHandle: mention.user?.unique_id,
        direction: "INBOUND",
        type: "MENTION",
        metadata: { mention },
      }
    );

    return this.createNormalizedEvent(
      providerEventId,
      "mention.created",
      userOpenId,
      [item],
      [],
      { payload }
    );
  }

  private parseMessageEvent(payload: any, time: Date, providerEventId: string, userOpenId: string): NormalizedInboxEvent | null {
    const message = payload.message ?? payload.content;
    if (!message) return null;

    const providerItemId = message.id;
    const providerConversationId = message.conversation_id;

    const item: NormalizedInboxItem = this.normalizeItem(
      "tiktok",
      "message_create",
      providerItemId,
      message.text ?? "[Message]",
      time,
      {
        providerConversationId,
        providerAuthorId: message.sender?.open_id,
        providerAuthorName: message.sender?.nickname,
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
      userOpenId,
      [item],
      [conversation],
      { payload }
    );
  }

  private parseLikeEvent(payload: any, time: Date, providerEventId: string, userOpenId: string): NormalizedInboxEvent | null {
    const like = payload.like ?? payload.content;
    if (!like) return null;

    const providerItemId = like.id;
    const providerPostId = like.video_id;

    const item: NormalizedInboxItem = this.normalizeItem(
      "tiktok",
      "like_create",
      providerItemId,
      `Liked a video`,
      time,
      {
        providerPostId,
        providerAuthorId: like.user?.open_id,
        providerAuthorName: like.user?.nickname,
        providerAuthorHandle: like.user?.unique_id,
        direction: "INBOUND",
        type: "REACTION",
        metadata: { like },
      }
    );

    return this.createNormalizedEvent(
      providerEventId,
      "video.liked",
      userOpenId,
      [item],
      [],
      { payload }
    );
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      comment_create: "COMMENT",
      mention_create: "MENTION",
      message_create: "MESSAGE",
      like_create: "REACTION",
    };
    return map[rawType] ?? "COMMENT";
  }
}
