import "server-only";
import {createHmac, timingSafeEqual} from "node:crypto";
import Stripe from "stripe";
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

function mapStripeSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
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

function mapStripePaymentIntentStatus(status: Stripe.PaymentIntent.Status): TransactionStatus {
  switch (status) {
    case "succeeded": return "SUCCESS";
    case "processing": return "PROCESSING";
    case "requires_payment_method":
    case "requires_confirmation":
    case "requires_action":
    case "requires_capture":
      return "PENDING";
    case "canceled": return "VOIDED";
    default: return "PENDING";
  }
}

function mapStripeChargeStatus(status: Stripe.Charge.Status): TransactionStatus {
  switch (status) {
    case "succeeded": return "SUCCESS";
    case "pending": return "PENDING";
    case "failed": return "FAILED";
    default: return "PENDING";
  }
}

function mapStripePaymentMethodType(type: Stripe.PaymentMethod.Type): PaymentMethodType {
  switch (type) {
    case "card": return "CARD";
    case "us_bank_account": return "BANK_ACCOUNT";
    case "sepa_debit": return "BANK_TRANSFER";
    case "bacs_debit": return "BANK_TRANSFER";
    case "acss_debit": return "BANK_TRANSFER";
    case "paynow": return "BANK_TRANSFER";
    case "promptpay": return "MOBILE_MONEY";
    case "oxxo": return "OTHER";
    case "konbini": return "OTHER";
    case "wechat_pay": return "WALLET";
    case "alipay": return "WALLET";
    case "afterpay_clearpay": return "OTHER";
    case "affirm": return "OTHER";
    case "klarna": return "OTHER";
    case "customer_balance": return "WALLET";
    case "cashapp": return "WALLET";
    case "link": return "CARD";
    default: return "OTHER";
  }
}

export class StripeProvider {
  private stripe: Stripe;
  private webhookSecret: string;

  constructor(secretKey: string, webhookSecret: string, apiVersion?: string) {
    this.stripe = new Stripe(secretKey, {
      apiVersion: apiVersion as Stripe.LatestApiVersion || "2024-04-10",
      typescript: true,
    });
    this.webhookSecret = webhookSecret;
  }

  // Customer management
  async createCustomer(
    email: string,
    name?: string,
    phone?: string,
    metadata?: Record<string, unknown>,
  ): Promise<ProviderCustomer> {
    const customer = await this.stripe.customers.create({
      email,
      name,
      phone,
      metadata: metadata as Record<string, string>,
    });

    return {
      id: customer.id,
      email: customer.email ?? "",
      name: customer.name ?? undefined,
      phone: customer.phone ?? undefined,
      metadata: customer.metadata,
    };
  }

  async getCustomer(customerId: string): Promise<ProviderCustomer> {
    const customer = await this.stripe.customers.retrieve(customerId);
    
    if (customer.deleted) {
      throw new Error("Customer not found");
    }

    return {
      id: customer.id,
      email: customer.email ?? "",
      name: customer.name ?? undefined,
      phone: customer.phone ?? undefined,
      metadata: customer.metadata,
    };
  }

  async updateCustomer(
    customerId: string,
    updates: {name?: string; phone?: string; email?: string; metadata?: Record<string, unknown>},
  ): Promise<ProviderCustomer> {
    const customer = await this.stripe.customers.update(customerId, {
      name: updates.name,
      phone: updates.phone,
      email: updates.email,
      metadata: updates.metadata as Record<string, string> | undefined,
    });

    return {
      id: customer.id,
      email: customer.email ?? "",
      name: customer.name ?? undefined,
      phone: customer.phone ?? undefined,
      metadata: customer.metadata,
    };
  }

  // Payment methods
  async listPaymentMethods(customerId: string): Promise<ProviderPaymentMethod[]> {
    const methods = await this.stripe.paymentMethods.list({
      customer: customerId,
      type: "card",
    });

    return methods.data.map((pm) => ({
      id: pm.id,
      type: mapStripePaymentMethodType(pm.type),
      brand: pm.card?.brand,
      last4: pm.card?.last4,
      expMonth: pm.card?.exp_month ?? undefined,
      expYear: pm.card?.exp_year ?? undefined,
      metadata: pm.metadata ?? undefined,
    }));
  }

