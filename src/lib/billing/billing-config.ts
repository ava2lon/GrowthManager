import { Prisma } from "@prisma/client";
import "server-only";
import {db} from "@/lib/db";
import {requireWorkspaceRole} from "@/lib/workspace";
import {encryptBillingCredentials, decryptBillingCredentials} from "@/lib/billing/billing-crypto";

export type ProviderCredentials = {
  PAYSTACK?: {secretKey: string; publicKey: string; webhookSecret: string};
  FLUTTERWAVE?: {secretKey: string; publicKey: string; webhookSecret: string; encryptionKey?: string};
  STRIPE?: {secretKey: string; publishableKey: string; webhookSecret: string; apiVersion?: string};
};

export type BillingConfigurationInput = {
  billingEmail: string;
  billingName?: string;
  billingPhone?: string;
  taxId?: string;
  billingAddress?: {
    line1: string;
    line2?: string;
    city: string;
    state?: string;
    postalCode: string;
    country: string;
  };
  currency?: string;
  taxExempt?: boolean;
  taxExemptCertificate?: string;
  taxCalculationEnabled?: boolean;
  invoicePrefix?: string;
  autoChargeInvoices?: boolean;
  invoiceDueDays?: number;
  paymentGracePeriodDays?: number;
  cancellationGracePeriodDays?: number;
  primaryProvider?: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE";
  paystackEnabled?: boolean;
  flutterwaveEnabled?: boolean;
  stripeEnabled?: boolean;
  usageMeteringEnabled?: boolean;
  usageRolloverEnabled?: boolean;
  notifyOnPaymentFailure?: boolean;
  notifyOnSubscriptionChange?: boolean;
  notifyOnUsageLimit?: boolean;
  notifyOnInvoiceDue?: boolean;
};

export async function getBillingConfiguration(workspaceId: string) {
  return db.billingConfiguration.findUnique({
    where: {workspaceId},
  });
}

export async function upsertBillingConfiguration(
  workspaceId: string,
  input: BillingConfigurationInput,
) {
  const {workspace} = await requireWorkspaceRole("ADMIN");

  if (workspace.id !== workspaceId) {
    throw new Error("Workspace mismatch");
  }

  return db.billingConfiguration.upsert({
    where: {workspaceId},
    create: {
      workspaceId,
      billingEmail: input.billingEmail,
      billingName: input.billingName,
      billingPhone: input.billingPhone,
      taxId: input.taxId,
      billingAddress: input.billingAddress === null ? Prisma.JsonNull : input.billingAddress === undefined ? undefined : JSON.parse(JSON.stringify(input.billingAddress)) as Prisma.InputJsonValue,
      currency: input.currency ?? "USD",
      taxExempt: input.taxExempt ?? false,
      taxExemptCertificate: input.taxExemptCertificate,
      taxCalculationEnabled: input.taxCalculationEnabled ?? true,
      invoicePrefix: input.invoicePrefix ?? "INV",
      autoChargeInvoices: input.autoChargeInvoices ?? true,
      invoiceDueDays: input.invoiceDueDays ?? 30,
      paymentGracePeriodDays: input.paymentGracePeriodDays ?? 7,
      cancellationGracePeriodDays: input.cancellationGracePeriodDays ?? 0,
      primaryProvider: input.primaryProvider ?? "PAYSTACK",
      paystackEnabled: input.paystackEnabled ?? false,
      flutterwaveEnabled: input.flutterwaveEnabled ?? false,
      stripeEnabled: input.stripeEnabled ?? false,
      usageMeteringEnabled: input.usageMeteringEnabled ?? true,
      usageRolloverEnabled: input.usageRolloverEnabled ?? false,
      notifyOnPaymentFailure: input.notifyOnPaymentFailure ?? true,
      notifyOnSubscriptionChange: input.notifyOnSubscriptionChange ?? true,
      notifyOnUsageLimit: input.notifyOnUsageLimit ?? true,
      notifyOnInvoiceDue: input.notifyOnInvoiceDue ?? true,
    },
    update: {
      billingEmail: input.billingEmail,
      billingName: input.billingName,
      billingPhone: input.billingPhone,
      taxId: input.taxId,
      billingAddress: input.billingAddress ? input.billingAddress as Prisma.InputJsonValue : Prisma.DbNull,
      currency: input.currency ?? "USD",
      taxExempt: input.taxExempt ?? false,
      taxExemptCertificate: input.taxExemptCertificate,
      taxCalculationEnabled: input.taxCalculationEnabled ?? true,
      invoicePrefix: input.invoicePrefix ?? "INV",
      autoChargeInvoices: input.autoChargeInvoices ?? true,
      invoiceDueDays: input.invoiceDueDays ?? 30,
      paymentGracePeriodDays: input.paymentGracePeriodDays ?? 7,
      cancellationGracePeriodDays: input.cancellationGracePeriodDays ?? 0,
      primaryProvider: input.primaryProvider ?? "PAYSTACK",
      paystackEnabled: input.paystackEnabled ?? false,
      flutterwaveEnabled: input.flutterwaveEnabled ?? false,
      stripeEnabled: input.stripeEnabled ?? false,
      usageMeteringEnabled: input.usageMeteringEnabled ?? true,
      usageRolloverEnabled: input.usageRolloverEnabled ?? false,
      notifyOnPaymentFailure: input.notifyOnPaymentFailure ?? true,
      notifyOnSubscriptionChange: input.notifyOnSubscriptionChange ?? true,
      notifyOnUsageLimit: input.notifyOnUsageLimit ?? true,
      notifyOnInvoiceDue: input.notifyOnInvoiceDue ?? true,
    },
  });
}

