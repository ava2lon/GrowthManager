import { Prisma } from "@prisma/client";
import {db} from "@/lib/db";
import {encryptIntegrationCredentials, decryptIntegrationCredentials} from "@/lib/integration-crypto";
import {getEmailProvider, ResendProvider, SendEmailInput} from "./providers";
import type { EmailWebhookEvent, EmailProviderCredentials } from "./providers";
import {EmailDeliveryStatus} from "@prisma/client";
import {generateUnsubscribeToken, verifyUnsubscribeToken} from "./tokens";
import {nanoid} from "nanoid";

function toPrismaJsonValue(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return {};
  const parsed: unknown = JSON.parse(serialized);
  return parsed === null ? {} : parsed as Prisma.InputJsonValue;
}
export interface CreateEmailListInput {
  workspaceId: string;
  name: string;
  description?: string;
  type?: "STATIC" | "DYNAMIC";
  filterJson?: unknown;
  createdById?: string;
}

export interface CreateCampaignInput {
  workspaceId: string;
  name: string;
  subject: string;
  preheaderText?: string;
  fromName: string;
  fromEmail: string;
  replyToEmail?: string;
  htmlContent: string;
  textContent?: string;
  listId?: string;
  templateId?: string;
  scheduledAt?: Date;
  createdById?: string;
}

export interface SendCampaignInput {
  campaignId: string;
  workspaceId: string;
  testMode?: boolean;
  testRecipients?: string[];
}

export interface SubscribeContactInput {
  workspaceId: string;
  contactId: string;
  listId?: string;
  source: string;
  sourceId?: string;
  doubleOptIn?: boolean;
  preferences?: unknown;
  metadata?: unknown;
}

export interface UnsubscribeContactInput {
  workspaceId: string;
  contactId: string;
  listId?: string;
  token?: string;
}

/**
 * Create an email list
 */
export async function createEmailList(input: CreateEmailListInput) {
  const {workspaceId, name, description, type = "STATIC", filterJson, createdById} = input;

  const list = await db.emailList.create({
    data: {
      workspaceId,
      name,
      description,
      type,
      filterJson: filterJson === null ? Prisma.JsonNull : filterJson === undefined ? undefined : toPrismaJsonValue(filterJson),
      createdById,
    },
  });

  await db.activityLog.create({
    data: {
      workspaceId,
      userId: createdById,
      action: "email.list.created",
      entityType: "email_list",
      entityId: list.id,
      metadata: {name, type},
    },
  });

  return list;
}

/**
 * Update an email list
 */
export async function updateEmailList(listId: string, workspaceId: string, data: Partial<CreateEmailListInput>, userId?: string) {
  const list = await db.emailList.update({
    where: {id: listId, workspaceId},
    data: {
      name: data.name,
      description: data.description,
      type: data.type,
      filterJson: data.filterJson === null ? Prisma.JsonNull : data.filterJson === undefined ? undefined : toPrismaJsonValue(data.filterJson),
      updatedAt: new Date(),
    },
  });

  await db.activityLog.create({
    data: {
      workspaceId,
      userId,
      action: "email.list.updated",
      entityType: "email_list",
      entityId: list.id,
      metadata: (data ?? {}) as Prisma.InputJsonValue,
    },
  });

  return list;
}

/**
 * Delete an email list
 */
export async function deleteEmailList(listId: string, workspaceId: string, userId?: string) {
  await db.emailList.delete({where: {id: listId, workspaceId}});

  await db.activityLog.create({
    data: {
      workspaceId,
      userId,
      action: "email.list.deleted",
      entityType: "email_list",
      entityId: listId,
    },
  });
}

/**
 * Add contact to email list
 */
export async function addContactToList(listId: string, workspaceId: string, contactId: string, addedById?: string) {
  const membership = await db.emailListMembership.create({
    data: {
      workspaceId,
      listId,
      contactId,
      addedById,
    },
  });

  // Update contact count
  await db.emailList.update({
    where: {id: listId},
    data: {contactCount: {increment: 1}},
  });

  return membership;
}

/**
 * Remove contact from email list
 */
