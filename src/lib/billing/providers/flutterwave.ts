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

const FLUTTERWAVE_BASE_URL = "https://api.flutterwave.com/v3";

function mapFlutterwaveSubscriptionStatus(status: string): SubscriptionStatus {
  switch (status.toLowerCase()) {
    case "active": return "ACTIVE";
    case "paused": return "PAUSED";
    case "cancelled": return "CANCELED";
    case "expired": return "EXPIRED";
    case "pending": return "INCOMPLETE";
    default: return "INCOMPLETE";
  }
}

function mapFlutterwaveTransactionStatus(status: string): TransactionStatus {
  switch (status.toLowerCase()) {
    case "successful": return "SUCCESS";
    case "pending": return "PENDING";
    case "failed": return "FAILED";
    case "cancelled": return "VOIDED";
    case "refunded": return "REFUNDED";
    default: return "PENDING";
  }
}

function mapFlutterwavePaymentMethodType(type: string): PaymentMethodType {
  switch (type.toLowerCase()) {
    case "card": return "CARD";
    case "banktransfer": return "BANK_TRANSFER";
    case "mobilemoney": return "MOBILE_MONEY";
    case "ussd": return "USSD";
    case "bank": return "BANK_ACCOUNT";
    default: return "OTHER";
  }
}

export class FlutterwaveProvider {
  private secretKey: string;
  private publicKey: string;
  private webhookSecret: string;
  private encryptionKey?: string;

