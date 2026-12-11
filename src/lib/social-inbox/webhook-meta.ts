import { BaseWebhookHandler, verifyMetaSignature } from "./webhook-base";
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
    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(rawBody) as unknown);
    } catch {
      return [];
    }

    // Verify this is for our app
    if (payload.object !== "page" && payload.object !== "instagram") {
      return [];
    }

    const events: NormalizedInboxEvent[] = [];

    for (const entry of asRecords(payload.entry)) {
      const pageId = asString(entry.id);
      const entryTime = typeof entry.time === "number" ? entry.time : Number(asString(entry.time));
      const time = entryTime ? new Date(entryTime * 1000) : new Date();

      // Handle messaging events (Facebook Messenger / Instagram Direct)
      if (Array.isArray(entry.messaging)) {
        for (const msg of asRecords(entry.messaging)) {
          const event = this.parseMessagingEvent(pageId, msg, time);
          if (event) events.push(event);
        }
      }

      // Handle comment events (Facebook Page posts / Instagram media)
      if (Array.isArray(entry.changes)) {
        for (const change of asRecords(entry.changes)) {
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

  private parseMessagingEvent(pageId: string, msg: JsonRecord, time: Date): NormalizedInboxEvent | null {
    // Identify the social account (page or Instagram account)
    const sender = asRecord(msg.sender);
    const recipient = asRecord(msg.recipient);
    const senderId = asString(sender.id);
    const recipientId = asString(recipient.id);
    const isEcho = msg.is_echo === true;
    
    // For inbox, we care about inbound messages (not echoes from our own sends)
    if (isEcho) return null;

    const providerConversationId = asString(msg.thread_id, senderId);
    const providerItemId = asString(msg.mid, `${senderId}_${time.getTime()}`);

    const item: NormalizedInboxItem = this.normalizeItem(
      "meta",
      "message",
      providerItemId,
      asString(asRecord(msg.message).text) || asString(asRecord(asRecord(asRecord(msg.message).attachment).payload).url) || "[Media]",
      time,
      {
        providerConversationId,
        providerAuthorId: senderId,
        providerAuthorName: asString(sender.name) || undefined,
        direction: "INBOUND",
        type: "MESSAGE",
        metadata: { message: asRecord(msg.message), pageId },
      }
    );

    const conversation: NormalizedConversation = {
      providerConversationId,
      participantCount: 2,
      lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { pageId, threadId: asString(msg.thread_id) },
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

  private parseChangeEvent(pageId: string, change: JsonRecord, time: Date): NormalizedInboxEvent | null {
    const field = asString(change.field);\n    const value = asRecord(change.value);
    
    if (field === "comments" || field === "feed") {
      const comment = value;
      const isComment = field === "comments";
      
      const providerItemId = asString(comment.id);\n      const providerConversationId = asString(comment.parent_id) || asString(comment.post_id) || providerItemId;\n      const providerPostId = asString(comment.post_id);\n      const author = asRecord(comment.from);
      
      const item: NormalizedInboxItem = this.normalizeItem(
        "meta",
        isComment ? "comment" : "mention",
        providerItemId,
        asString(comment.message) || asString(comment.story) || "[Content]",
        time,
        {
          providerConversationId,
          providerParentItemId: asString(comment.parent_id) || undefined,\n          providerPostId,\n          providerAuthorId: asString(author.id) || undefined,\n          providerAuthorName: asString(author.name) || undefined,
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
      const providerItemId = asString(mention.id);\n      const providerPostId = asString(mention.post_id);\n      const author = asRecord(mention.from);

      const item: NormalizedInboxItem = this.normalizeItem(
        "meta",
        "mention",
        providerItemId,
        asString(mention.message, "[Mention]"),
        time,
        {
          providerPostId,
          providerAuthorId: asString(author.id) || undefined,\n          providerAuthorName: asString(author.name) || undefined,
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
