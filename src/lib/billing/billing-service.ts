import type { Prisma, UsageMetric } from "@prisma/client";
import "server-only";
import {db} from "@/lib/db";
import {requireWorkspaceRole} from "@/lib/workspace";
import {getProvider, PROVIDER_CAPABILITIES} from "@/lib/billing/providers";
import {getBillingConfiguration, getProviderCredentials} from "@/lib/billing/billing-config";
import {v4 as uuidv4} from "uuid";

export type CreateSubscriptionInput = {
  workspaceId: string;
  billingPlanId: string;
  billingInterval: "MONTHLY" | "ANNUAL";
  trialDays?: number;
  paymentMethodId?: string;
  metadata?: Record<string, unknown>;
};

export type SubscriptionActionResult = {
  success: boolean;
  subscription?: {
    id: string;
    status: string;
    currentPeriodEnd: Date;
    providerSubscriptionId: string;
  };
  error?: string;
};

export type CheckoutResult = {
  success: boolean;
  checkoutUrl?: string;
  sessionId?: string;
  error?: string;
};

export type UsageRecordInput = {
  workspaceId: string;
  metric: string;
  quantity?: number;
  referenceId?: string;
  referenceType?: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
};

export type EntitlementCheckResult = {
  allowed: boolean;
  currentUsage?: number;
  limit?: number;
  overage?: boolean;
  message?: string;
  upgradeUrl?: string;
};

async function getActiveSubscription(workspaceId: string) {
  return db.workspaceSubscription.findFirst({
    where: {
      workspaceId,
      status: {
        in: ["TRIALING", "ACTIVE", "PAST_DUE", "PAUSED"],
      },
    },
    include: {
      billingPlan: true,
    },
    orderBy: {createdAt: "desc"},
  });
}

export async function createSubscription(input: CreateSubscriptionInput): Promise<SubscriptionActionResult> {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  
  if (workspace.id !== input.workspaceId) {
    return {success: false, error: "Workspace mismatch"};
  }

  const plan = await db.billingPlan.findUnique({
    where: {id: input.billingPlanId},
  });

  if (!plan || plan.status !== "ACTIVE") {
    return {success: false, error: "Invalid or inactive billing plan"};
  }

  const config = await getBillingConfiguration(input.workspaceId);
  if (!config) {
    return {success: false, error: "Billing configuration not found"};
  }

  const providerType = config.primaryProvider;
  const provider = await getProvider(input.workspaceId, providerType);

  // Get or create billing customer
  let customer = await db.billingCustomer.findUnique({
    where: {workspaceId: input.workspaceId},
  });

  if (!customer) {
    if (!config.billingEmail) throw new Error("Billing email is required before creating a provider customer");
    const providerCustomer = await provider.createCustomer(
      config.billingEmail,
      config.billingName ?? undefined,
      config.billingPhone ?? undefined,
      {workspaceId: input.workspaceId, workspaceName: workspace.name},
    );

    customer = await db.billingCustomer.create({
      data: {
        workspaceId: input.workspaceId,
        provider: providerType,
        providerCustomerId: providerCustomer.id,
        email: providerCustomer.email,
        name: providerCustomer.name,
        phone: providerCustomer.phone,
      },
    });
  }

  // Create or get price at provider
  let providerPriceId: string;
  
  // Check if we already have a price for this plan/interval combination
  const existingPrice = await db.billingPlan.findUnique({
    where: {id: input.billingPlanId},
    select: {metadata: true},
  });
  
  const priceMetadata = (existingPrice?.metadata ?? {}) as Record<string, unknown>;
  const priceKey = `${providerType}_${input.billingInterval}_price_id`;
  
  if (priceMetadata[priceKey]) {
    providerPriceId = priceMetadata[priceKey] as string;
  } else {
    const price = await provider.createPrice(
      plan.id,
      input.billingInterval === "MONTHLY" ? plan.monthlyPriceCents / 100 : plan.annualPriceCents / 100,
      plan.currency,
      input.billingInterval,
      {planId: plan.id, workspaceId: input.workspaceId},
    );
    
    providerPriceId = price.id;
    
    // Store price ID in plan metadata
    await db.billingPlan.update({
      where: {id: plan.id},
      data: {
        metadata: {
          ...priceMetadata,
          [priceKey]: providerPriceId,
        } as Prisma.InputJsonValue,
      },
    });
  }

  // Create subscription at provider
  const providerSubscription = await provider.createSubscription(
    customer.providerCustomerId,
    providerPriceId,
    input.trialDays ?? plan.trialDays,
    {...input.metadata, workspaceId: input.workspaceId, planId: plan.id},
  );

  // Calculate period dates
  const now = new Date();
  const periodEnd = providerSubscription.currentPeriodEnd;
  const trialEnd = plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 24 * 60 * 60 * 1000) : null;

  // Create local subscription record
  const subscription = await db.workspaceSubscription.create({
    data: {
      workspaceId: input.workspaceId,
      billingPlanId: plan.id,
      status: providerSubscription.status,
      billingInterval: input.billingInterval,
      provider: providerType,
      providerCustomerId: customer.providerCustomerId,
      providerSubscriptionId: providerSubscription.id,
      providerPriceId,
      currentPeriodStart: providerSubscription.currentPeriodStart,
      currentPeriodEnd: periodEnd,
      trialStart: plan.trialDays > 0 ? now : null,
      trialEnd,
      gracePeriodDays: config.paymentGracePeriodDays,
      gracePeriodEndsAt: trialEnd ? new Date(trialEnd.getTime() + config.paymentGracePeriodDays * 24 * 60 * 60 * 1000) : null,
      priceCents: input.billingInterval === "MONTHLY" ? plan.monthlyPriceCents : plan.annualPriceCents,
      currency: plan.currency,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });

  // Create initial invoice for the subscription
  await createInvoiceForSubscription(subscription.id);

  return {
    success: true,
    subscription: {
      id: subscription.id,
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
      providerSubscriptionId: subscription.providerSubscriptionId!,
    },
  };
}

