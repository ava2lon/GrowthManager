import { Prisma } from "@prisma/client";
import "server-only";
import {db} from "@/lib/db";
import {getProvider} from "@/lib/billing/providers";
import {
  PaymentProvider,
  SubscriptionStatus,
  TransactionStatus,
} from "@/lib/billing/providers/types";
import {
  InvoiceStatus,
  WebhookEventType,
  WebhookProcessingStatus,
} from "@prisma/client";

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function readNumber(record: Record<string, unknown>, key: string, fallback = 0): number {
  const value = record[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function readBoolean(record: Record<string, unknown>, key: string): boolean {
  return record[key] === true;
}

function readNestedString(record: Record<string, unknown>, key: string, nestedKey: string): string {
  return readString(asRecord(record[key]), nestedKey);
}

function readDateFromSeconds(record: Record<string, unknown>, key: string): Date {
  return new Date(readNumber(record, key) * 1000);
}

function readOptionalDateFromSeconds(record: Record<string, unknown>, key: string): Date | null {
  const value = record[key];
  return value === null || value === undefined || value === 0 ? null : readDateFromSeconds(record, key);
}

function toPrismaJsonValue(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return {};
  const parsed: unknown = JSON.parse(serialized);
  return parsed === null ? {} : parsed as Prisma.InputJsonValue;
}
interface ProcessedWebhookResult {
  success: boolean;
  error?: string;
}

async function findWorkspaceByProviderCustomerId(
  provider: PaymentProvider,
  providerCustomerId: string,
) {
  const customer = await db.billingCustomer.findFirst({
    where: {
      provider,
      providerCustomerId,
    },
    include: {workspace: true},
  });
  return customer?.workspaceId;
}

async function findSubscriptionByProviderId(
  provider: PaymentProvider,
  providerSubscriptionId: string,
) {
  return db.workspaceSubscription.findFirst({
    where: {
      provider,
      providerSubscriptionId,
    },
  });
}

async function findInvoiceByProviderId(
  provider: PaymentProvider,
  providerInvoiceId: string,
) {
  return db.invoice.findFirst({
    where: {
      provider,
      providerInvoiceId,
    },
  });
}

export async function processPaystackWebhook(
  workspaceId: string | null,
  eventType: string,
  payload: unknown,
  providerEventId: string,
): Promise<ProcessedWebhookResult> {
  const provider = workspaceId ? await getProvider(workspaceId, "PAYSTACK") : null;
  
  // Find workspace if not provided
  let wsId = workspaceId;
  if (!wsId) {
    const customerCode = readNestedString(asRecord(asRecord(payload).data), "customer", "customer_code");
    if (customerCode) {
      wsId = await findWorkspaceByProviderCustomerId("PAYSTACK", customerCode) ?? null;
    }
  }

  if (!wsId) {
    return {success: false, error: "Workspace not found for webhook"};
  }

  // Record webhook event
  const webhookEvent = await db.billingWebhookEvent.create({
    data: {
      workspaceId: wsId,
      provider: "PAYSTACK",
      providerEventId,
      eventType: mapPaystackEventType(eventType),
      status: "PROCESSING",
      rawPayload: JSON.stringify(payload),
      processedPayload: toPrismaJsonValue(payload),
    },
  });

  try {
    const data = asRecord(payload);
    const eventData = asRecord(data.data);

    switch (eventType) {
      case "charge.success":
        await handlePaystackPaymentSuccess(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "charge.failed":
        await handlePaystackPaymentFailed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.create":
        await handlePaystackSubscriptionCreated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.disable":
        await handlePaystackSubscriptionCanceled(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.enable":
        await handlePaystackSubscriptionRenewed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.not_renew":
        await handlePaystackSubscriptionPastDue(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.create":
        await handlePaystackInvoiceCreated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.payment_failed":
        await handlePaystackInvoicePaymentFailed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "transfer.success":
        await handlePaystackRefundProcessed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
    }

    await db.billingWebhookEvent.update({
      where: {id: webhookEvent.id},
      data: {
        status: "COMPLETED",
        processedAt: new Date(),
        signatureVerified: true,
      },
    });

    return {success: true};
  } catch (error) {
    await db.billingWebhookEvent.update({
      where: {id: webhookEvent.id},
      data: {
        status: "FAILED",
        lastError: error instanceof Error ? error.message : "Unknown error",
        lastAttemptAt: new Date(),
        attempts: {increment: 1},
      },
    });
    return {success: false, error: error instanceof Error ? error.message : "Unknown error"};
  }
}

export async function processFlutterwaveWebhook(
  workspaceId: string | null,
  eventType: string,
  payload: unknown,
  providerEventId: string,
): Promise<ProcessedWebhookResult> {
  const provider = workspaceId ? await getProvider(workspaceId, "FLUTTERWAVE") : null;
  
  let wsId = workspaceId;
  if (!wsId) {
    const customerId = readNestedString(asRecord(asRecord(payload).data), "customer", "id") || readString(asRecord(asRecord(payload).data), "customer_id");
    if (customerId) {
      wsId = await findWorkspaceByProviderCustomerId("FLUTTERWAVE", customerId.toString()) ?? null;
    }
  }

  if (!wsId) {
    return {success: false, error: "Workspace not found for webhook"};
  }

  const webhookEvent = await db.billingWebhookEvent.create({
    data: {
      workspaceId: wsId,
      provider: "FLUTTERWAVE",
      providerEventId,
      eventType: mapFlutterwaveEventType(eventType),
      status: "PROCESSING",
      rawPayload: JSON.stringify(payload),
      processedPayload: toPrismaJsonValue(payload),
    },
  });

  try {
    const data = asRecord(payload);
    const eventData = asRecord(data.data);

    switch (eventType) {
      case "charge.completed":
        await handleFlutterwavePaymentSuccess(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "charge.failed":
        await handleFlutterwavePaymentFailed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.created":
        await handleFlutterwaveSubscriptionCreated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.cancelled":
        await handleFlutterwaveSubscriptionCanceled(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "subscription.retry":
        await handleFlutterwaveSubscriptionPastDue(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.created":
        await handleFlutterwaveInvoiceCreated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.payment_failed":
        await handleFlutterwaveInvoicePaymentFailed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "transfer.completed":
        await handleFlutterwaveRefundProcessed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
    }

    await db.billingWebhookEvent.update({
      where: {id: webhookEvent.id},
      data: {
        status: "COMPLETED",
        processedAt: new Date(),
        signatureVerified: true,
      },
    });

    return {success: true};
  } catch (error) {
    await db.billingWebhookEvent.update({
      where: {id: webhookEvent.id},
      data: {
        status: "FAILED",
        lastError: error instanceof Error ? error.message : "Unknown error",
        lastAttemptAt: new Date(),
        attempts: {increment: 1},
      },
    });
    return {success: false, error: error instanceof Error ? error.message : "Unknown error"};
  }
}

export async function processStripeWebhook(
  workspaceId: string | null,
  eventType: string,
  payload: unknown,
  providerEventId: string,
): Promise<ProcessedWebhookResult> {
  const provider = workspaceId ? await getProvider(workspaceId, "STRIPE") : null;
  
  let wsId = workspaceId;
  if (!wsId) {
    const customerId = readString(asRecord(asRecord(asRecord(payload).data).object), "customer");
    if (customerId) {
      wsId = await findWorkspaceByProviderCustomerId("STRIPE", customerId.toString()) ?? null;
    }
  }

  if (!wsId) {
    return {success: false, error: "Workspace not found for webhook"};
  }

  const webhookEvent = await db.billingWebhookEvent.create({
    data: {
      workspaceId: wsId,
      provider: "STRIPE",
      providerEventId,
      eventType: mapStripeEventType(eventType),
      status: "PROCESSING",
      rawPayload: JSON.stringify(payload),
      processedPayload: toPrismaJsonValue(payload),
    },
  });

  try {
    const event = asRecord(payload);
    const eventData = asRecord(asRecord(event.data).object);

    switch (eventType) {
      case "invoice.payment_succeeded":
        await handleStripePaymentSuccess(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.payment_failed":
        await handleStripePaymentFailed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "customer.subscription.created":
        await handleStripeSubscriptionCreated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "customer.subscription.updated":
        await handleStripeSubscriptionUpdated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "customer.subscription.deleted":
        await handleStripeSubscriptionCanceled(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.created":
        await handleStripeInvoiceCreated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "invoice.finalized":
        await handleStripeInvoiceFinalized(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "charge.refunded":
        await handleStripeRefundProcessed(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "radar.early_fraud_warning.created":
        await handleStripeChargeback(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "payment_method.attached":
        await handleStripePaymentMethodAttached(wsId, eventData, providerEventId, webhookEvent.id);
        break;
      case "customer.updated":
        await handleStripeCustomerUpdated(wsId, eventData, providerEventId, webhookEvent.id);
        break;
    }

    await db.billingWebhookEvent.update({
      where: {id: webhookEvent.id},
      data: {
        status: "COMPLETED",
        processedAt: new Date(),
        signatureVerified: true,
      },
    });

    return {success: true};
  } catch (error) {
    await db.billingWebhookEvent.update({
      where: {id: webhookEvent.id},
      data: {
        status: "FAILED",
        lastError: error instanceof Error ? error.message : "Unknown error",
        lastAttemptAt: new Date(),
        attempts: {increment: 1},
      },
    });
    return {success: false, error: error instanceof Error ? error.message : "Unknown error"};
  }
}

// Paystack event handlers
async function handlePaystackPaymentSuccess(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const reference = readString(eventData, "reference");
  const amount = readNumber(eventData, "amount") / 100;
  const currency = readString(eventData, "currency");
  const customerCode = readNestedString(eventData, "customer", "customer_code");
  const planCode = readNestedString(eventData, "plan", "plan_code");

  // Find or create transaction
  // Find or create transaction
  const existingTransaction = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "PAYSTACK", providerTransactionId: reference },
  });
  let transaction;
  if (existingTransaction) {
    transaction = await db.paymentTransaction.update({
      where: { id: existingTransaction.id },
      data: {
        status: "SUCCESS",
        processedAt: new Date(readString(eventData, "paid_at")),
        amountCents: Number(readNumber(eventData, "amount")) || 0,
      },
    });
  } else {
    transaction = await db.paymentTransaction.create({
      data: {
        workspaceId,
        subscriptionId: (await findSubscriptionByProviderId("PAYSTACK", planCode!))?.id,
        customerId: ((await db.billingCustomer.findFirst({ where: { workspaceId, providerCustomerId: customerCode } }))?.id) as string,
        provider: "PAYSTACK",
        providerTransactionId: reference,
        type: "CHARGE",
        status: "SUCCESS",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency,
        processedAt: new Date(readString(eventData, "paid_at")),
        metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
      },
    });
  }

  // Update webhook event with references
  await db.billingWebhookEvent.update({
    where: {id: webhookEventId},
    data: {transactionId: transaction.id},
  });

  // Update invoice if applicable
  if (planCode) {
    const subscription = await findSubscriptionByProviderId("PAYSTACK", planCode);
    if (subscription) {
      const invoice = await db.invoice.findFirst({
        where: {
          workspaceId,
          subscriptionId: subscription.id,
          status: "OPEN",
          periodEnd: subscription.currentPeriodEnd,
        },
        orderBy: {createdAt: "desc"},
      });

      if (invoice) {
        await db.invoice.update({
          where: {id: invoice.id},
          data: {
            status: "PAID",
            amountPaidCents: invoice.amountPaidCents + readNumber(eventData, "amount"),
            amountDueCents: Math.max(0, invoice.amountDueCents - readNumber(eventData, "amount")),
            paidAt: new Date(),
          },
        });

        await db.billingWebhookEvent.update({
          where: {id: webhookEventId},
          data: {invoiceId: invoice.id},
        });
      }
    }
  }
}

async function handlePaystackPaymentFailed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const reference = readString(eventData, "reference");
  const customerCode = readNestedString(eventData, "customer", "customer_code");
  const planCode = readNestedString(eventData, "plan", "plan_code");

  const existingTx1 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "PAYSTACK", providerTransactionId: reference },
  });
  if (existingTx1) {
    await db.paymentTransaction.update({
      where: { id: existingTx1.id },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        failureReason: "Payment failed",
      },
    });
  } else {
    await db.paymentTransaction.create({
      data: {
        workspaceId,
        subscriptionId: (await findSubscriptionByProviderId("PAYSTACK", planCode!))?.id,
        customerId: ((await db.billingCustomer.findFirst({ where: { workspaceId, providerCustomerId: customerCode } }))?.id) as string,
        provider: "PAYSTACK",
        providerTransactionId: reference,
          type: "CHARGE",
        status: "FAILED",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency: (readString(eventData, "currency")) || "USD",
        failedAt: new Date(),
        failureReason: "Payment failed",
        metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
      },
    });
  }

  // Update subscription to past_due if it's a subscription payment
  if (planCode) {
    const subscription = await findSubscriptionByProviderId("PAYSTACK", planCode);
    if (subscription) {
      await db.workspaceSubscription.update({
        where: {id: subscription.id},
        data: {status: "PAST_DUE", gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)},
      });
    }
  }
}

async function handlePaystackSubscriptionCreated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionCode = readString(eventData, "subscription_code");
  const planCode = readNestedString(eventData, "plan", "plan_code");
  const customerCode = readNestedString(eventData, "customer", "customer_code");

  const subscription = await findSubscriptionByProviderId("PAYSTACK", subscriptionCode);
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {
        status: "ACTIVE",
        providerSubscriptionId: subscriptionCode,
        currentPeriodStart: readDateFromSeconds(eventData, "start"),
        currentPeriodEnd: readDateFromSeconds(eventData, "next_payment_date"),
      },
    });
  }
}

