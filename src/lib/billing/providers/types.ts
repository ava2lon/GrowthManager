export type PaymentProvider = "PAYSTACK" | "FLUTTERWAVE" | "STRIPE";

export type BillingInterval = "MONTHLY" | "ANNUAL";

export type SubscriptionStatus = 
  | "TRIALING"
  | "ACTIVE"
  | "PAST_DUE"
  | "CANCELED"
  | "PAUSED"
  | "EXPIRED"
  | "INCOMPLETE";

export type TransactionStatus = 
  | "PENDING"
  | "PROCESSING"
  | "SUCCESS"
  | "FAILED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  | "VOIDED"
  | "DISPUTED"
  | "CHARGEBACK";

export type PaymentMethodType = 
  | "CARD"
  | "BANK_TRANSFER"
  | "MOBILE_MONEY"
  | "USSD"
  | "BANK_ACCOUNT"
  | "WALLET"
  | "OTHER";

export interface ProviderCustomer {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderPaymentMethod {
  id: string;
  type: PaymentMethodType;
  brand?: string;
  last4?: string;
  expMonth?: number;
  expYear?: number;
  bankName?: string;
  accountLast4?: string;
  country?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderSubscription {
  id: string;
  customerId: string;
  status: SubscriptionStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  trialStart?: Date;
  trialEnd?: Date;
  cancelAtPeriodEnd: boolean;
  canceledAt?: Date;
  endedAt?: Date;
  quantity: number;
  priceId: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderInvoice {
  id: string;
  customerId: string;
  subscriptionId?: string;
  status: "DRAFT" | "OPEN" | "PAID" | "VOID" | "UNCOLLECTIBLE";
  amountDue: number;
  amountPaid: number;
  currency: string;
  periodStart: Date;
  periodEnd: Date;
  dueDate?: Date;
  paidAt?: Date;
  hostedInvoiceUrl?: string;
  invoicePdf?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderTransaction {
  id: string;
  customerId: string;
  subscriptionId?: string;
  invoiceId?: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  type: "CHARGE" | "REFUND" | "SUBSCRIPTION_PAYMENT" | "SETUP_FEE";
  description?: string;
  paymentMethodId?: string;
  failureReason?: string;
  failureCode?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  processedAt?: Date;
}

export interface CheckoutSession {
  id: string;
  url: string;
  expiresAt: Date;
}

export interface PortalSession {
  url: string;
}

export interface WebhookEvent {
  id: string;
  type: string;
  data: unknown;
  createdAt: Date;
  provider: PaymentProvider;
}

export interface Price {
  id: string;
  productId: string;
  amount: number;
  currency: string;
  interval: BillingInterval;
  intervalCount: number;
  metadata?: Record<string, unknown>;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  metadata?: Record<string, unknown>;
  active: boolean;
}
