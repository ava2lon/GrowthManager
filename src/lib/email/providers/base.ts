import {EmailDeliveryStatus} from "@prisma/client";

export interface EmailProviderCredentials {
  apiKey: string;
  fromEmail?: string;
  fromName?: string;
  replyToEmail?: string;
  [key: string]: unknown;
}

export interface SendEmailInput {
  to: string | string[];
  from: string;
  fromName?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  tags?: Record<string, string>;
  metadata?: Record<string, unknown>;
}

export interface SendEmailResult {
  messageId: string;
  status: "accepted" | "rejected";
}

export interface EmailProviderHealth {
  healthy: boolean;
  lastChecked: Date;
  rateLimitRemaining?: number;
  rateLimitReset?: Date;
  error?: string;
}

export interface EmailWebhookEvent {
  eventType: string;
  email: string;
  messageId?: string;
  timestamp: Date;
  rawPayload: unknown;
  providerSpecific: Record<string, unknown>;
}

export interface EmailProvider {
  readonly id: string;
  readonly name: string;
  readonly category: "EMAIL";

  validateCredentials(credentials: EmailProviderCredentials): Promise<{valid: boolean; error?: string}>;
  checkHealth(credentials: EmailProviderCredentials): Promise<EmailProviderHealth>;
  sendEmail(input: SendEmailInput, credentials: EmailProviderCredentials): Promise<SendEmailResult>;
  parseWebhookEvent(payload: unknown, signature?: string): Promise<EmailWebhookEvent[]>;
  verifyWebhookSignature(payload: string, signature: string, secret: string): boolean;
  getDeliveryStatus(event: EmailWebhookEvent): EmailDeliveryStatus | null;
}

export function isPermanentFailure(status: EmailDeliveryStatus): boolean {
  return status === "BOUNCED" || status === "COMPLAINED" || status === "SUPPRESSED" || status === "FAILED";
}

export function isRetryable(status: EmailDeliveryStatus): boolean {
  return status === "DEFERRED" || status === "QUEUED" || status === "SENDING";
}