  constructor(
    secretKey: string,
    publicKey: string,
    webhookSecret: string,
    encryptionKey?: string,
  ) {
    this.secretKey = secretKey;
    this.publicKey = publicKey;
    this.webhookSecret = webhookSecret;
    this.encryptionKey = encryptionKey;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${FLUTTERWAVE_BASE_URL}${path}`;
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

    if (!response.ok || data.status === "error") {
      throw new Error(data.message || `Flutterwave API error: ${response.status}`);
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
      name: string;
      phone_number?: string;
      customer_id: string;
      metadata?: Record<string, unknown>;
    }>("POST", "/customers", {email, name, phone_number: phone, metadata});

    return {
      id: data.customer_id,
      email: data.email,
      name: data.name,
      phone: data.phone_number,
      metadata: data.metadata,
    };
  }

  async getCustomer(customerId: string): Promise<ProviderCustomer> {
    const data = await this.request<{
      id: number;
      email: string;
      name: string;
      phone_number?: string;
      customer_id: string;
      metadata?: Record<string, unknown>;
    }>("GET", `/customers/${customerId}`);

    return {
      id: data.customer_id,
      email: data.email,
      name: data.name,
      phone: data.phone_number,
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
      name: string;
      phone_number?: string;
      customer_id: string;
      metadata?: Record<string, unknown>;
    }>("PUT", `/customers/${customerId}`, updates);

    return {
      id: data.customer_id,
      email: data.email,
      name: data.name,
      phone: data.phone_number,
      metadata: data.metadata,
    };
  }

  // Payment methods - Flutterwave uses saved cards/accounts
  async listPaymentMethods(customerId: string): Promise<ProviderPaymentMethod[]> {
    // Flutterwave doesn't have a direct list payment methods endpoint
    return [];
  }

  // Products and Prices (Plans)
  async createProduct(
    name: string,
    description?: string,
    metadata?: Record<string, unknown>,
  ): Promise<Product> {
    // Flutterwave uses payment plans for recurring billing
    const data = await this.request<{
      id: number;
      name: string;
      description?: string;
      plan_id: number;
      metadata?: Record<string, unknown>;
    }>("POST", "/payment-plans", {
      name,
      description,
      interval: "monthly", // Required field
      duration: 1,
      amount: 0, // Amount set on subscription creation
      currency: "NGN",
      metadata,
    });

    return {
      id: data.plan_id.toString(),
      name: data.name,
      description: data.description,
      metadata: data.metadata,
      active: true,
    };
  }

  async createPrice(
    productId: string,
    amount: number,
    currency: string,
    interval: BillingInterval,
    metadata?: Record<string, unknown>,
  ): Promise<Price> {
    // Update the plan with the actual amount
    const data = await this.request<{
      id: number;
      name: string;
      amount: number;
      interval: string;
      currency: string;
      plan_id: number;
      metadata?: Record<string, unknown>;
    }>("PUT", `/payment-plans/${productId}`, {
      amount: Math.round(amount * 100), // Flutterwave expects kobo
      interval: interval.toLowerCase(),
      currency: currency.toUpperCase(),
      metadata,
    });

    return {
      id: data.plan_id.toString(),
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
      subscription_id: string;
      customer: {id: string; email: string};
      plan: {id: number; plan_id: number};
      status: string;
      current_period_start: number;
      current_period_end: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("POST", "/subscriptions", {
      customer: customerId,
      plan: priceId,
      trial_days: trialDays,
      metadata,
    });

    return {
      id: data.subscription_id,
      customerId: data.customer.id,
      status: mapFlutterwaveSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.current_period_start * 1000),
      currentPeriodEnd: new Date(data.current_period_end * 1000),
      trialStart: trialDays ? new Date() : undefined,
      trialEnd: trialDays ? new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000) : undefined,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      endedAt: undefined,
      quantity: data.quantity,
      priceId: data.plan.plan_id.toString(),
      metadata: data.metadata,
    };
  }

  async getSubscription(subscriptionId: string): Promise<ProviderSubscription> {
    const data = await this.request<{
      id: number;
      subscription_id: string;
      customer: {id: string; email: string};
      plan: {id: number; plan_id: number};
      status: string;
      current_period_start: number;
      current_period_end: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("GET", `/subscriptions/${subscriptionId}`);

    return {
      id: data.subscription_id,
      customerId: data.customer.id,
      status: mapFlutterwaveSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.current_period_start * 1000),
      currentPeriodEnd: new Date(data.current_period_end * 1000),
      trialStart: undefined,
      trialEnd: undefined,
      cancelAtPeriodEnd: false,
      canceledAt: undefined,
      endedAt: undefined,
      quantity: data.quantity,
      priceId: data.plan.plan_id.toString(),
      metadata: data.metadata,
    };
  }

  async cancelSubscription(
    subscriptionId: string,
    atPeriodEnd: boolean = true,
  ): Promise<ProviderSubscription> {
    const data = await this.request<{
      id: number;
      subscription_id: string;
      customer: {id: string; email: string};
      plan: {id: number; plan_id: number};
      status: string;
      current_period_start: number;
      current_period_end: number;
      quantity: number;
      metadata?: Record<string, unknown>;
    }>("DELETE", `/subscriptions/${subscriptionId}`);

    return {
      id: data.subscription_id,
      customerId: data.customer.id,
      status: mapFlutterwaveSubscriptionStatus(data.status),
      currentPeriodStart: new Date(data.current_period_start * 1000),
      currentPeriodEnd: new Date(data.current_period_end * 1000),
      trialStart: undefined,
      trialEnd: undefined,
      cancelAtPeriodEnd: atPeriodEnd,
      canceledAt: atPeriodEnd ? undefined : new Date(),
      endedAt: atPeriodEnd ? undefined : new Date(),
      quantity: data.quantity,
      priceId: data.plan.plan_id.toString(),
      metadata: data.metadata,
    };
  }

  async updateSubscription(_subscriptionId: string, _updates: {priceId?: string; quantity?: number; metadata?: Record<string, unknown>}): Promise<ProviderSubscription> {
    throw new Error("Subscription plan updates are not supported by this provider.");
  }

  async resumeSubscription(subscriptionId: string): Promise<ProviderSubscription> {
    // Flutterwave doesn't have a direct resume endpoint
    // You'd typically create a new subscription
    throw new Error("Flutterwave does not support subscription resume via API");
  }

  // Checkout
  async createCheckoutSession(
    customerId: string,
    priceId: string,
    successUrl: string,
    cancelUrl: string,
    metadata?: Record<string, unknown>,
  ): Promise<CheckoutSession> {
    // Get customer details
    const customer = await this.getCustomer(customerId);
    
    const data = await this.request<{
      link: string;
      tx_ref: string;
    }>("POST", "/payments", {
      tx_ref: `sub_${priceId}_${Date.now()}`,
      amount: 0, // Amount comes from plan
      currency: "NGN",
      redirect_url: successUrl,
      customer: {email: customer.email, name: customer.name},
      meta: {plan: priceId, ...metadata},
      payment_plan: parseInt(priceId),
    });

    return {
      id: data.tx_ref,
      url: data.link,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };
  }

  async createBillingPortalSession(
    customerId: string,
    returnUrl: string,
  ): Promise<PortalSession> {
    return {
      url: `https://dashboard.flutterwave.com/customers/${customerId}`,
    };
  }

  // Invoices - Flutterwave generates invoices automatically for subscriptions
  async createInvoice(
    customerId: string,
    subscriptionId: string,
    periodStart: Date,
    periodEnd: Date,
    metadata?: Record<string, unknown>,
  ): Promise<ProviderInvoice> {
    throw new Error("Flutterwave does not support manual invoice creation");
  }

  async getInvoice(invoiceId: string): Promise<ProviderInvoice> {
    throw new Error("Flutterwave does not support invoice retrieval by ID");
  }

  async finalizeInvoice(invoiceId: string): Promise<ProviderInvoice> {
    throw new Error("Flutterwave does not support manual invoice finalization");
  }

  // Transactions
  async getTransaction(transactionId: string): Promise<ProviderTransaction> {
    const data = await this.request<{
      id: number;
      tx_ref: string;
      flw_ref: string;
      amount: number;
      currency: string;
      status: string;
      customer: {id: string; email: string};
      payment_plan?: number;
      paid_at?: string;
      payment_type: string;
      meta?: Record<string, unknown>;
    }>("GET", `/transactions/${transactionId}/verify`);

    return {
      id: data.flw_ref,
      customerId: data.customer.id,
      subscriptionId: data.payment_plan?.toString(),
      amount: data.amount / 100,
      currency: data.currency,
      status: mapFlutterwaveTransactionStatus(data.status),
      type: "CHARGE",
      paymentMethodId: undefined,
      failureReason: data.status === "failed" ? "Payment failed" : undefined,
      metadata: data.meta,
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
      flw_ref: string;
      amount: number;
      currency: string;
      status: string;
      customer: {id: string; email: string};
      meta?: Record<string, unknown>;
    }>("POST", "/refunds", {
      flw_ref: transactionId,
      amount: amount ? Math.round(amount * 100) : undefined,
      customer_note: reason,
    });

    return {
      id: data.flw_ref,
      customerId: data.customer.id,
      amount: data.amount / 100,
      currency: data.currency,
      status: "REFUNDED",
      type: "REFUND",
      metadata: data.meta,
      createdAt: new Date(),
      processedAt: new Date(),
    };
  }

  // Webhooks
  verifyWebhookSignature(payload: string, signature: string): boolean {
    const secretHash = createHmac("sha256", this.webhookSecret)
      .update(payload, "utf8")
      .digest("hex");
    
    const sigBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(secretHash, "hex");
    
    return sigBuffer.length === expectedBuffer.length && timingSafeEqual(sigBuffer, expectedBuffer);
  }

  parseWebhookEvent(payload: string): WebhookEvent {
    const event = JSON.parse(payload);
    
    let type: string;
    switch (event.event) {
      case "charge.completed":
        type = "PAYMENT_SUCCESS";
        break;
      case "charge.failed":
        type = "PAYMENT_FAILED";
        break;
      case "subscription.created":
        type = "SUBSCRIPTION_CREATED";
        break;
      case "subscription.cancelled":
        type = "SUBSCRIPTION_CANCELED";
        break;
      case "subscription.retry":
        type = "SUBSCRIPTION_PAST_DUE";
        break;
      case "invoice.created":
        type = "INVOICE_CREATED";
        break;
      case "invoice.payment_failed":
        type = "INVOICE_FAILED";
        break;
      case "transfer.completed":
        type = "REFUND_PROCESSED";
        break;
      default:
        type = "UNKNOWN";
    }

    return {
      id: event.data?.id?.toString() || event.data?.flw_ref || `flutterwave_${Date.now()}`,
      type,
      data: event.data,
      createdAt: new Date(event.created_at || Date.now()),
      provider: "FLUTTERWAVE",
    };
  }
}