export async function cancelSubscription(
  workspaceId: string,
  subscriptionId: string,
  atPeriodEnd: boolean = true,
): Promise<SubscriptionActionResult> {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  
  if (workspace.id !== workspaceId) {
    return {success: false, error: "Workspace mismatch"};
  }

  const subscription = await db.workspaceSubscription.findUnique({
    where: {id: subscriptionId, workspaceId},
    include: {billingPlan: true},
  });

  if (!subscription) {
    return {success: false, error: "Subscription not found"};
  }

  const provider = await getProvider(workspaceId, subscription.provider);

  const providerSubscription = await provider.cancelSubscription(
    subscription.providerSubscriptionId!,
    atPeriodEnd,
  );

  await db.workspaceSubscription.update({
    where: {id: subscriptionId},
    data: {
      status: providerSubscription.status,
      cancelAtPeriodEnd: atPeriodEnd,
      canceledAt: atPeriodEnd ? null : new Date(),
      endedAt: atPeriodEnd ? null : new Date(),
      currentPeriodEnd: providerSubscription.currentPeriodEnd,
    },
  });

  // Record subscription change
  await db.subscriptionChange.create({
    data: {
      workspaceId,
      subscriptionId,
      type: "CANCELLATION",
      fromPlanId: subscription.billingPlanId,
      fromInterval: subscription.billingInterval,
      fromPriceCents: subscription.priceCents,
      effectiveAt: new Date(),
      processedAt: new Date(),
      reason: atPeriodEnd ? "Canceled at period end" : "Canceled immediately",
      metadata: {atPeriodEnd},
    },
  });

  return {
    success: true,
    subscription: {
      id: subscription.id,
      status: providerSubscription.status,
      currentPeriodEnd: providerSubscription.currentPeriodEnd,
      providerSubscriptionId: subscription.providerSubscriptionId!,
    },
  };
}