export async function saveProviderCredentials(
  workspaceId: string,
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE",
  credentials: ProviderCredentials[typeof provider],
) {
  const {workspace} = await requireWorkspaceRole("OWNER");

  if (workspace.id !== workspaceId) {
    throw new Error("Workspace mismatch");
  }

  const config = await db.billingConfiguration.findUnique({
    where: {workspaceId},
  });

  if (!config) {
    throw new Error("Billing configuration not found");
  }

  const enabledField = `${provider.toLowerCase()}Enabled` as keyof typeof config;
  
  const encrypted = encryptBillingCredentials(
    credentials as Record<string, unknown>,
    workspaceId,
    provider,
    "provider_credentials",
  );

  const metadata = (config.metadata ?? {}) as Record<string, unknown>;
  metadata[`${provider.toLowerCase()}Credentials`] = encrypted;

  return db.billingConfiguration.update({
    where: {workspaceId},
    data: {
      [enabledField]: true,
      metadata: metadata as Prisma.InputJsonValue,
    },
  });
}

export async function getProviderCredentials(
  workspaceId: string,
  provider: "PAYSTACK" | "FLUTTERWAVE" | "STRIPE",
): Promise<ProviderCredentials[typeof provider] | null> {
  const {workspace} = await requireWorkspaceRole("OWNER");

  if (workspace.id !== workspaceId) {
    throw new Error("Workspace mismatch");
  }

  const config = await db.billingConfiguration.findUnique({
    where: {workspaceId},
  });

  if (!config || !config.metadata) return null;

  const metadata = config.metadata as Record<string, unknown>;
  const encrypted = metadata[`${provider.toLowerCase()}Credentials`] as string | undefined;

  if (!encrypted) return null;

  try {
    return decryptBillingCredentials(
      encrypted,
      workspaceId,
      provider,
      "provider_credentials",
    ) as ProviderCredentials[typeof provider];
  } catch {
    return null;
  }
}

export async function rotateBillingEncryptionKeys(workspaceId: string) {
  const {workspace} = await requireWorkspaceRole("OWNER");

  if (workspace.id !== workspaceId) {
    throw new Error("Workspace mismatch");
  }

  const config = await db.billingConfiguration.findUnique({
    where: {workspaceId},
  });

  if (!config || !config.metadata) return {rotated: 0};

  const metadata = config.metadata as Record<string, unknown>;
  let rotated = 0;

  for (const provider of ["PAYSTACK", "FLUTTERWAVE", "STRIPE"] as const) {
    const encrypted = metadata[`${provider.toLowerCase()}Credentials`] as string | undefined;
    if (!encrypted) continue;

    try {
      const credentials = decryptBillingCredentials(
        encrypted,
        workspaceId,
        provider,
        "provider_credentials",
      );
      const reencrypted = encryptBillingCredentials(
        credentials as Record<string, unknown>,
        workspaceId,
        provider,
        "provider_credentials",
      );
      metadata[`${provider.toLowerCase()}Credentials`] = reencrypted;
      rotated++;
    } catch {
      // Skip if decryption fails
    }
  }

  if (rotated > 0) {
    await db.billingConfiguration.update({
      where: {workspaceId},
      data: {metadata: metadata as Prisma.InputJsonValue},
    });
  }

  return {rotated};
}