export async function removeContactFromList(listId: string, workspaceId: string, contactId: string) {
  await db.emailListMembership.delete({
    where: {workspaceId_listId_contactId: {workspaceId, listId, contactId}},
  });

  await db.emailList.update({
    where: {id: listId},
    data: {contactCount: {decrement: 1}},
  });
}

/**
 * Create a campaign
 */
export async function createCampaign(input: CreateCampaignInput) {
  const {workspaceId, name, subject, preheaderText, fromName, fromEmail, replyToEmail, htmlContent, textContent, listId, templateId, scheduledAt, createdById} = input;

  const campaign = await db.emailCampaign.create({
    data: {
      workspaceId,
      name,
      subject,
      preheaderText,
      fromName,
      fromEmail,
      replyToEmail,
      htmlContent,
      textContent,
      listId,
      templateId,
      scheduledAt,
      status: scheduledAt ? "SCHEDULED" : "DRAFT",
      createdById,
    },
  });

  await db.activityLog.create({
    data: {
      workspaceId,
      userId: createdById,
      action: "email.campaign.created",
      entityType: "email_campaign",
      entityId: campaign.id,
      metadata: {name, subject, listId, scheduledAt: scheduledAt?.toISOString()},
    },
  });

  return campaign;
}

/**
 * Update a campaign
 */
export async function updateCampaign(campaignId: string, workspaceId: string, data: Partial<CreateCampaignInput>, userId?: string) {
  const campaign = await db.emailCampaign.update({
    where: {id: campaignId, workspaceId},
    data: {
      name: data.name,
      subject: data.subject,
      preheaderText: data.preheaderText,
      fromName: data.fromName,
      fromEmail: data.fromEmail,
      replyToEmail: data.replyToEmail,
      htmlContent: data.htmlContent,
      textContent: data.textContent,
      listId: data.listId,
      templateId: data.templateId,
      scheduledAt: data.scheduledAt,
      status: data.scheduledAt ? "SCHEDULED" : "DRAFT",
      updatedAt: new Date(),
    },
  });

  await db.activityLog.create({
    data: {
      workspaceId,
      userId,
      action: "email.campaign.updated",
      entityType: "email_campaign",
      entityId: campaign.id,
      metadata: (data ?? {}) as Prisma.InputJsonValue,
    },
  });

  return campaign;
}

/**
 * Delete a campaign
 */
export async function deleteCampaign(campaignId: string, workspaceId: string, userId?: string) {
  await db.emailCampaign.delete({where: {id: campaignId, workspaceId}});

  await db.activityLog.create({
    data: {
      workspaceId,
      userId,
      action: "email.campaign.deleted",
      entityType: "email_campaign",
      entityId: campaignId,
    },
  });
}

/**
 * Get active Resend integration for a workspace
 */
async function getResendIntegration(workspaceId: string) {
  const integration = await db.integration.findFirst({
    where: {
      workspaceId,
      provider: "resend",
      status: "CONNECTED",
      credentialsEncrypted: {not: null},
    },
    select: {id: true, credentialsEncrypted: true},
  });

  if (!integration?.credentialsEncrypted) {
    throw new Error("No connected Resend integration found");
  }

  const credentials = decryptIntegrationCredentials(integration.credentialsEncrypted, workspaceId, integration.id) as EmailProviderCredentials;
  if (typeof credentials.apiKey !== "string" || typeof credentials.fromEmail !== "string") {
    throw new Error("Resend credentials incomplete");
  }

  return {integrationId: integration.id, credentials};
}

/**
 * Send a test email
 */
export async function sendTestEmail(workspaceId: string, to: string, subject: string, html: string, text?: string, fromName?: string, fromEmail?: string, replyToEmail?: string, createdById?: string) {
  const {integrationId, credentials} = await getResendIntegration(workspaceId);
  const provider = getEmailProvider("resend")!;

  const from = fromEmail || credentials.fromEmail;
  if (!from) throw new Error("A verified sender email is required for test delivery");
  const fromNameFinal = fromName || credentials.fromName || "GrowthManager";

  const result = await provider.sendEmail({
    to,
    from,
    fromName: fromNameFinal,
    replyTo: replyToEmail,
    subject,
    html,
    text,
    metadata: {test: true, workspaceId},
  }, credentials);

  await db.activityLog.create({
    data: {
      workspaceId,
      userId: createdById,
      action: "email.test_sent",
      entityType: "email_campaign",
      metadata: {to, subject, messageId: result.messageId},
    },
  });

  return result;
}