export async function resumeSubscription(
  workspaceId: string,
  subscriptionId: string,
): Promise<SubscriptionActionResult> {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  
  if (workspace.id !== workspaceId) {
    return {success: false, error: "Workspace mismatch"};
  }

  const subscription = await db.workspaceSubscription.findUnique({
    where: {id: subscriptionId, workspaceId},
  });

  if (!subscription) {
    return {success: false, error: "Subscription not found"};
  }

  const provider = await getProvider(workspaceId, subscription.provider);

  const providerSubscription = await provider.resumeSubscription(
    subscription.providerSubscriptionId!,
  );

  await db.workspaceSubscription.update({
    where: {id: subscriptionId},
    data: {
      status: providerSubscription.status,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      currentPeriodEnd: providerSubscription.currentPeriodEnd,
    },
  });

  await db.subscriptionChange.create({
    data: {
      workspaceId,
      subscriptionId,
      type: "REACTIVATION",
      fromPlanId: subscription.billingPlanId,
      fromInterval: subscription.billingInterval,
      fromPriceCents: subscription.priceCents,
      effectiveAt: new Date(),
      processedAt: new Date(),
      reason: "Subscription resumed",
    },
  });

  return {
    success: true,
    subscription: {
      id: subscription.id,
      status: providerSubscription.status,
      currentPeriodEnd: providerSubscription.currentPeriodEnd,
      providerSubscriptionId: subscription.providerSubscriptionId!,
    },
  };
}

export async function changeSubscriptionPlan(
  workspaceId: string,
  subscriptionId: string,
  newPlanId: string,
  newInterval?: "MONTHLY" | "ANNUAL",
  prorate: boolean = true,
): Promise<SubscriptionActionResult> {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  
  if (workspace.id !== workspaceId) {
    return {success: false, error: "Workspace mismatch"};
  }

  const subscription = await db.workspaceSubscription.findUnique({
    where: {id: subscriptionId, workspaceId},
    include: {billingPlan: true},
  });

  if (!subscription) {
    return {success: false, error: "Subscription not found"};
  }

  const newPlan = await db.billingPlan.findUnique({
    where: {id: newPlanId},
  });

  if (!newPlan || newPlan.status !== "ACTIVE") {
    return {success: false, error: "Invalid or inactive billing plan"};
  }

  const provider = await getProvider(workspaceId, subscription.provider);

  // Get or create new price
  const interval = newInterval ?? subscription.billingInterval;
  const priceKey = `${subscription.provider}_${interval}_price_id`;
  const priceMetadata = (newPlan.metadata ?? {}) as Record<string, unknown>;
  
  let providerPriceId = priceMetadata[priceKey] as string | undefined;
  
  if (!providerPriceId) {
    const price = await provider.createPrice(
      newPlan.id,
      interval === "MONTHLY" ? newPlan.monthlyPriceCents / 100 : newPlan.annualPriceCents / 100,
      newPlan.currency,
      interval,
      {planId: newPlan.id, workspaceId},
    );
    providerPriceId = price.id;
    
    await db.billingPlan.update({
      where: {id: newPlanId},
      data: {
        metadata: JSON.parse(JSON.stringify({ ...priceMetadata, [priceKey]: providerPriceId })) as Prisma.InputJsonValue,
      },
    });
  }

  // Update subscription at provider
  const providerSubscription = await provider.updateSubscription(
    subscription.providerSubscriptionId!,
    {priceId: providerPriceId},
  );

  const oldPlanId = subscription.billingPlanId;
  const oldInterval = subscription.billingInterval;
  const oldPriceCents = subscription.priceCents;
  const newPriceCents = interval === "MONTHLY" ? newPlan.monthlyPriceCents : newPlan.annualPriceCents;

  await db.workspaceSubscription.update({
    where: {id: subscriptionId},
    data: {
      billingPlanId: newPlanId,
      billingInterval: interval,
      providerPriceId,
      priceCents: newPriceCents,
      currency: newPlan.currency,
      currentPeriodStart: providerSubscription.currentPeriodStart,
      currentPeriodEnd: providerSubscription.currentPeriodEnd,
      status: providerSubscription.status,
    },
  });

  // Record subscription change
  await db.subscriptionChange.create({
    data: {
      workspaceId,
      subscriptionId,
      type: newPriceCents > oldPriceCents ? "UPGRADE" : "DOWNGRADE",
      fromPlanId: oldPlanId,
      toPlanId: newPlanId,
      fromInterval: oldInterval,
      toInterval: interval,
      fromPriceCents: oldPriceCents,
      toPriceCents: newPriceCents,
      prorationCents: 0, // Would calculate actual proration
      effectiveAt: new Date(),
      processedAt: new Date(),
      reason: `Plan changed from ${oldPlanId} to ${newPlanId}`,
    },
  });

  return {
    success: true,
    subscription: {
      id: subscription.id,
      status: providerSubscription.status,
      currentPeriodEnd: providerSubscription.currentPeriodEnd,
      providerSubscriptionId: subscription.providerSubscriptionId!,
    },
  };
}