async function handlePaystackSubscriptionCanceled(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionCode = readString(eventData, "subscription_code");
  const subscription = await findSubscriptionByProviderId("PAYSTACK", subscriptionCode);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {status: "CANCELED", canceledAt: new Date(), endedAt: new Date()},
    });
  }
}

async function handlePaystackSubscriptionRenewed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionCode = readString(eventData, "subscription_code");
  const subscription = await findSubscriptionByProviderId("PAYSTACK", subscriptionCode);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {
        status: "ACTIVE",
        currentPeriodStart: readDateFromSeconds(eventData, "start"),
        currentPeriodEnd: readDateFromSeconds(eventData, "next_payment_date"),
      },
    });
  }
}

async function handlePaystackSubscriptionPastDue(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionCode = readString(eventData, "subscription_code");
  const subscription = await findSubscriptionByProviderId("PAYSTACK", subscriptionCode);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {status: "PAST_DUE", gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)},
    });
  }
}

async function handlePaystackInvoiceCreated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  // Paystack doesn't have detailed invoice webhooks for subscriptions
}

async function handlePaystackInvoicePaymentFailed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  // Handle similar to payment failed
}

async function handlePaystackRefundProcessed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const reference = readString(eventData, "reference");
  const amount = readNumber(eventData, "amount") / 100;

  const existingTx2 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "PAYSTACK", providerTransactionId: reference },
  });
  if (existingTx2) {
    await db.paymentTransaction.update({
      where: { id: existingTx2.id },
      data: {
        status: "REFUNDED",
        amountRefundedCents: Number(readNumber(eventData, "amount")) || 0,
        refundedAt: new Date(),
      },
    });
  } else {
    await db.paymentTransaction.create({
      data: {
        customerId: "",
        workspaceId,
        provider: "PAYSTACK",
        providerTransactionId: reference,
        type: "REFUND",
        status: "REFUNDED",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency: (readString(eventData, "currency")) || "USD",
        processedAt: new Date(),
        amountRefundedCents: Number(readNumber(eventData, "amount")) || 0,
        metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
      },
    });
  }
}