/**
 * Queue campaign for delivery
 */
export async function queueCampaignForDelivery(input: SendCampaignInput) {
  const {campaignId, workspaceId, testMode = false, testRecipients} = input;

  const campaign = await db.emailCampaign.findFirst({
    where: {id: campaignId, workspaceId},
    include: {
      list: testMode ? false : {include: {memberships: {include: {contact: true}}}},
    },
  });

  if (!campaign) throw new Error("Campaign not found");
  if (campaign.status === "SENT" || campaign.status === "SENDING") {
    throw new Error("Campaign already sent or sending");
  }

  const {integrationId, credentials} = await getResendIntegration(workspaceId);
  const provider = getEmailProvider("resend")!;

  // Get recipients
  let recipients: {contactId: string; email: string; subscriptionId?: string}[] = [];

  if (testMode && testRecipients?.length) {
    // Test mode - use provided emails
    for (const email of testRecipients) {
      recipients.push({contactId: "test", email, subscriptionId: undefined});
    }
  } else if (campaign.list) {
    // Get subscribed contacts from list
    const subscriptions = await db.emailSubscription.findMany({
      where: {
        workspaceId,
        listId: campaign.listId,
        status: "SUBSCRIBED",
      },
      include: {contact: true},
    });

    recipients = subscriptions
      .filter((s) => s.contact.email)
      .map((s) => ({contactId: s.contactId, email: s.contact.email!, subscriptionId: s.id}));
  }

  if (recipients.length === 0) {
    throw new Error("No recipients found");
  }

  // Create delivery records
  const deliveries = await db.$transaction(
    recipients.map((r) =>
      db.emailDelivery.create({
        data: {
          workspaceId,
          campaignId,
          contactId: r.contactId,
          subscriptionId: r.subscriptionId,
          status: "QUEUED",
          idempotencyKey: `${campaignId}:${r.contactId}:${nanoid(12)}`,
        },
      })
    )
  );

  // Update campaign status
  await db.emailCampaign.update({
    where: {id: campaignId},
    data: {
      status: "SENDING",
      sentAt: new Date(),
      totalRecipients: recipients.length,
    },
  });

  // Queue deliveries for processing (in background)
  // For now, process synchronously for test mode, async for real sends
  if (testMode) {
    await processDeliveries(campaignId, workspaceId, integrationId, credentials, provider, deliveries.map((delivery, index) => ({ ...delivery, email: recipients[index].email, subscriptionId: delivery.subscriptionId ?? undefined })));
  } else {
    // In production, this would be queued to a background worker
    // For now, we'll process in batches
    processDeliveriesInBackground(campaignId, workspaceId, integrationId, credentials, provider);
  }

  return {queued: deliveries.length, campaignId};
}

/**
 * Process deliveries (for test mode or background worker)
 */