export async function createCheckoutSession(
  workspaceId: string,
  planId: string,
  interval: "MONTHLY" | "ANNUAL",
  successUrl: string,
  cancelUrl: string,
  trialDays?: number,
): Promise<CheckoutResult> {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  
  if (workspace.id !== workspaceId) {
    return {success: false, error: "Workspace mismatch"};
  }

  const plan = await db.billingPlan.findUnique({
    where: {id: planId},
  });

  if (!plan || plan.status !== "ACTIVE") {
    return {success: false, error: "Invalid or inactive billing plan"};
  }

  const config = await getBillingConfiguration(workspaceId);
  if (!config) {
    return {success: false, error: "Billing configuration not found"};
  }

  const providerType = config.primaryProvider;
  const provider = await getProvider(workspaceId, providerType);

  // Get or create billing customer
  let customer = await db.billingCustomer.findUnique({
    where: {workspaceId},
  });

  if (!customer) {
    if (!config.billingEmail) throw new Error("Billing email is required before creating a provider customer");
    const providerCustomer = await provider.createCustomer(
      config.billingEmail,
      config.billingName ?? undefined,
      config.billingPhone ?? undefined,
      {workspaceId, workspaceName: workspace.name},
    );

    customer = await db.billingCustomer.create({
      data: {
        workspaceId,
        provider: providerType,
        providerCustomerId: providerCustomer.id,
        email: providerCustomer.email,
        name: providerCustomer.name,
        phone: providerCustomer.phone,
      },
    });
  }

  // Get or create price
  const priceKey = `${providerType}_${interval}_price_id`;
  const priceMetadata = (plan.metadata ?? {}) as Record<string, unknown>;
  
  let providerPriceId = priceMetadata[priceKey] as string | undefined;
  
  if (!providerPriceId) {
    const price = await provider.createPrice(
      plan.id,
      interval === "MONTHLY" ? plan.monthlyPriceCents / 100 : plan.annualPriceCents / 100,
      plan.currency,
      interval,
      {planId: plan.id, workspaceId},
    );
    providerPriceId = price.id;
    
    await db.billingPlan.update({
      where: {id: planId},
      data: {
        metadata: {
          ...priceMetadata,
          [priceKey]: providerPriceId,
        } as Prisma.InputJsonValue,
      },
    });
  }

  const checkout = await provider.createCheckoutSession(
    customer.providerCustomerId,
    providerPriceId,
    successUrl,
    cancelUrl,
    {workspaceId, planId, interval},
  );

  return {
    success: true,
    checkoutUrl: checkout.url,
    sessionId: checkout.id,
  };
}

