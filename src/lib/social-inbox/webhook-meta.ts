import { BaseWebhookHandler, verifyMetaSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

export class MetaWebhookHandler extends BaseWebhookHandler {
  protected provider = "meta";
  protected secret = "";

  constructor(
    private readonly appSecret: string,
    private readonly appId: string
  ) {
    super();
    this.secret = appSecret;
  }

  async verifySignature(rawBody: string, headers: Record<string, string>): Promise<WebhookVerificationResult> {
    const signature = headers["x-hub-signature-256"] ?? headers["X-Hub-Signature-256"];
    return verifyMetaSignature(rawBody, signature, this.appSecret);
  }

  parseEvents(rawBody: string, headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return [];
    }

    // Verify this is for our app
    if (payload.object !== "page" && payload.object !== "instagram") {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    for (const entry of payload.entry ?? []) {
      const pageId = entry.id;
      const time = entry.time ? new Date(entry.time * 1000) : new Date();

      // Handle messaging events (Facebook Messenger / Instagram Direct)
      if (entry.messaging) {
        for (const msg of entry.messaging) {
          const event = this.parseMessagingEvent(pageId, msg, time);
          if (event) events.push(event);
        }
      }

      // Handle comment events (Facebook Page posts / Instagram media)
      if (entry.changes) {
        for (const change of entry.changes) {
          const event = this.parseChangeEvent(pageId, change, time);
          if (event) events.push(event);
        }
      }

      // Handle Instagram story replies
      if (entry.story_insights) {
        // Story insights are analytics, not inbox items
      }
    }

    return events;
  }

  private parseMessagingEvent(pageId: string, msg: any, time: Date): NormalizedInboxEvent | null {
    // Identify the social account (page or Instagram account)
    const senderId = msg.sender?.id;
    const recipientId = msg.recipient?.id;
    const isEcho = msg.is_echo === true;
    
    // For inbox, we care about inbound messages (not echoes from our own sends)
    if (isEcho) return null;

    const providerConversationId = msg.thread_id ?? senderId;
    const providerItemId = msg.mid ?? `${senderId}_${time.getTime()}`;

    const item: NormalizedInboxItem = this.normalizeItem(
      "meta",
      "message",
      providerItemId,
      msg.message?.text ?? msg.message?.attachment?.payload?.url ?? "[Media]",
      time,
      {
        providerConversationId,
        providerAuthorId: senderId,
        providerAuthorName: msg.sender?.name,
        direction: "INBOUND",
        type: "MESSAGE",
        metadata: { message: msg.message, pageId },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { pageId, threadId: msg.thread_id },
    };

    return this.createNormalizedEvent(
      providerItemId,
      "message.received",
      pageId, // This will be resolved to actual socialAccountId in the ingestion service
      [item],
      [conversation],
      { messaging: msg, pageId }
    );
  }

  private parseChangeEvent(pageId: string, change: any, time: Date): NormalizedInboxEvent | null {
    const { field, value } = change;
    
    if (field === "comments" || field === "feed") {
      const comment = value;
      const isComment = field === "comments";
      
      const providerItemId = comment.id;
      const providerConversationId = comment.parent_id ?? comment.post_id;
      const providerPostId = comment.post_id;
      
      const item: NormalizedInboxItem = this.normalizeItem(
        "meta",
        isComment ? "comment" : "mention",
        providerItemId,
        comment.message ?? comment.story ?? "[Content]",
        time,
        {
          providerConversationId,
          providerParentItemId: comment.parent_id,
          providerPostId,
          providerAuthorId: comment.from?.id,
          providerAuthorName: comment.from?.name,
          direction: "INBOUND",
          type: isComment ? "COMMENT" : "MENTION",
          metadata: { comment, field, pageId },
        }
      );

      const conversation: NormalizedConversation = {
        providerConversationId,
        participantCount: 1, // Will be updated
        lastMessageAt: time,
        lastMessagePreview: item.content.slice(0, 200),
        metadata: { postId: providerPostId, pageId, field },
      };

      return this.createNormalizedEvent(
        providerItemId,
        isComment ? "comment.created" : "mention.created",
        pageId,
        [item],
        [conversation],
        { change, pageId }
      );
    }

    if (field === "mention") {
      const mention = value;
      const providerItemId = mention.id;
      const providerPostId = mention.post_id;

      const item: NormalizedInboxItem = this.normalizeItem(
        "meta",
        "mention",
        providerItemId,
        mention.message ?? "[Mention]",
        time,
        {
          providerPostId,
          providerAuthorId: mention.from?.id,
          providerAuthorName: mention.from?.name,
          direction: "INBOUND",
          type: "MENTION",
          metadata: { mention, pageId },
        }
      );

      return this.createNormalizedEvent(
        providerItemId,
        "mention.created",
        pageId,
        [item],
        [],
        { change, pageId }
      );
    }

    if (field === "reactions") {
      // Reactions can be on comments or posts
      const reaction = value;
      // Reactions are typically not ingested as separate inbox items
      // but could be tracked on the parent item
      return null;
    }

    return null;
  }

  protected mapItemType(provider: string, rawType: string): NormalizedInboxItem["type"] {
    const map: Record<string, NormalizedInboxItem["type"]> = {
      message: "MESSAGE",
      comment: "COMMENT",
      mention: "MENTION",
      reaction: "REACTION",
      story_reply: "STORY_REPLY",
      live_chat: "LIVE_CHAT",
    };
    return map[rawType] ?? "COMMENT";
  }
}