  async attachPaymentMethod(customerId: string, paymentMethodId: string): Promise<ProviderPaymentMethod> {
    const pm = await this.stripe.paymentMethods.attach(paymentMethodId, {
      customer: customerId,
    });

    return {
      id: pm.id,
      type: mapStripePaymentMethodType(pm.type),
      brand: pm.card?.brand,
      last4: pm.card?.last4,
      expMonth: pm.card?.exp_month ?? undefined,
      expYear: pm.card?.exp_year ?? undefined,
      metadata: pm.metadata ?? undefined,
    };
  }

  async detachPaymentMethod(paymentMethodId: string): Promise<void> {
    await this.stripe.paymentMethods.detach(paymentMethodId);
  }

  // Products and Prices
  async createProduct(
    name: string,
    description?: string,
    metadata?: Record<string, unknown>,
  ): Promise<Product> {
    const product = await this.stripe.products.create({
      name,
      description,
      metadata: metadata as Record<string, string>,
    });

    return {
      id: product.id,
      name: product.name,
      description: product.description ?? undefined,
      metadata: product.metadata,
      active: product.active,
    };
  }

  async createPrice(
    productId: string,
    amount: number,
    currency: string,
    interval: BillingInterval,
    metadata?: Record<string, unknown>,
  ): Promise<Price> {
    const price = await this.stripe.prices.create({
      product: productId,
      unit_amount: Math.round(amount * 100),
      currency: currency.toLowerCase(),
      recurring: {
        interval: interval.toLowerCase() as Stripe.PriceCreateParams.Recurring.Interval,
        interval_count: 1,
      },
      metadata: metadata as Record<string, string>,
    });

    return {
      id: price.id,
      productId: price.product as string,
      amount: price.unit_amount ?? 0,
      currency: price.currency,
      interval: price.recurring?.interval.toUpperCase() as BillingInterval,
      intervalCount: price.recurring?.interval_count ?? 1,
      metadata: price.metadata,
    };
  }

  // Subscriptions
  async createSubscription(
    customerId: string,
    priceId: string,
    trialDays?: number,
    metadata?: Record<string, unknown>,
    paymentMethodId?: string,
  ): Promise<ProviderSubscription> {
    const subscription = await this.stripe.subscriptions.create({
      customer: customerId,
      items: [{price: priceId}],
      trial_period_days: trialDays,
      metadata: metadata as Record<string, string> | undefined,
      default_payment_method: paymentMethodId,
      expand: ["latest_invoice.payment_intent"],
    });

    return this.mapSubscription(subscription);
  }

  async getSubscription(subscriptionId: string): Promise<ProviderSubscription> {
    const subscription = await this.stripe.subscriptions.retrieve(subscriptionId);
    return this.mapSubscription(subscription);
  }

  async cancelSubscription(
    subscriptionId: string,
    atPeriodEnd: boolean = true,
  ): Promise<ProviderSubscription> {
    const subscription = atPeriodEnd
      ? await this.stripe.subscriptions.update(subscriptionId, {
          cancel_at_period_end: true,
        })
      : await this.stripe.subscriptions.cancel(subscriptionId);

    return this.mapSubscription(subscription);
  }

  async resumeSubscription(subscriptionId: string): Promise<ProviderSubscription> {
    const subscription = await this.stripe.subscriptions.update(subscriptionId, {
      cancel_at_period_end: false,
    });
    return this.mapSubscription(subscription);
  }

  async updateSubscription(
    subscriptionId: string,
    updates: {priceId?: string; quantity?: number; metadata?: Record<string, unknown>},
  ): Promise<ProviderSubscription> {
    const updateParams: Stripe.SubscriptionUpdateParams = {};
    if (updates.priceId || updates.quantity !== undefined) {
      const subscription = await this.stripe.subscriptions.retrieve(subscriptionId);
      const item = subscription.items.data[0];
      if (!item) throw new Error("Stripe subscription has no billable item");
      updateParams.items = [{
        id: item.id,
        ...(updates.priceId ? { price: updates.priceId } : {}),
        ...(updates.quantity !== undefined ? { quantity: updates.quantity } : {}),
      }];
    }
    
    if (updates.metadata) {
      updateParams.metadata = updates.metadata as Record<string, string>;
    }

    const subscription = await this.stripe.subscriptions.update(subscriptionId, updateParams);
    return this.mapSubscription(subscription);
  }