export async function createBillingPortalSession(
  workspaceId: string,
  returnUrl: string,
): Promise<{url: string} | {error: string}> {
  const subscription = await getActiveSubscription(workspaceId);
  
  if (!subscription) {
    return {error: "No active subscription found"};
  }

  const customer = await db.billingCustomer.findUnique({
    where: {workspaceId},
  });

  if (!customer) {
    return {error: "Billing customer not found"};
  }

  const provider = await getProvider(workspaceId, subscription.provider);
  
  // Check if provider supports billing portal
  const capabilities = PROVIDER_CAPABILITIES[subscription.provider];
  if (!capabilities.billingPortal) {
    return {error: "Billing portal not supported by this payment provider"};
  }

  const portal = await provider.createBillingPortalSession(
    customer.providerCustomerId,
    returnUrl,
  );

  return {url: portal.url};
}

async function createInvoiceForSubscription(subscriptionId: string) {
  const subscription = await db.workspaceSubscription.findUnique({
    where: {id: subscriptionId},
    include: {billingPlan: true},
  });

  if (!subscription) return;

  const config = await getBillingConfiguration(subscription.workspaceId);
  if (!config) return;

  const customer = await db.billingCustomer.findUnique({
    where: {workspaceId: subscription.workspaceId},
  });

  if (!customer) return;

  const invoiceNumber = `${config.invoicePrefix}-${config.invoiceNumberSequence.toString().padStart(6, "0")}`;

  await db.invoice.create({
    data: {
      workspaceId: subscription.workspaceId,
      subscriptionId: subscription.id,
      customerId: customer.id,
      number: invoiceNumber,
      status: "OPEN",
      currency: subscription.currency,
      subtotalCents: subscription.priceCents,
      totalCents: subscription.priceCents,
      amountDueCents: subscription.priceCents,
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      issuedAt: new Date(),
      dueAt: new Date(Date.now() + config.invoiceDueDays * 24 * 60 * 60 * 1000),
      metadata: {subscriptionId: subscription.id},
    },
  });

  await db.billingConfiguration.update({
    where: {workspaceId: subscription.workspaceId},
    data: {invoiceNumberSequence: {increment: 1}},
  });

  await db.invoiceLineItem.create({
    data: {
      workspaceId: subscription.workspaceId,
      invoiceId: (await db.invoice.findFirst({
        where: {number: invoiceNumber, workspaceId: subscription.workspaceId},
      }))!.id,
      description: `${subscription.billingPlan.name} (${subscription.billingInterval})`,
      quantity: subscription.quantity,
      unitPriceCents: subscription.priceCents,
      totalCents: subscription.priceCents,
      currency: subscription.currency,
      type: "SUBSCRIPTION_PAYMENT",
    },
  });
}