// Flutterwave event handlers
async function handleFlutterwavePaymentSuccess(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const flwRef = readString(eventData, "flw_ref");
  const amount = readNumber(eventData, "amount") / 100;
  const currency = readString(eventData, "currency");
  const customerId = readNestedString(eventData, "customer", "id");
  const planId = readString(eventData, "payment_plan");

  const existingTx3 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "FLUTTERWAVE", providerTransactionId: flwRef },
  });
  let transaction;
  if (existingTx3) {
    transaction = await db.paymentTransaction.update({
      where: { id: existingTx3.id },
      data: {
        status: "SUCCESS",
        processedAt: new Date(readString(eventData, "created_at")),
        amountCents: Number(readNumber(eventData, "amount")) || 0,
      },
    });
  } else {
    const billingCustomer = await db.billingCustomer.findFirst({
      where: {workspaceId, provider: "FLUTTERWAVE", providerCustomerId: customerId},
      select: {id: true},
    });
    if (!billingCustomer) throw new Error("Flutterwave charge customer could not be resolved");
    transaction = await db.paymentTransaction.create({
      data: {
        workspaceId,
        subscriptionId: planId ? (await findSubscriptionByProviderId("FLUTTERWAVE", planId.toString()))?.id : undefined,
        customerId: billingCustomer.id,
        provider: "FLUTTERWAVE",
        providerTransactionId: flwRef,
        type: "CHARGE",
        status: "SUCCESS",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency,
        processedAt: new Date(readString(eventData, "created_at")),
        metadata: (toPrismaJsonValue(eventData.meta ?? {})) as Prisma.InputJsonValue,
      },
    });
  }

  await db.billingWebhookEvent.update({
    where: {id: webhookEventId},
    data: {transactionId: transaction.id},
  });

  if (planId) {
    const subscription = await findSubscriptionByProviderId("FLUTTERWAVE", planId.toString());
    if (subscription) {
      const invoice = await db.invoice.findFirst({
        where: {
          workspaceId,
          subscriptionId: subscription.id,
          status: "OPEN",
        },
        orderBy: {createdAt: "desc"},
      });

      if (invoice) {
        await db.invoice.update({
          where: {id: invoice.id},
          data: {
            status: "PAID",
            amountPaidCents: invoice.amountPaidCents + readNumber(eventData, "amount"),
            amountDueCents: Math.max(0, invoice.amountDueCents - readNumber(eventData, "amount")),
            paidAt: new Date(),
          },
        });
      }
    }
  }
}