  private mapSubscription(sub: Stripe.Subscription): ProviderSubscription {
    const item = sub.items.data[0];
    const price = item?.price;
    
    return {
      id: sub.id,
      customerId: sub.customer as string,
      status: mapStripeSubscriptionStatus(sub.status),
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
      trialStart: sub.trial_start ? new Date(sub.trial_start * 1000) : undefined,
      trialEnd: sub.trial_end ? new Date(sub.trial_end * 1000) : undefined,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      canceledAt: sub.canceled_at ? new Date(sub.canceled_at * 1000) : undefined,
      endedAt: sub.ended_at ? new Date(sub.ended_at * 1000) : undefined,
      quantity: item?.quantity ?? 1,
      priceId: price?.id ?? "",
      metadata: sub.metadata,
    };
  }

  // Checkout
  async createCheckoutSession(
    customerId: string,
    priceId: string,
    successUrl: string,
    cancelUrl: string,
    metadata?: Record<string, unknown>,
    trialDays?: number,
  ): Promise<CheckoutSession> {
    const session = await this.stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{price: priceId, quantity: 1}],
      success_url: successUrl,
      cancel_url: cancelUrl,
      subscription_data: {
        trial_period_days: trialDays,
        metadata: metadata as Record<string, string> | undefined,
      },
      metadata: metadata as Record<string, string> | undefined,
    });

    return {
      id: session.id,
      url: session.url ?? "",
      expiresAt: new Date(session.expires_at! * 1000),
    };
  }

  async createBillingPortalSession(
    customerId: string,
    returnUrl: string,
  ): Promise<PortalSession> {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });

    return {url: session.url};
  }

  // Invoices
  async createInvoice(
    customerId: string,
    subscriptionId: string,
    periodStart: Date,
    periodEnd: Date,
    metadata?: Record<string, unknown>,
  ): Promise<ProviderInvoice> {
    const invoice = await this.stripe.invoices.create({
      customer: customerId,
      subscription: subscriptionId,
      collection_method: "charge_automatically",
      metadata: metadata as Record<string, string> | undefined,
    });

    return this.mapInvoice(invoice);
  }

  async getInvoice(invoiceId: string): Promise<ProviderInvoice> {
    const invoice = await this.stripe.invoices.retrieve(invoiceId);
    return this.mapInvoice(invoice);
  }

  async finalizeInvoice(invoiceId: string): Promise<ProviderInvoice> {
    const invoice = await this.stripe.invoices.finalizeInvoice(invoiceId);
    return this.mapInvoice(invoice);
  }

  async payInvoice(invoiceId: string): Promise<ProviderInvoice> {
    const invoice = await this.stripe.invoices.pay(invoiceId);
    return this.mapInvoice(invoice);
  }

  private mapInvoice(inv: Stripe.Invoice): ProviderInvoice {
    return {
      id: inv.id,
      customerId: inv.customer as string,
      subscriptionId: inv.subscription as string | undefined,
      status: inv.status?.toUpperCase() as ProviderInvoice["status"],
      amountDue: (inv.amount_due ?? 0) / 100,
      amountPaid: (inv.amount_paid ?? 0) / 100,
      currency: inv.currency,
      periodStart: new Date(inv.period_start * 1000),
      periodEnd: new Date(inv.period_end * 1000),
      dueDate: inv.due_date ? new Date(inv.due_date * 1000) : undefined,
      paidAt: inv.status === "paid" ? new Date() : undefined,
      hostedInvoiceUrl: inv.hosted_invoice_url ?? undefined,
      invoicePdf: inv.invoice_pdf ?? undefined,
      metadata: inv.metadata ?? undefined,
    };
  }

  // Transactions (Charges/PaymentIntents)
  async getTransaction(transactionId: string): Promise<ProviderTransaction> {
    // Try as charge first
    try {
      const charge = await this.stripe.charges.retrieve(transactionId);
      return this.mapCharge(charge);
    } catch {
      // Try as payment intent
      const pi = await this.stripe.paymentIntents.retrieve(transactionId);
      return this.mapPaymentIntent(pi);
    }
  }

  async verifyTransaction(reference: string): Promise<ProviderTransaction> {
    return this.getTransaction(reference);
  }

  async refundTransaction(
    transactionId: string,
    amount?: number,
    reason?: string,
  ): Promise<ProviderTransaction> {
    const refund = await this.stripe.refunds.create({
      charge: transactionId,
      amount: amount ? Math.round(amount * 100) : undefined,
      reason: reason as Stripe.RefundCreateParams.Reason | undefined,
    });

    const charge = await this.stripe.charges.retrieve(refund.charge as string);
    return this.mapCharge(charge, refund);
  }

  private mapCharge(charge: Stripe.Charge, refund?: Stripe.Refund): ProviderTransaction {
    return {
      id: charge.id,
      customerId: charge.customer as string,
      subscriptionId: undefined, // Would need to look up from invoice
      amount: charge.amount / 100,
      currency: charge.currency,
      status: refund ? "REFUNDED" : mapStripeChargeStatus(charge.status),
      type: refund ? "REFUND" : "CHARGE",
      description: charge.description ?? undefined,
      paymentMethodId: charge.payment_method ?? undefined,
      failureReason: charge.failure_message ?? undefined,
      failureCode: charge.failure_code ?? undefined,
      metadata: charge.metadata,
      createdAt: new Date(charge.created * 1000),
      processedAt: charge.paid ? new Date(charge.created * 1000) : undefined,
    };
  }

  private mapPaymentIntent(pi: Stripe.PaymentIntent): ProviderTransaction {
    return {
      id: pi.id,
      customerId: pi.customer as string,
      subscriptionId: undefined,
      amount: pi.amount / 100,
      currency: pi.currency,
      status: mapStripePaymentIntentStatus(pi.status),
      type: "CHARGE",
      description: pi.description ?? undefined,
      paymentMethodId: pi.payment_method as string | undefined,
      failureReason: pi.last_payment_error?.message ?? undefined,
      failureCode: pi.last_payment_error?.code ?? undefined,
      metadata: pi.metadata,
      createdAt: new Date(pi.created * 1000),
      processedAt: pi.status === "succeeded" ? new Date() : undefined,
    };
  }

  // Webhooks
  verifyWebhookSignature(payload: string | Buffer, signature: string): boolean {
    try {
      this.stripe.webhooks.constructEvent(payload, signature, this.webhookSecret);
      return true;
    } catch {
      return false;
    }
  }

  parseWebhookEvent(payload: string): WebhookEvent {
    const event = this.stripe.webhooks.constructEvent(
      payload,
      "", // signature not needed for parsing
      this.webhookSecret,
    ) as Stripe.Event;

    let type: string;
    switch (event.type) {
      case "invoice.payment_succeeded":
        type = "PAYMENT_SUCCESS";
        break;
      case "invoice.payment_failed":
        type = "PAYMENT_FAILED";
        break;
      case "customer.subscription.created":
        type = "SUBSCRIPTION_CREATED";
        break;
      case "customer.subscription.updated":
        type = "SUBSCRIPTION_UPDATED";
        break;
      case "customer.subscription.deleted":
        type = "SUBSCRIPTION_CANCELED";
        break;
      case "customer.subscription.trial_will_end":
        type = "SUBSCRIPTION_RENEWED";
        break;
      case "invoice.payment_action_required":
      case "invoice.payment_failed":
        type = "SUBSCRIPTION_PAST_DUE";
        break;
      case "charge.refunded":
        type = "REFUND_PROCESSED";
        break;
      case "radar.early_fraud_warning.created":
        type = "CHARGEBACK_RECEIVED";
        break;
      case "invoice.created":
        type = "INVOICE_CREATED";
        break;
      case "invoice.finalized":
        type = "INVOICE_PAID";
        break;
      case "payment_method.attached":
        type = "MANDATE_UPDATED";
        break;
      case "customer.updated":
        type = "CUSTOMER_UPDATED";
        break;
      default:
        type = "UNKNOWN";
    }

    return {
      id: event.id,
      type,
      data: event.data.object,
      createdAt: new Date(event.created * 1000),
      provider: "STRIPE",
    };
  }
}
