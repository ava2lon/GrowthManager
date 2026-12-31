import { BaseWebhookHandler, verifyMetaSignature } from "./webhook-base";
import type { NormalizedInboxEvent, NormalizedInboxItem, NormalizedConversation, WebhookVerificationResult } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readDate(value: unknown): Date {
  return typeof value === "number" && Number.isFinite(value) ? new Date(value * 1000) : new Date();
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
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

  parseEvents(rawBody: string, _headers: Record<string, string>): NormalizedInboxEvent[] {
    let payload: unknown;
    try { payload = JSON.parse(rawBody); } catch { return []; }
    if (!isRecord(payload) || (payload.object !== "page" && payload.object !== "instagram")) return [];
    const events: NormalizedInboxEvent[] = [];
    for (const entry of records(payload.entry)) {
      const pageId = readString(entry.id) ?? "unknown";
      const time = readDate(entry.time);
      for (const message of records(entry.messaging)) {
        const event = this.parseMessagingEvent(pageId, message, time);
        if (event) events.push(event);
      }
      for (const change of records(entry.changes)) {
        const event = this.parseChangeEvent(pageId, change, time);
        if (event) events.push(event);
      }
    }
    return events;
  }

  private parseMessagingEvent(pageId: string, msg: Record<string, unknown>, time: Date): NormalizedInboxEvent | null {
    const sender = isRecord(msg.sender) ? msg.sender : {};
    const senderId = readString(sender.id);
    if (msg.is_echo === true) return null;
    const providerConversationId = readString(msg.thread_id) ?? senderId ?? pageId;
    const providerItemId = readString(msg.mid) ?? `${senderId ?? pageId}_${time.getTime()}`;
    const message = isRecord(msg.message) ? msg.message : {};
    const attachment = isRecord(message.attachment) ? message.attachment : {};
    const attachmentPayload = isRecord(attachment.payload) ? attachment.payload : {};
    const content = readString(message.text) ?? readString(attachmentPayload.url) ?? "[Media]";
    const item: NormalizedInboxItem = this.normalizeItem(
      "meta", "message", providerItemId, content, time, {
        providerConversationId,
        providerAuthorId: senderId,
        providerAuthorName: readString(sender.name),
        direction: "INBOUND",
        type: "MESSAGE",
        metadata: { message, pageId },
      }
    );
    const conversation: NormalizedConversation = {
      providerConversationId, participantCount: 2, lastMessageAt: time,
      lastMessagePreview: item.content.slice(0, 200),
      metadata: { pageId, threadId: readString(msg.thread_id) },
    };
    return this.createNormalizedEvent(providerItemId, "message.received", pageId, [item], [conversation], { messaging: msg, pageId });
  }

  private parseChangeEvent(pageId: string, change: Record<string, unknown>, time: Date): NormalizedInboxEvent | null {
    const field = readString(change.field);
    const value = isRecord(change.value) ? change.value : {};
    if (field === "comments" || field === "feed") {
      const isComment = field === "comments";
      const providerItemId = readString(value.id);
      if (!providerItemId) return null;
      const providerConversationId = readString(value.parent_id) ?? readString(value.post_id) ?? providerItemId;
      const providerPostId = readString(value.post_id);
      const author = isRecord(value.from) ? value.from : {};
      const item: NormalizedInboxItem = this.normalizeItem(
        "meta", isComment ? "comment" : "mention", providerItemId,
        readString(value.message) ?? readString(value.story) ?? "[Content]", time, {
          providerConversationId, providerParentItemId: readString(value.parent_id), providerPostId,
          providerAuthorId: readString(author.id), providerAuthorName: readString(author.name),
          direction: "INBOUND", type: isComment ? "COMMENT" : "MENTION", metadata: { comment: value, field, pageId },
        }
      );
      const conversation: NormalizedConversation = {
        providerConversationId, participantCount: 1, lastMessageAt: time,
        lastMessagePreview: item.content.slice(0, 200), metadata: { postId: providerPostId, pageId, field },
      };
      return this.createNormalizedEvent(providerItemId, isComment ? "comment.created" : "mention.created", pageId, [item], [conversation], { change, pageId });
    }
    if (field === "mention") {
      const providerItemId = readString(value.id);
      if (!providerItemId) return null;
      const providerPostId = readString(value.post_id);
      const author = isRecord(value.from) ? value.from : {};
      const item: NormalizedInboxItem = this.normalizeItem(
        "meta", "mention", providerItemId, readString(value.message) ?? "[Mention]", time, {
          providerPostId, providerAuthorId: readString(author.id), providerAuthorName: readString(author.name),
          direction: "INBOUND", type: "MENTION", metadata: { mention: value, pageId },
        }
      );
      return this.createNormalizedEvent(providerItemId, "mention.created", pageId, [item], [], { change, pageId });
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