async function handleFlutterwavePaymentFailed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const flwRef = readString(eventData, "flw_ref");
  const customerId = readNestedString(eventData, "customer", "id");
  const planId = readString(eventData, "payment_plan");

  const existingTx4 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "FLUTTERWAVE", providerTransactionId: flwRef },
  });
  if (existingTx4) {
    await db.paymentTransaction.update({
      where: { id: existingTx4.id },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        failureReason: "Payment failed",
      },
    });
  } else {
    const billingCustomer = await db.billingCustomer.findFirst({
      where: {workspaceId, provider: "FLUTTERWAVE", providerCustomerId: customerId},
      select: {id: true},
    });
    if (!billingCustomer) throw new Error("Flutterwave failed-payment customer could not be resolved");
    await db.paymentTransaction.create({
      data: {
        workspaceId,
        subscriptionId: planId ? (await findSubscriptionByProviderId("FLUTTERWAVE", planId.toString()))?.id : undefined,
        customerId: billingCustomer.id,
        provider: "FLUTTERWAVE",
        providerTransactionId: flwRef,
        type: "CHARGE",
        status: "FAILED",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency: (readString(eventData, "currency")) || "USD",
        failedAt: new Date(),
        failureReason: "Payment failed",
        metadata: (toPrismaJsonValue(eventData.meta ?? {})) as Prisma.InputJsonValue,
      },
    });
  }

  if (planId) {
    const subscription = await findSubscriptionByProviderId("FLUTTERWAVE", planId.toString());
    if (subscription) {
      await db.workspaceSubscription.update({
        where: {id: subscription.id},
        data: {status: "PAST_DUE", gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)},
      });
    }
  }
}

