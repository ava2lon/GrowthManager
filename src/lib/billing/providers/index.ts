export * from "./types";
export {PaystackProvider} from "./paystack";
export {FlutterwaveProvider} from "./flutterwave";
export {StripeProvider} from "./stripe";

import {PaystackProvider} from "./paystack";
import {FlutterwaveProvider} from "./flutterwave";
import {StripeProvider} from "./stripe";
import {
  PaymentProvider,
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
  BillingInterval,
} from "./types";

export interface BillingProvider {
  // Customer management
  createCustomer(email: string, name?: string, phone?: string, metadata?: Record<string, unknown>): Promise<ProviderCustomer>;
  getCustomer(customerId: string): Promise<ProviderCustomer>;
  updateCustomer(customerId: string, updates: {name?: string; phone?: string; email?: string; metadata?: Record<string, unknown>}): Promise<ProviderCustomer>;
  
  // Payment methods
  listPaymentMethods(customerId: string): Promise<ProviderPaymentMethod[]>;
  
  // Products and Prices
  createProduct(name: string, description?: string, metadata?: Record<string, unknown>): Promise<Product>;
  createPrice(productId: string, amount: number, currency: string, interval: BillingInterval, metadata?: Record<string, unknown>): Promise<Price>;
  
  // Subscriptions
  createSubscription(customerId: string, priceId: string, trialDays?: number, metadata?: Record<string, unknown>): Promise<ProviderSubscription>;
  getSubscription(subscriptionId: string): Promise<ProviderSubscription>;
  updateSubscription(subscriptionId: string, updates: {priceId?: string; quantity?: number; metadata?: Record<string, unknown>}): Promise<ProviderSubscription>;
  cancelSubscription(subscriptionId: string, atPeriodEnd?: boolean): Promise<ProviderSubscription>;
  resumeSubscription(subscriptionId: string): Promise<ProviderSubscription>;
  
  // Checkout
  createCheckoutSession(customerId: string, priceId: string, successUrl: string, cancelUrl: string, metadata?: Record<string, unknown>): Promise<CheckoutSession>;
  createBillingPortalSession(customerId: string, returnUrl: string): Promise<PortalSession>;
  
  // Invoices
  createInvoice(customerId: string, subscriptionId: string, periodStart: Date, periodEnd: Date, metadata?: Record<string, unknown>): Promise<ProviderInvoice>;
  getInvoice(invoiceId: string): Promise<ProviderInvoice>;
  finalizeInvoice(invoiceId: string): Promise<ProviderInvoice>;
  
  // Transactions
  getTransaction(transactionId: string): Promise<ProviderTransaction>;
  verifyTransaction(reference: string): Promise<ProviderTransaction>;
  refundTransaction(transactionId: string, amount?: number, reason?: string): Promise<ProviderTransaction>;
  
  // Webhooks
  verifyWebhookSignature(payload: string, signature: string): boolean;
  parseWebhookEvent(payload: string): WebhookEvent;
}

export async function getProvider(
  workspaceId: string,
  providerType: PaymentProvider,
): Promise<BillingProvider> {
  const {getProviderCredentials} = await import("@/lib/billing/billing-config");
  
  switch (providerType) {
    case "PAYSTACK": {
      const credentials = await getProviderCredentials(workspaceId, "PAYSTACK");
      if (!credentials) throw new Error("PAYSTACK credentials not configured for workspace");
      if (!("publicKey" in credentials)) throw new Error("PAYSTACK public key is missing");
      return new PaystackProvider(credentials.secretKey, credentials.publicKey, credentials.webhookSecret);
    }
    case "FLUTTERWAVE": {
      const credentials = await getProviderCredentials(workspaceId, "FLUTTERWAVE");
      if (!credentials) throw new Error("FLUTTERWAVE credentials not configured for workspace");
      if (!("publicKey" in credentials)) throw new Error("FLUTTERWAVE public key is missing");
      return new FlutterwaveProvider(credentials.secretKey, credentials.publicKey, credentials.webhookSecret, "encryptionKey" in credentials ? credentials.encryptionKey : undefined);
    }
    case "STRIPE": {
      const credentials = await getProviderCredentials(workspaceId, "STRIPE");
      if (!credentials) throw new Error("STRIPE credentials not configured for workspace");
      return new StripeProvider(credentials.secretKey, credentials.webhookSecret, "apiVersion" in credentials ? credentials.apiVersion : undefined);
    }
    default:
      throw new Error(`Unknown payment provider: ${providerType}`);
  }
}

// Provider capability matrix
export const PROVIDER_CAPABILITIES: Record<PaymentProvider, {
  recurringBilling: boolean;
  subscriptionManagement: boolean;
  trialSupport: boolean;
  invoiceSupport: boolean;
  refundSupport: boolean;
  webhookSupport: boolean;
  billingPortal: boolean;
  supportedCurrencies: string[];
  supportedPaymentMethods: string[];
}> = {
  PAYSTACK: {
    recurringBilling: true,
    subscriptionManagement: true,
    trialSupport: true,
    invoiceSupport: false, // Limited - auto-generated only
    refundSupport: true,
    webhookSupport: true,
    billingPortal: false, // No built-in portal
    supportedCurrencies: ["NGN", "USD", "GHS", "ZAR", "KES"],
    supportedPaymentMethods: ["card", "bank_transfer", "mobile_money", "ussd", "bank"],
  },
  FLUTTERWAVE: {
    recurringBilling: true,
    subscriptionManagement: true,
    trialSupport: true,
    invoiceSupport: false, // Limited - auto-generated only
    refundSupport: true,
    webhookSupport: true,
    billingPortal: false, // No built-in portal
    supportedCurrencies: ["NGN", "USD", "GHS", "KES", "UGX", "TZS", "ZAR", "RWF", "XOF", "XAF"],
    supportedPaymentMethods: ["card", "bank_transfer", "mobile_money", "ussd", "bank"],
  },
  STRIPE: {
    recurringBilling: true,
    subscriptionManagement: true,
    trialSupport: true,
    invoiceSupport: true, // Full invoice support
    refundSupport: true,
    webhookSupport: true,
    billingPortal: true, // Full billing portal
    supportedCurrencies: ["USD", "EUR", "GBP", "NGN", "CAD", "AUD", "JPY", "CHF", "SEK", "NOK", "DKK", "HKD", "SGD", "NZD", "MXN", "BRL", "INR", "ZAR", "PLN", "CZK", "HUF", "RON", "BGN", "HRK", "TRY", "ILS", "AED", "SAR", "QAR", "KWD", "BHD", "OMR", "JOD", "LBP"],
    supportedPaymentMethods: ["card", "us_bank_account", "sepa_debit", "bacs_debit", "acss_debit", "paynow", "promptpay", "oxxo", "konbini", "wechat_pay", "alipay", "afterpay_clearpay", "affirm", "klarna", "customer_balance", "cashapp", "link"],
  },
};