async function processDeliveries(
  campaignId: string,
  workspaceId: string,
  integrationId: string,
  credentials: EmailProviderCredentials,
  provider: ResendProvider,
  deliveries: {id: string; contactId: string; email: string; subscriptionId?: string; idempotencyKey: string}[]
) {
  const campaign = await db.emailCampaign.findUnique({where: {id: campaignId}});
  if (!campaign) return;

  let sent = 0;
  let failed = 0;

  for (const delivery of deliveries) {
    try {
      // Update delivery status to SENDING
      await db.emailDelivery.update({
        where: {id: delivery.id},
        data: {status: "SENDING"},
      });

      const result = await provider.sendEmail({
        to: delivery.email,
        from: credentials.fromEmail as string,
        fromName: (credentials.fromName as string) || "GrowthManager",
        replyTo: credentials.replyToEmail as string | undefined,
        subject: campaign.subject,
        html: campaign.htmlContent,
        text: campaign.textContent || undefined,
        metadata: {
          campaignId,
          deliveryId: delivery.id,
          workspaceId,
          idempotencyKey: delivery.idempotencyKey,
        },
      }, credentials);

      await db.emailDelivery.update({
        where: {id: delivery.id},
        data: {
          status: "SENT",
          providerMessageId: result.messageId,
          sentAt: new Date(),
        },
      });

      sent++;
    } catch (error) {
      await db.emailDelivery.update({
        where: {id: delivery.id},
        data: {
          status: "FAILED",
          lastErrorCode: "SEND_FAILED",
          lastErrorMessage: error instanceof Error ? error.message : "Unknown error",
          retryCount: {increment: 1},
          nextRetryAt: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
        },
      });

      failed++;
    }
  }

  // Update campaign counts
  await db.emailCampaign.update({
    where: {id: campaignId},
    data: {
      sentCount: {increment: sent},
      status: failed === 0 ? "SENT" : "FAILED",
      completedAt: new Date(),
    },
  });
}

/**
 * Process deliveries in background (placeholder for background worker)
 */
async function processDeliveriesInBackground(
  campaignId: string,
  workspaceId: string,
  integrationId: string,
  credentials: EmailProviderCredentials,
  provider: ResendProvider
) {
  // This would be called by a background worker
  // For now, we'll process a batch
  const deliveries = await db.emailDelivery.findMany({
    where: {
      campaignId,
      workspaceId,
      status: "QUEUED",
    },
    take: 50,
    orderBy: {createdAt: "asc"},
    include: { contact: { select: { email: true } } },
  });

  if (deliveries.length === 0) return;

  const eligibleDeliveries = deliveries.flatMap((delivery) => delivery.contact.email ? [{ ...delivery, email: delivery.contact.email, subscriptionId: delivery.subscriptionId ?? undefined }] : []);
  if (eligibleDeliveries.length === 0) return;
  await processDeliveries(campaignId, workspaceId, integrationId, credentials, provider, eligibleDeliveries);
}

/**
 * Subscribe a contact to a list
 */
export async function subscribeContact(input: SubscribeContactInput) {
  const {workspaceId, contactId, listId, source, sourceId, doubleOptIn = false, preferences, metadata} = input;

  // Check if contact exists
  const contact = await db.contact.findFirst({where: {id: contactId, workspaceId}});
  if (!contact) throw new Error("Contact not found");
  if (!contact.email) throw new Error("Contact has no email address");

  // Check existing subscription
  const existing = await db.emailSubscription.findUnique({
    where: {workspaceId_contactId_listId: {workspaceId, contactId, listId: listId || ""}},
  });

  if (existing) {
    if (existing.status === "SUBSCRIBED") return existing;
    if (existing.status === "UNSUBSCRIBED" || existing.status === "SUPPRESSED") {
      // Resubscribe
      return db.emailSubscription.update({
        where: {id: existing.id},
        data: {status: doubleOptIn ? "PENDING_CONFIRMATION" : "SUBSCRIBED", confirmedAt: doubleOptIn ? null : new Date(), unsubscribedAt: null, preferences: preferences === null ? Prisma.JsonNull : preferences === undefined ? undefined : toPrismaJsonValue(preferences), metadata: metadata === null ? Prisma.JsonNull : metadata === undefined ? undefined : toPrismaJsonValue(metadata), source, sourceId},
      });
    }
    return existing;
  }

  // Create subscription
  const unsubscribeToken = generateUnsubscribeToken(workspaceId, contactId, listId);
  const unsubscribeTokenExpiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

  const subscription = await db.emailSubscription.create({
    data: {
      workspaceId,
      contactId,
      listId,
      status: doubleOptIn ? "PENDING_CONFIRMATION" : "SUBSCRIBED",
      source,
      sourceId,
      confirmedAt: doubleOptIn ? null : new Date(),
      doubleOptIn,
      preferences: preferences === null ? Prisma.JsonNull : preferences === undefined ? undefined : toPrismaJsonValue(preferences),
      metadata: metadata === null ? Prisma.JsonNull : metadata === undefined ? undefined : toPrismaJsonValue(metadata),
      unsubscribeToken,
      unsubscribeTokenExpiresAt,
    },
  });

  // If listId provided, add to list membership
  if (listId) {
    await addContactToList(listId, workspaceId, contactId);
  }

  // Send double opt-in email if needed
  if (doubleOptIn) {
    // TODO: Send confirmation email
  }

  return subscription;
}