async function handleFlutterwaveSubscriptionCreated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionId = readString(eventData, "subscription_id");
  const planId = readNestedString(eventData, "plan", "plan_id");
  
  const subscription = await findSubscriptionByProviderId("FLUTTERWAVE", subscriptionId);
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {
        status: "ACTIVE",
        currentPeriodStart: readDateFromSeconds(eventData, "current_period_start"),
        currentPeriodEnd: readDateFromSeconds(eventData, "current_period_end"),
      },
    });
  }
}

async function handleFlutterwaveSubscriptionCanceled(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionId = readString(eventData, "subscription_id");
  const subscription = await findSubscriptionByProviderId("FLUTTERWAVE", subscriptionId);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {status: "CANCELED", canceledAt: new Date(), endedAt: new Date()},
    });
  }
}

async function handleFlutterwaveSubscriptionPastDue(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionId = readString(eventData, "subscription_id");
  const subscription = await findSubscriptionByProviderId("FLUTTERWAVE", subscriptionId);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {status: "PAST_DUE", gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)},
    });
  }
}

async function handleFlutterwaveInvoiceCreated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  // Flutterwave generates invoices automatically
}

async function handleFlutterwaveInvoicePaymentFailed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  // Similar to payment failed
}

async function handleFlutterwaveRefundProcessed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const flwRef = readString(eventData, "flw_ref");
  const customerId = readNestedString(eventData, "customer", "id");
  const amount = readNumber(eventData, "amount") / 100;

  const existingTx5 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "FLUTTERWAVE", providerTransactionId: flwRef },
  });
  if (existingTx5) {
    await db.paymentTransaction.update({
      where: { id: existingTx5.id },
      data: {
        status: "REFUNDED",
        amountRefundedCents: Number(readNumber(eventData, "amount")) || 0,
        refundedAt: new Date(),
      },
    });
  } else {
    const refundCustomer = await db.billingCustomer.findFirst({
      where: { workspaceId, provider: "FLUTTERWAVE", providerCustomerId: customerId },
      select: { id: true },
    });
    if (!refundCustomer) throw new Error("Flutterwave refund customer could not be resolved");
    await db.paymentTransaction.create({
      data: {
        workspaceId,
        customerId: refundCustomer.id,
        provider: "FLUTTERWAVE",
        providerTransactionId: flwRef,
        type: "REFUND",
        status: "REFUNDED",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency: (readString(eventData, "currency")) || "USD",
        processedAt: new Date(),
        amountRefundedCents: Number(readNumber(eventData, "amount")) || 0,
        metadata: (toPrismaJsonValue(eventData.meta ?? {})) as Prisma.InputJsonValue,
      },
    });
  }
}

