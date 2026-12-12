import "server-only";
import {createHmac, timingSafeEqual} from "node:crypto";
import {
  PaymentProvider,
  BillingInterval,
  SubscriptionStatus,
  TransactionStatus,
  PaymentMethodType,
  ProviderCustomer,
  ProviderPaymentMethod,
  ProviderSubscription,
  ProviderInvoice,
  ProviderTransaction,
  CheckoutSession,
  PortalSession,
  WebhookEvent,
  Price,
  Product,
} from "./types";

const PAYSTACK_BASE_URL = "https://api.paystack.co";

function mapPaystackSubscriptionStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active": return "ACTIVE";
    case "paused": return "PAUSED";
    case "cancelled": return "CANCELED";
    case "non_renewing": return "PAST_DUE";
    case "on_trial": return "TRIALING";
    default: return "INCOMPLETE";
  }
}

function mapPaystackTransactionStatus(status: string): TransactionStatus {
  switch (status) {
    case "success": return "SUCCESS";
    case "pending": return "PENDING";
    case "failed": return "FAILED";
    case "abandoned": return "VOIDED";
    case "reversed": return "REFUNDED";
    default: return "PENDING";
  }
}

function mapPaystackPaymentMethodType(channel: string): PaymentMethodType {
  switch (channel) {
    case "card": return "CARD";
    case "bank_transfer": return "BANK_TRANSFER";
    case "mobile_money": return "MOBILE_MONEY";
    case "ussd": return "USSD";
    case "bank": return "BANK_ACCOUNT";
    default: return "OTHER";
  }
}

export class PaystackProvider {
  private secretKey: string;
  private publicKey: string;
  private webhookSecret: string;