/**
 * Unsubscribe a contact
 */
export async function unsubscribeContact(input: UnsubscribeContactInput) {
  const {workspaceId, contactId, listId, token} = input;

  let subscription: {id: string; status: string} | null = null;

  if (token) {
    // Verify token
    const verified = verifyUnsubscribeToken(token);
    if (!verified || verified.workspaceId !== workspaceId || verified.contactId !== contactId) {
      throw new Error("Invalid unsubscribe token");
    }
    subscription = await db.emailSubscription.findUnique({
      where: {workspaceId_contactId_listId: {workspaceId, contactId, listId: listId || ""}},
    });
  } else {
    subscription = await db.emailSubscription.findUnique({
      where: {workspaceId_contactId_listId: {workspaceId, contactId, listId: listId || ""}},
    });
  }

  if (!subscription) throw new Error("Subscription not found");

  await db.emailSubscription.update({
    where: {id: subscription.id},
    data: {status: "UNSUBSCRIBED", unsubscribedAt: new Date()},
  });

  return {success: true};
}

/**
 * Process webhook event from email provider
 */
export async function processEmailWebhook(workspaceId: string, integrationId: string, eventType: string, email: string, messageId: string | undefined, timestamp: Date, rawPayload: unknown) {
  // Store webhook event
  await db.emailWebhookEvent.create({
    data: {
      workspaceId,
      integrationId,
      providerEventId: messageId || nanoid(24),
      eventType,
      email: email.toLowerCase(),
      messageId,
      timestamp,
      rawPayload: toPrismaJsonValue(rawPayload),
      processedAt: new Date(),
    },
  });

  // Find delivery record
  const delivery = await db.emailDelivery.findFirst({
    where: {
      workspaceId,
      campaign: {workspaceId},
      contact: {email: email.toLowerCase()},
      OR: [
        {providerMessageId: messageId},
        {status: {in: ["QUEUED", "SENDING", "SENT"]}},
      ],
    },
    orderBy: {createdAt: "desc"},
  });

  if (!delivery) return;

  const provider = getEmailProvider("resend")!;
  const webhookEvent: EmailWebhookEvent = {eventType, email, messageId, timestamp, rawPayload, providerSpecific: {}};
  const newStatus = provider.getDeliveryStatus(webhookEvent);

  if (!newStatus) return;

  // Update delivery status
  const updateData: Record<string, unknown> = {status: newStatus};

  if (newStatus === "DELIVERED") updateData.deliveredAt = new Date();
  if (newStatus === "BOUNCED") updateData.bouncedAt = new Date();
  if (newStatus === "COMPLAINED") updateData.complainedAt = new Date();
  if (newStatus === "SUPPRESSED") updateData.unsubscribedAt = new Date();

  await db.emailDelivery.update({
    where: {id: delivery.id},
    data: updateData,
  });

  // Update campaign counters
  await db.emailCampaign.update({
    where: {id: delivery.campaignId},
    data: {
      deliveredCount: newStatus === "DELIVERED" ? {increment: 1} : undefined,
      bouncedCount: newStatus === "BOUNCED" ? {increment: 1} : undefined,
      complainedCount: newStatus === "COMPLAINED" ? {increment: 1} : undefined,
      unsubscribedCount: newStatus === "SUPPRESSED" ? {increment: 1} : undefined,
    },
  });

  // If bounced/complained, suppress contact
  if (newStatus === "BOUNCED" || newStatus === "COMPLAINED" || newStatus === "SUPPRESSED") {
    await db.emailSubscription.updateMany({
      where: {workspaceId, contactId: delivery.contactId, listId: delivery.subscriptionId ? undefined : delivery.subscriptionId},
      data: {status: "SUPPRESSED"},
    });
  }
}