// Stripe event handlers
async function handleStripePaymentSuccess(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const paymentIntentId = readString(eventData, "payment_intent");
  const invoiceId = readString(eventData, "id");
  const amount = readNumber(eventData, "amount_paid") / 100;
  const currency = readString(eventData, "currency");
  const customerId = readString(eventData, "customer");
  const subscriptionId = readString(eventData, "subscription");

  const existingTx6 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "STRIPE", providerTransactionId: paymentIntentId },
  });
  let transaction;
  if (existingTx6) {
    transaction = await db.paymentTransaction.update({
      where: { id: existingTx6.id },
      data: {
        status: "SUCCESS",
        processedAt: new Date(),
        amountCents: Number(readNumber(eventData, "amount")) || 0,
      },
    });
  } else {
    transaction = await db.paymentTransaction.create({
      data: {
        workspaceId,
        subscriptionId: subscriptionId ? (await findSubscriptionByProviderId("STRIPE", subscriptionId))?.id : undefined,
        customerId: ((await db.billingCustomer.findFirst({ where: { workspaceId, providerCustomerId: customerId } }))?.id) as string,
        provider: "STRIPE",
        providerTransactionId: paymentIntentId,
        type: "SUBSCRIPTION_PAYMENT",
        status: "SUCCESS",
        amountCents: Number(readNumber(eventData, "amount")) || 0,
        currency,
        processedAt: new Date(),
        metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
      },
    });
  }

  await db.billingWebhookEvent.update({
    where: {id: webhookEventId},
    data: {transactionId: transaction.id},
  });

  if (invoiceId) {
    const invoice = await findInvoiceByProviderId("STRIPE", invoiceId);
    if (invoice) {
      await db.invoice.update({
        where: {id: invoice.id},
        data: {
          status: "PAID",
          amountPaidCents: invoice.amountPaidCents + readNumber(eventData, "amount_paid"),
          amountDueCents: Math.max(0, invoice.amountDueCents - readNumber(eventData, "amount_paid")),
          paidAt: new Date(),
        },
      });
      await db.billingWebhookEvent.update({
        where: {id: webhookEventId},
        data: {invoiceId: invoice.id},
      });
    }
  }
}

async function handleStripePaymentFailed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const invoiceId = readString(eventData, "id");
  const customerId = readString(eventData, "customer");
  const subscriptionId = readString(eventData, "subscription");
  const amount = readNumber(eventData, "amount_due") / 100;

  const transaction = await db.paymentTransaction.create({
    data: {
      workspaceId,
      subscriptionId: subscriptionId ? (await findSubscriptionByProviderId("STRIPE", subscriptionId))?.id : undefined,
      customerId: ((await db.billingCustomer.findFirst({ where: { workspaceId, providerCustomerId: customerId } }))?.id) as string,
      provider: "STRIPE",
      providerTransactionId: readString(eventData, "payment_intent") || `failed_${Date.now()}`,
      type: "SUBSCRIPTION_PAYMENT",
      status: "FAILED",
      amountCents: Number(readNumber(eventData, "amount")) || 0,
      currency: (readString(eventData, "currency")) || "USD",
      failedAt: new Date(),
      failureReason: readString(asRecord(eventData.last_payment_error), "message") || "Payment failed",
      failureCode: readString(asRecord(eventData.last_payment_error), "code"),
      metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
    },
  });

  await db.billingWebhookEvent.update({
    where: {id: webhookEventId},
    data: {transactionId: transaction.id},
  });

  if (subscriptionId) {
    const subscription = await findSubscriptionByProviderId("STRIPE", subscriptionId);
    if (subscription) {
      await db.workspaceSubscription.update({
        where: {id: subscription.id},
        data: {status: "PAST_DUE", gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)},
      });
    }
  }
}

async function handleStripeSubscriptionCreated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionId = readString(eventData, "id");
  const subscription = await findSubscriptionByProviderId("STRIPE", subscriptionId);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {
        status: "ACTIVE",
        currentPeriodStart: readDateFromSeconds(eventData, "current_period_start"),
        currentPeriodEnd: readDateFromSeconds(eventData, "current_period_end"),
        trialStart: readOptionalDateFromSeconds(eventData, "trial_start"),
        trialEnd: readOptionalDateFromSeconds(eventData, "trial_end"),
      },
    });
  }
}