  constructor(secretKey: string, publicKey: string, webhookSecret: string) {
    this.secretKey = secretKey;
    this.publicKey = publicKey;
    this.webhookSecret = webhookSecret;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${PAYSTACK_BASE_URL}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.secretKey}`,
      "Content-Type": "application/json",
    };

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json();

    if (!response.ok || data.status === false) {
      throw new Error(data.message || `Paystack API error: ${response.status}`);
    }

    return data.data;
  }

  // Customer management
  async createCustomer(
    email: string,
    name?: string,
    phone?: string,
    metadata?: Record<string, unknown>,
  ): Promise<ProviderCustomer> {
    const data = await this.request<{
      id: number;
      email: string;
      customer_code: string;
      first_name?: string;
      last_name?: string;
      phone?: string;
      metadata?: Record<string, unknown>;
    }>("POST", "/customer", {email, first_name: name, phone, metadata});

    return {
      id: data.customer_code,
      email: data.email,
      name: [data.first_name, data.last_name].filter(Boolean).join(" ") || undefined,
      phone: data.phone,
      metadata: data.metadata,
    };
  }

  async getCustomer(customerId: string): Promise<ProviderCustomer> {
    const data = await this.request<{
      id: number;
      email: string;
      customer_code: string;
      first_name?: string;
      last_name?: string;
      phone?: string;
      metadata?: Record<string, unknown>;
    }>("GET", `/customer/${customerId}`);

    return {
      id: data.customer_code,
      email: data.email,
      name: [data.first_name, data.last_name].filter(Boolean).join(" ") || undefined,
      phone: data.phone,
      metadata: data.metadata,
    };
  }

  async updateCustomer(
    customerId: string,
    updates: {name?: string; phone?: string; email?: string; metadata?: Record<string, unknown>},
  ): Promise<ProviderCustomer> {
    const data = await this.request<{
      id: number;
      email: string;
      customer_code: string;
      first_name?: string;
      last_name?: string;
      phone?: string;
      metadata?: Record<string, unknown>;
    }>("PUT", `/customer/${customerId}`, updates);

    return {
      id: data.customer_code,
      email: data.email,
      name: [data.first_name, data.last_name].filter(Boolean).join(" ") || undefined,
      phone: data.phone,
      metadata: data.metadata,
    };
  }

  // Payment methods
  async listPaymentMethods(customerId: string): Promise<ProviderPaymentMethod[]> {
    // Paystack doesn't have a direct "list payment methods" endpoint for customers
    // Payment methods are typically associated with transactions
    return [];
  }

  // Products and Prices
  async createProduct(
    name: string,
    description?: string,
    metadata?: Record<string, unknown>,
  ): Promise<Product> {
    const data = await this.request<{
      id: number;
      name: string;
      description?: string;
      product_code: string;
      active: boolean;
      metadata?: Record<string, unknown>;
    }>("POST", "/product", {name, description, metadata});

    return {
      id: data.product_code,
      name: data.name,
      description: data.description,
      metadata: data.metadata,
      active: data.active,
    };
  }

  async createPrice(
    productId: string,
    amount: number,
    currency: string,
    interval: BillingInterval,
    metadata?: Record<string, unknown>,
  ): Promise<Price> {
    // Paystack uses plans for recurring billing
    const data = await this.request<{
      id: number;
      plan_code: string;
      name: string;
      amount: number;
      interval: string;
      currency: string;
      metadata?: Record<string, unknown>;
    }>("POST", "/plan", {
      name: `${productId} ${interval}`,
      amount: Math.round(amount * 100), // Paystack expects kobo/cents
      interval: interval.toLowerCase(),
      currency: currency.toUpperCase(),
      metadata,
    });

    return {
      id: data.plan_code,
      productId,
      amount: data.amount,
      currency: data.currency,
      interval: data.interval.toUpperCase() as BillingInterval,
      intervalCount: 1,
      metadata: data.metadata,
    };
  }

  // Subscriptions
  async createSubscription(
    customerId: string,
    priceId: string,
    trialDays?: number,
    metadata?: Record<string, unknown>,
  ): Promise<ProviderSubscription> {
    const data = await this.request<{
      id: number;
      subscription_code: string;
      email: string;
      plan: {plan_code: string};
      status: string;
      start: number;
      next_payment_date: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("POST", "/subscription", {
      customer: customerId,
      plan: priceId,
      trial_days: trialDays,
      metadata,
    });

    return {
      id: data.subscription_code,
      customerId: data.email, // Paystack uses email for customer reference
      status: mapPaystackSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.start * 1000),
      currentPeriodEnd: new Date(data.next_payment_date * 1000),
      trialStart: undefined,
      trialEnd: undefined,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      endedAt: undefined,
      quantity: data.quantity,
      priceId: data.plan.plan_code,
      metadata: data.metadata,
    };
  }

  async getSubscription(subscriptionId: string): Promise<ProviderSubscription> {
    const data = await this.request<{
      id: number;
      subscription_code: string;
      email: string;
      plan: {plan_code: string};
      status: string;
      start: number;
      next_payment_date: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("GET", `/subscription/${subscriptionId}`);

    return {
      id: data.subscription_code,
      customerId: data.email,
      status: mapPaystackSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.start * 1000),
      currentPeriodEnd: new Date(data.next_payment_date * 1000),
      trialStart: undefined,
      trialEnd: undefined,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      endedAt: undefined,
      quantity: data.quantity,
      priceId: data.plan.plan_code,
      metadata: data.metadata,
    };
  }

  async cancelSubscription(
    subscriptionId: string,
    atPeriodEnd: boolean = true,
  ): Promise<ProviderSubscription> {
    const data = await this.request<{
      id: number;
      subscription_code: string;
      email: string;
      plan: {plan_code: string};
      status: string;
      start: number;
      next_payment_date: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("POST", `/subscription/${subscriptionId}/disable`, {
      code: subscriptionId,
      token: atPeriodEnd ? "at_period_end" : "now",
    });

    return {
      id: data.subscription_code,
      customerId: data.email,
      status: mapPaystackSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.start * 1000),
      currentPeriodEnd: new Date(data.next_payment_date * 1000),
      trialStart: undefined,
      trialEnd: undefined,
      cancelAtPeriodEnd: atPeriodEnd,
      canceledAt: atPeriodEnd ? undefined : new Date(),
      endedAt: atPeriodEnd ? undefined : new Date(),
      quantity: data.quantity,
      priceId: data.plan.plan_code,
      metadata: data.metadata,
    };
  }

  async updateSubscription(_subscriptionId: string, _updates: {priceId?: string; quantity?: number; metadata?: Record<string, unknown>}): Promise<ProviderSubscription> {
    throw new Error("Subscription plan updates are not supported by this provider.");
  }

  async resumeSubscription(subscriptionId: string): Promise<ProviderSubscription> {
    const data = await this.request<{
      id: number;
      subscription_code: string;
      email: string;
      plan: {plan_code: string};
      status: string;
      start: number;
      next_payment_date: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("POST", `/subscription/${subscriptionId}/enable`, {
      code: subscriptionId,
    });

    return {
      id: data.subscription_code,
      customerId: data.email,
      status: mapPaystackSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.start * 1000),
      currentPeriodEnd: new Date(data.next_payment_date * 1000),
      trialStart: undefined,
      trialEnd: undefined,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      endedAt: undefined,
      quantity: data.quantity,
      priceId: data.plan.plan_code,
      metadata: data.metadata,
    };
  }

  // Checkout
  async createCheckoutSession(
    customerId: string,
    priceId: string,
    successUrl: string,
    cancelUrl: string,
    metadata?: Record<string, unknown>,
  ): Promise<CheckoutSession> {
    // For Paystack, we initialize a transaction for the first payment
    // Recurring is handled via subscription
    const data = await this.request<{
      authorization_url: string;
      access_code: string;
      reference: string;
    }>("POST", "/transaction/initialize", {
      email: customerId,
      plan: priceId,
      callback_url: successUrl,
      cancel_action: cancelUrl,
      metadata,
    });

    return {
      id: data.reference,
      url: data.authorization_url,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    };
  }

  async createBillingPortalSession(
    customerId: string,
    returnUrl: string,
  ): Promise<PortalSession> {
    // Paystack doesn't have a built-in billing portal
    // Return a URL to the dashboard where customers can manage subscriptions
    return {
      url: `https://dashboard.paystack.com/${customerId}`,
    };
  }

  // Invoices
  async createInvoice(
    customerId: string,
    subscriptionId: string,
    periodStart: Date,
    periodEnd: Date,
    metadata?: Record<string, unknown>,
  ): Promise<ProviderInvoice> {
    // Paystack doesn't have explicit invoice creation for subscriptions
    // Invoices are generated automatically for subscription charges
    throw new Error("Paystack does not support manual invoice creation for subscriptions");
  }

  async getInvoice(invoiceId: string): Promise<ProviderInvoice> {
    throw new Error("Paystack does not support invoice retrieval by ID");
  }

  async finalizeInvoice(invoiceId: string): Promise<ProviderInvoice> {
    throw new Error("Paystack does not support manual invoice finalization");
  }

  // Transactions
  async getTransaction(transactionId: string): Promise<ProviderTransaction> {
    const data = await this.request<{
      id: number;
      reference: string;
      amount: number;
      currency: string;
      status: string;
      customer: {email: string; customer_code: string};
      plan?: {plan_code: string};
      paid_at?: string;
      channel: string;
      metadata?: Record<string, unknown>;
    }>("GET", `/transaction/${transactionId}`);

    return {
      id: data.reference,
      customerId: data.customer.customer_code,
      subscriptionId: data.plan?.plan_code,
      amount: data.amount / 100,
      currency: data.currency,
      status: mapPaystackTransactionStatus(data.status),
      type: "CHARGE",
      paymentMethodId: undefined,
      failureReason: data.status === "failed" ? "Payment failed" : undefined,
      metadata: data.metadata,
      createdAt: new Date(data.paid_at || Date.now()),
      processedAt: data.paid_at ? new Date(data.paid_at) : undefined,
    };
  }

  async verifyTransaction(reference: string): Promise<ProviderTransaction> {
    return this.getTransaction(reference);
  }

  async refundTransaction(
    transactionId: string,
    amount?: number,
    reason?: string,
  ): Promise<ProviderTransaction> {
    const data = await this.request<{
      id: number;
      reference: string;
      amount: number;
      currency: string;
      status: string;
      customer: {email: string; customer_code: string};
      metadata?: Record<string, unknown>;
    }>("POST", "/refund", {
      transaction: transactionId,
      amount: amount ? Math.round(amount * 100) : undefined,
      customer_note: reason,
    });

    return {
      id: data.reference,
      customerId: data.customer.customer_code,
      amount: data.amount / 100,
      currency: data.currency,
      status: "REFUNDED",
      type: "REFUND",
      metadata: data.metadata,
      createdAt: new Date(),
      processedAt: new Date(),
    };
  }

  // Webhooks
  verifyWebhookSignature(payload: string, signature: string): boolean {
    const expected = createHmac("sha512", this.webhookSecret)
      .update(payload, "utf8")
      .digest("hex");
    
    const sigBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expected, "hex");
    
    return sigBuffer.length === expectedBuffer.length && timingSafeEqual(sigBuffer, expectedBuffer);
  }

  parseWebhookEvent(payload: string): WebhookEvent {
    const event = JSON.parse(payload);
    
    let type: string;
    switch (event.event) {
      case "charge.success":
        type = "PAYMENT_SUCCESS";
        break;
      case "charge.failed":
        type = "PAYMENT_FAILED";
        break;
      case "subscription.create":
        type = "SUBSCRIPTION_CREATED";
        break;
      case "subscription.disable":
        type = "SUBSCRIPTION_CANCELED";
        break;
      case "subscription.enable":
        type = "SUBSCRIPTION_RENEWED";
        break;
      case "subscription.not_renew":
        type = "SUBSCRIPTION_PAST_DUE";
        break;
      case "invoice.create":
        type = "INVOICE_CREATED";
        break;
      case "invoice.payment_failed":
        type = "INVOICE_FAILED";
        break;
      case "transfer.success":
        type = "REFUND_PROCESSED";
        break;
      default:
        type = "UNKNOWN";
    }

    return {
      id: event.data?.id?.toString() || event.data?.reference || `paystack_${Date.now()}`,
      type,
      data: event.data,
      createdAt: new Date(event.createdAt || Date.now()),
      provider: "PAYSTACK",
    };
  }
}
