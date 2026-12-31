import {createHash, timingSafeEqual} from "node:crypto";
import {EmailProvider, EmailProviderCredentials, SendEmailInput, SendEmailResult, EmailProviderHealth, EmailWebhookEvent} from "./base";
import {EmailDeliveryStatus} from "@prisma/client";

const RESEND_API_BASE = "https://api.resend.com";

interface ResendSendResponse {
  id: string;
}

interface ResendDomain {
  id: string;
  name: string;
  status: string;
  region: string;
  created_at: string;
}

export class ResendProvider implements EmailProvider {
  readonly id = "resend";
  readonly name = "Resend";
  readonly category = "EMAIL" as const;

  async validateCredentials(credentials: EmailProviderCredentials): Promise<{valid: boolean; error?: string}> {
    if (!credentials.apiKey || typeof credentials.apiKey !== "string") {
      return {valid: false, error: "API key is required"};
    }

    try {
      const response = await fetch(`${RESEND_API_BASE}/domains`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${credentials.apiKey}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      if (response.status === 401 || response.status === 403) {
        return {valid: false, error: "Invalid API key"};
      }

      if (!response.ok) {
        return {valid: false, error: `Resend API error: ${response.status}`};
      }

      return {valid: true};
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return {valid: false, error: "Connection timeout"};
      }
      return {valid: false, error: error instanceof Error ? error.message : "Validation failed"};
    }
  }

  async checkHealth(credentials: EmailProviderCredentials): Promise<EmailProviderHealth> {
    const now = new Date();
    try {
      const response = await fetch(`${RESEND_API_BASE}/domains`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${credentials.apiKey}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) {
        return {
          healthy: false,
          lastChecked: now,
          error: `Health check failed: ${response.status}`,
        };
      }

      return {
        healthy: true,
        lastChecked: now,
      };
    } catch (error) {
      return {
        healthy: false,
        lastChecked: now,
        error: error instanceof Error ? error.message : "Health check failed",
      };
    }
  }

  async sendEmail(input: SendEmailInput, credentials: EmailProviderCredentials): Promise<SendEmailResult> {
    const to = Array.isArray(input.to) ? input.to : [input.to];

    const body: Record<string, unknown> = {
      from: input.from,
      to,
      subject: input.subject,
      html: input.html,
    };

    if (input.fromName) {
      body.from = `${input.fromName} <${input.from}>`;
    }
    if (input.replyTo) {
      body.reply_to = input.replyTo;
    }
    if (input.text) {
      body.text = input.text;
    }
    if (input.headers) {
      body.headers = input.headers;
    }
    if (input.tags) {
      body.tags = Object.entries(input.tags).map(([name, value]) => ({name, value}));
    }
    if (input.metadata) {
      body.metadata = input.metadata;
    }

    const idempotencyKey = input.metadata?.idempotencyKey as string | undefined;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${credentials.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }

    const response = await fetch(`${RESEND_API_BASE}/emails`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      let errorMessage = `Resend API error: ${response.status}`;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.message || errorMessage;
      } catch {
        // Ignore parse error
      }
      throw new Error(errorMessage);
    }

    const data = (await response.json()) as ResendSendResponse;
    return {messageId: data.id, status: "accepted"};
  }

  async parseWebhookEvent(payload: unknown, signature?: string): Promise<EmailWebhookEvent[]> {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }

    const events = payload as {
      type: string;
      data: {
        email?: string;
        from?: string;
        to?: string[];
        subject?: string;
        message_id?: string;
        last_event?: string;
        created_at?: string;
        bounce?: {type: string; message: string};
        complaint?: {feedback_type: string};
        click?: {url: string};
        open?: Record<string, unknown>;
        unsubscribe?: Record<string, unknown>;
      };
      created_at: string;
    }[];

    const eventArray = Array.isArray(events) ? events : [events];

    return eventArray.map((event) => {
      const timestamp = new Date(event.created_at);
      const email = event.data?.email || event.data?.to?.[0] || "";
      const messageId = event.data?.message_id;

      return {
        eventType: event.type,
        email: email.toLowerCase(),
        messageId,
        timestamp,
        rawPayload: event,
        providerSpecific: {
          from: event.data?.from,
          to: event.data?.to,
          subject: event.data?.subject,
          lastEvent: event.data?.last_event,
          bounce: event.data?.bounce,
          complaint: event.data?.complaint,
          click: event.data?.click,
          open: event.data?.open,
          unsubscribe: event.data?.unsubscribe,
        },
      };
    });
  }

  verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
    if (!signature || !secret) return false;

    // Resend uses HMAC-SHA256 with the webhook signing secret
    // The signature header is: "sha256=<hex>"
    const expectedPrefix = "sha256=";
    if (!signature.startsWith(expectedPrefix)) return false;

    const providedSignature = signature.slice(expectedPrefix.length);
    const expectedSignature = createHash("sha256").update(secret + payload).digest("hex");

    try {
      return timingSafeEqual(
        Buffer.from(providedSignature, "hex"),
        Buffer.from(expectedSignature, "hex")
      );
    } catch {
      return false;
    }
  }

  getDeliveryStatus(event: EmailWebhookEvent): EmailDeliveryStatus | null {
    switch (event.eventType) {
      case "email.sent":
        return "SENT";
      case "email.delivered":
        return "DELIVERED";
      case "email.bounced":
        return "BOUNCED";
      case "email.complained":
        return "COMPLAINED";
      case "email.opened":
        return "SENT"; // Open doesn't change delivery status
      case "email.clicked":
        return "SENT"; // Click doesn't change delivery status
      case "email.unsubscribed":
        return "SUPPRESSED";
      default:
        return null;
    }
  }

  async getDomains(credentials: EmailProviderCredentials): Promise<ResendDomain[]> {
    const response = await fetch(`${RESEND_API_BASE}/domains`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch domains: ${response.status}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  async verifyDomain(credentials: EmailProviderCredentials, domainId: string): Promise<{verified: boolean}> {
    const response = await fetch(`${RESEND_API_BASE}/domains/${domainId}/verify`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new Error(`Failed to verify domain: ${response.status}`);
    }

    return {verified: true};
  }
}

export const resendProvider = new ResendProvider();