async function handleStripeSubscriptionUpdated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionId = readString(eventData, "id");
  const subscription = await findSubscriptionByProviderId("STRIPE", subscriptionId);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {
        status: mapStripeSubscriptionStatus(readString(eventData, "status")),
        currentPeriodStart: readDateFromSeconds(eventData, "current_period_start"),
        currentPeriodEnd: readDateFromSeconds(eventData, "current_period_end"),
        cancelAtPeriodEnd: readBoolean(eventData, "cancel_at_period_end"),
        trialStart: readOptionalDateFromSeconds(eventData, "trial_start"),
        trialEnd: readOptionalDateFromSeconds(eventData, "trial_end"),
        quantity: readNumber(eventData, "quantity", 1),
      },
    });
  }
}

async function handleStripeSubscriptionCanceled(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const subscriptionId = readString(eventData, "id");
  const subscription = await findSubscriptionByProviderId("STRIPE", subscriptionId);
  
  if (subscription) {
    await db.workspaceSubscription.update({
      where: {id: subscription.id},
      data: {
        status: "CANCELED",
        canceledAt: readDateFromSeconds(eventData, "canceled_at"),
        endedAt: readDateFromSeconds(eventData, "ended_at"),
      },
    });
  }
}

async function handleStripeInvoiceCreated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const invoiceId = readString(eventData, "id");
  const subscriptionId = readString(eventData, "subscription");
  const customerId = readString(eventData, "customer");

  const subscription = subscriptionId ? await findSubscriptionByProviderId("STRIPE", subscriptionId) : null;
  const customer = await db.billingCustomer.findFirst({
    where: {workspaceId, providerCustomerId: customerId.toString()},
  });

  if (subscription && customer) {
    const existing = await db.invoice.findFirst({
      where: {provider: "STRIPE", providerInvoiceId: invoiceId},
    });

    if (!existing) {
      await db.invoice.create({
        data: {
          workspaceId,
          subscriptionId: subscription.id,
          customerId: customer.id,
          provider: "STRIPE",
          providerInvoiceId: invoiceId,
          number: `STRIPE-${invoiceId}`,
          status: "DRAFT",
          currency: (readString(eventData, "currency")) || "USD",
          subtotalCents: readNumber(eventData, "subtotal"),
          totalCents: readNumber(eventData, "total"),
          amountDueCents: readNumber(eventData, "amount_due"),
          periodStart: readDateFromSeconds(eventData, "period_start"),
          periodEnd: readDateFromSeconds(eventData, "period_end"),
          dueAt: readOptionalDateFromSeconds(eventData, "due_date"),
          metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
        },
      });
    }
  }
}

async function handleStripeInvoiceFinalized(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const invoiceId = readString(eventData, "id");
  const invoice = await findInvoiceByProviderId("STRIPE", invoiceId);
  
  if (invoice) {
    await db.invoice.update({
      where: {id: invoice.id},
      data: {status: "OPEN", issuedAt: new Date()},
    });
  }
}

async function handleStripeRefundProcessed(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const chargeId = readString(eventData, "charge");
  const amount = readNumber(eventData, "amount") / 100;

  const existingTx7 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "STRIPE", providerTransactionId: chargeId },
  });
  if (existingTx7) {
    await db.paymentTransaction.update({
      where: { id: existingTx7.id },
      data: {
        status: "REFUNDED",
        amountRefundedCents: Number(readNumber(eventData, "amount")) || 0,
        refundedAt: new Date(),
      },
    });
  } else {
    const providerCustomerId = readString(eventData, "customer");
    const customer = providerCustomerId
      ? await db.billingCustomer.findFirst({
          where: { workspaceId, provider: "STRIPE", providerCustomerId },
          select: { id: true },
        })
      : null;

    if (customer) {
      await db.paymentTransaction.create({
        data: {
          workspaceId,
          customerId: customer.id,
          provider: "STRIPE",
          providerTransactionId: chargeId,
          type: "REFUND",
          status: "REFUNDED",
          amountCents: Number(readNumber(eventData, "amount")) || 0,
          currency: readString(eventData, "currency") || "USD",
          processedAt: new Date(),
          amountRefundedCents: Number(readNumber(eventData, "amount")) || 0,
          metadata: toPrismaJsonValue(eventData.metadata ?? {}),
        },
      });
    }
  }
}