export async function recordUsage(input: UsageRecordInput): Promise<{success: boolean; error?: string}> {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  
  if (workspace.id !== input.workspaceId) {
    return {success: false, error: "Workspace mismatch"};
  }

  const subscription = await getActiveSubscription(input.workspaceId);
  
  if (!subscription || !subscription.providerSubscriptionId) {
    // No active subscription, but still record usage for potential future billing
  }

  // Determine billing period (monthly)
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  try {
    await db.usageRecord.create({
      data: {
        workspaceId: input.workspaceId,
        subscriptionId: subscription?.id,
        metric: input.metric as UsageMetric,
        quantity: input.quantity ?? 1,
        idempotencyKey: input.idempotencyKey,
        referenceId: input.referenceId,
        referenceType: input.referenceType,
        periodStart,
        periodEnd,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    // Check if it's a unique constraint violation (duplicate idempotency key)
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      return {success: true}; // Idempotent - already recorded
    }
    throw error;
  }

  return {success: true};
}

export async function checkEntitlement(
  workspaceId: string,
  feature: string,
): Promise<EntitlementCheckResult> {
  const subscription = await getActiveSubscription(workspaceId);
  
  if (!subscription) {
    return {
      allowed: false,
      message: "No active subscription",
      upgradeUrl: "/dashboard/billing/plans",
    };
  }

  const plan = subscription.billingPlan;
  
  // Map feature to plan limit
  const limitMap: Record<string, number | null> = {
    social_accounts: plan.maxSocialAccounts ?? null,
    published_posts: plan.maxPublishedPosts ?? null,
    ai_generations: plan.maxAIGenerations ?? null,
    team_members: plan.maxTeamMembers ?? null,
    websites: plan.maxWebsites ?? null,
    tracked_events: plan.maxTrackedEvents ?? null,
    crm_contacts: plan.maxCRMContacts ?? null,
    crm_leads: plan.maxCRMLeads ?? null,
    email_sends: plan.maxEmailSends ?? null,
    api_requests: plan.maxAPIRequests ?? null,
    storage_gb: plan.maxStorageGB ?? null,
    n8n_integrations: plan.maxN8NIntegrations ?? null,
    n8n_executions: plan.maxN8NExecutions ?? null,
  };

  const limit = limitMap[feature];
  
  if (limit === null) {
    return {allowed: true}; // Unlimited
  }

  // Get current usage for this period
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  const usage = await db.usageRecord.aggregate({
    where: {
      workspaceId,
      metric: feature.toUpperCase().replace(/_/g, "_") as UsageMetric,
      periodStart,
      periodEnd,
    },
    _sum: {quantity: true},
  });

  const currentUsage = usage._sum.quantity ?? 0;
  const overage = currentUsage >= limit;

  return {
    allowed: !overage || subscription.status === "TRIALING",
    currentUsage,
    limit,
    overage,
    message: overage ? `Usage limit exceeded for ${feature}` : undefined,
    upgradeUrl: overage ? "/dashboard/billing/plans" : undefined,
  };
}

export async function getSubscriptionStatus(workspaceId: string) {
  const subscription = await getActiveSubscription(workspaceId);
  
  if (!subscription) {
    return {
      hasSubscription: false,
      status: null,
      plan: null,
      currentPeriodEnd: null,
      trialEnd: null,
      gracePeriodEnd: null,
    };
  }

  return {
    hasSubscription: true,
    status: subscription.status,
    plan: {
      id: subscription.billingPlan.id,
      name: subscription.billingPlan.name,
      monthlyPriceCents: subscription.billingPlan.monthlyPriceCents,
      annualPriceCents: subscription.billingPlan.annualPriceCents,
      currency: subscription.billingPlan.currency,
    },
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEnd: subscription.trialEnd,
    gracePeriodEnd: subscription.gracePeriodEndsAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    billingInterval: subscription.billingInterval,
  };
}

export async function getUsageSummary(workspaceId: string) {
  const subscription = await getActiveSubscription(workspaceId);
  
  if (!subscription) {
    return {usage: [], limits: {}};
  }

  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  const usageRecords = await db.usageRecord.groupBy({
    by: ["metric"],
    where: {
      workspaceId,
      periodStart,
      periodEnd,
    },
    _sum: {quantity: true},
  });

  const plan = subscription.billingPlan;
  const limits: Record<string, number | null> = {
    SOCIAL_ACCOUNTS: plan.maxSocialAccounts ?? null,
    PUBLISHED_POSTS: plan.maxPublishedPosts ?? null,
    AI_GENERATIONS: plan.maxAIGenerations ?? null,
    TEAM_MEMBERS: plan.maxTeamMembers ?? null,
    WEBSITES: plan.maxWebsites ?? null,
    TRACKED_EVENTS: plan.maxTrackedEvents ?? null,
    CRM_CONTACTS: plan.maxCRMContacts ?? null,
    CRM_LEADS: plan.maxCRMLeads ?? null,
    EMAIL_SENDS: plan.maxEmailSends ?? null,
    API_REQUESTS: plan.maxAPIRequests ?? null,
    STORAGE_GB: plan.maxStorageGB ?? null,
    N8N_INTEGRATIONS: plan.maxN8NIntegrations ?? null,
    N8N_EXECUTIONS: plan.maxN8NExecutions ?? null,
  };

  const usage = usageRecords.map((r) => ({
    metric: r.metric,
    used: r._sum.quantity ?? 0,
    limit: limits[r.metric] ?? null,
  }));

  return {usage, limits};
}