async function handleStripeChargeback(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const chargeId = readString(eventData, "charge");
  
  const existingTx8 = await db.paymentTransaction.findFirst({
    where: { workspaceId, provider: "STRIPE", providerTransactionId: chargeId },
  });
  if (existingTx8) {
    await db.paymentTransaction.update({
      where: { id: existingTx8.id },
      data: {
        status: "CHARGEBACK",
      },
    });
  } else {
    await db.paymentTransaction.create({
      data: {
        workspaceId,
        provider: "STRIPE",
        providerTransactionId: chargeId,
        customerId: "",
        type: "CHARGE",
        status: "CHARGEBACK",
        amountCents: 0,
        currency: "USD",
        metadata: (toPrismaJsonValue(eventData.metadata ?? {})) as Prisma.InputJsonValue,
      },
    });
  }
}

async function handleStripePaymentMethodAttached(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  // Could store payment method reference
}

async function handleStripeCustomerUpdated(
  workspaceId: string,
  eventData: Record<string, unknown>,
  providerEventId: string,
  webhookEventId: string,
) {
  const customerId = readString(eventData, "id");
  const customer = await db.billingCustomer.findFirst({
    where: {workspaceId, providerCustomerId: customerId.toString()},
  });

  if (customer) {
    await db.billingCustomer.update({
      where: {id: customer.id},
      data: {
        email: readString(eventData, "email"),
        name: readString(eventData, "name"),
        phone: readString(eventData, "phone"),
      },
    });
  }
}

// Event type mappers
function mapPaystackEventType(event: string): WebhookEventType {
  switch (event) {
    case "charge.success": return "PAYMENT_SUCCESS";
    case "charge.failed": return "PAYMENT_FAILED";
    case "subscription.create": return "SUBSCRIPTION_CREATED";
    case "subscription.disable": return "SUBSCRIPTION_CANCELED";
    case "subscription.enable": return "SUBSCRIPTION_RENEWED";
    case "subscription.not_renew": return "SUBSCRIPTION_PAST_DUE";
    case "invoice.create": return "INVOICE_CREATED";
    case "invoice.payment_failed": return "INVOICE_FAILED";
    case "transfer.success": return "REFUND_PROCESSED";
    default: return "PAYMENT_SUCCESS";
  }
}

function mapFlutterwaveEventType(event: string): WebhookEventType {
  switch (event) {
    case "charge.completed": return "PAYMENT_SUCCESS";
    case "charge.failed": return "PAYMENT_FAILED";
    case "subscription.created": return "SUBSCRIPTION_CREATED";
    case "subscription.cancelled": return "SUBSCRIPTION_CANCELED";
    case "subscription.retry": return "SUBSCRIPTION_PAST_DUE";
    case "invoice.created": return "INVOICE_CREATED";
    case "invoice.payment_failed": return "INVOICE_FAILED";
    case "transfer.completed": return "REFUND_PROCESSED";
    default: return "PAYMENT_SUCCESS";
  }
}

function mapStripeEventType(event: string): WebhookEventType {
  switch (event) {
    case "invoice.payment_succeeded": return "PAYMENT_SUCCESS";
    case "invoice.payment_failed": return "PAYMENT_FAILED";
    case "customer.subscription.created": return "SUBSCRIPTION_CREATED";
    case "customer.subscription.updated": return "SUBSCRIPTION_UPDATED";
    case "customer.subscription.deleted": return "SUBSCRIPTION_CANCELED";
    case "customer.subscription.trial_will_end": return "SUBSCRIPTION_RENEWED";
    case "invoice.payment_action_required": return "SUBSCRIPTION_PAST_DUE";
    case "charge.refunded": return "REFUND_PROCESSED";
    case "radar.early_fraud_warning.created": return "CHARGEBACK_RECEIVED";
    case "invoice.created": return "INVOICE_CREATED";
    case "invoice.finalized": return "INVOICE_PAID";
    case "payment_method.attached": return "MANDATE_UPDATED";
    case "customer.updated": return "CUSTOMER_UPDATED";
    default: return "PAYMENT_SUCCESS";
  }
}

function mapStripeSubscriptionStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active": return "ACTIVE";
    case "trialing": return "TRIALING";
    case "past_due": return "PAST_DUE";
    case "canceled": return "CANCELED";
    case "paused": return "PAUSED";
    case "incomplete": return "INCOMPLETE";
    case "incomplete_expired": return "EXPIRED";
    case "unpaid": return "PAST_DUE";
    default: return "INCOMPLETE";
  }
}
