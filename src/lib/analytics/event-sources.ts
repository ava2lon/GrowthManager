import { Prisma, AnalyticsEventType, AnalyticsEventSource } from "@prisma/client";
import { db } from "@/lib/db";
import { ingestAnalyticsEvent } from "./event-ingestion";

export async function syncWebsiteEventToAnalytics(
  workspaceId: string,
  websiteEvent: {
    id: string;
    visitorId: string;
    sessionId: string;
    eventName: string;
    eventType: string;
    pageUrl: string | null;
    pagePath: string | null;
    pageTitle: string | null;
    referrer: string | null;
    timestamp: Date;
    userAgent: string | null;
    metadata: Prisma.JsonValue | null;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    utmTerm: string | null;
    utmContent: string | null;
  },
  visitor: {
    anonymousId: string;
    firstReferrer: string | null;
    firstLandingPage: string | null;
  },
  contactId?: string
) {
  const eventTypeMap: Record<string, AnalyticsEventType> = {
    page_view: "PAGE_VIEW",
    session_start: "SESSION_START",
    session_end: "SESSION_END",
    form_submit: "FORM_SUBMIT",
    button_click: "BUTTON_CLICK",
    signup: "SIGNUP",
    lead_created: "LEAD_CREATED",
    purchase: "CONVERSION",
    conversion: "CONVERSION",
  };

  return ingestAnalyticsEvent({
    workspaceId,
    eventType: eventTypeMap[websiteEvent.eventType] || "CUSTOM",
    source: "WEBSITE_TRACKING",
    sourceEventId: websiteEvent.id,
    sourceEntityType: "WebsiteEvent",
    sourceEntityId: websiteEvent.id,
    anonymousId: visitor.anonymousId,
    sessionId: websiteEvent.sessionId,
    contactId,
    visitorId: websiteEvent.visitorId,
    utmSource: websiteEvent.utmSource,
    utmMedium: websiteEvent.utmMedium,
    utmCampaign: websiteEvent.utmCampaign,
    utmTerm: websiteEvent.utmTerm,
    utmContent: websiteEvent.utmContent,
    referrerUrl: websiteEvent.referrer || visitor.firstReferrer,
    landingPageUrl: websiteEvent.pageUrl || visitor.firstLandingPage,
    eventName: websiteEvent.eventName,
    pageUrl: websiteEvent.pageUrl,
    pagePath: websiteEvent.pagePath,
    pageTitle: websiteEvent.pageTitle,
    metadata: websiteEvent.metadata,
    occurredAt: websiteEvent.timestamp,
    consentGiven: true,
    trackingAllowed: true,
  });
}

export async function syncCrmLeadToAnalytics(
  workspaceId: string,
  lead: {
    id: string;
    contactId: string | null;
    status: string;
    value: Prisma.Decimal | null;
    currency: string;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    utmTerm: string | null;
    utmContent: string | null;
    referrerUrl: string | null;
    landingPageUrl: string | null;
    createdAt: Date;
  }
) {
  const eventTypeMap: Record<string, AnalyticsEventType> = {
    NEW: "LEAD_CREATED",
    CONTACTED: "LEAD_CREATED",
    QUALIFIED: "LEAD_QUALIFIED",
    CONVERTED: "LEAD_CONVERTED",
    UNQUALIFIED: "LEAD_CREATED",
    LOST: "LEAD_CREATED",
  };

  return ingestAnalyticsEvent({
    workspaceId,
    eventType: eventTypeMap[lead.status] || "LEAD_CREATED",
    source: "CRM",
    sourceEventId: lead.id,
    sourceEntityType: "Lead",
    sourceEntityId: lead.id,
    contactId: lead.contactId,
    utmSource: lead.utmSource,
    utmMedium: lead.utmMedium,
    utmCampaign: lead.utmCampaign,
    utmTerm: lead.utmTerm,
    utmContent: lead.utmContent,
    referrerUrl: lead.referrerUrl,
    landingPageUrl: lead.landingPageUrl,
    eventName: `lead_${lead.status.toLowerCase()}`,
    conversionValue: lead.value,
    conversionCurrency: lead.currency,
    occurredAt: lead.createdAt,
    consentGiven: true,
    trackingAllowed: true,
  });
}

export async function syncCrmDealToAnalytics(
  workspaceId: string,
  deal: {
    id: string;
    contactId: string | null;
    value: Prisma.Decimal;
    currency: string;
    status: string;
    actualCloseAt: Date | null;
    createdAt: Date;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    utmTerm: string | null;
    utmContent: string | null;
  }
) {
  if (deal.status === "WON" && deal.actualCloseAt) {
    return ingestAnalyticsEvent({
      workspaceId,
      eventType: "DEAL_WON",
      source: "CRM",
      sourceEventId: deal.id,
      sourceEntityType: "Deal",
      sourceEntityId: deal.id,
      contactId: deal.contactId,
      utmSource: deal.utmSource,
      utmMedium: deal.utmMedium,
      utmCampaign: deal.utmCampaign,
      utmTerm: deal.utmTerm,
      utmContent: deal.utmContent,
      eventName: "deal_won",
      revenueAmount: deal.value,
      revenueCurrency: deal.currency,
      conversionValue: deal.value,
      conversionCurrency: deal.currency,
      occurredAt: deal.actualCloseAt,
      consentGiven: true,
      trackingAllowed: true,
    });
  }

  if (deal.status === "LOST" && deal.actualCloseAt) {
    return ingestAnalyticsEvent({
      workspaceId,
      eventType: "DEAL_LOST",
      source: "CRM",
      sourceEventId: deal.id,
      sourceEntityType: "Deal",
      sourceEntityId: deal.id,
      contactId: deal.contactId,
      utmSource: deal.utmSource,
      utmMedium: deal.utmMedium,
      utmCampaign: deal.utmCampaign,
      utmTerm: deal.utmTerm,
      utmContent: deal.utmContent,
      eventName: "deal_lost",
      occurredAt: deal.actualCloseAt,
      consentGiven: true,
      trackingAllowed: true,
    });
  }

  return ingestAnalyticsEvent({
    workspaceId,
    eventType: "DEAL_CREATED",
    source: "CRM",
    sourceEventId: deal.id,
    sourceEntityType: "Deal",
    sourceEntityId: deal.id,
    contactId: deal.contactId,
    utmSource: deal.utmSource,
    utmMedium: deal.utmMedium,
    utmCampaign: deal.utmCampaign,
    utmTerm: deal.utmTerm,
    utmContent: deal.utmContent,
    eventName: "deal_created",
    conversionValue: deal.value,
    conversionCurrency: deal.currency,
    occurredAt: deal.createdAt,
    consentGiven: true,
    trackingAllowed: true,
  });
}

export async function syncEmailDeliveryToAnalytics(
  workspaceId: string,
  delivery: {
    id: string;
    campaignId: string;
    contactId: string;
    status: string;
    sentAt: Date | null;
    deliveredAt: Date | null;
    openedAt: Date | null;
    clickedAt: Date | null;
    bouncedAt: Date | null;
    complainedAt: Date | null;
    unsubscribedAt: Date | null;
  }
) {
  const eventTypeMap: Record<string, AnalyticsEventType> = {
    SENT: "EMAIL_SENT",
    DELIVERED: "EMAIL_DELIVERED",
    OPENED: "EMAIL_OPENED",
    CLICKED: "EMAIL_CLICKED",
    BOUNCED: "EMAIL_BOUNCED",
    COMPLAINED: "EMAIL_COMPLAINED",
    UNSUBSCRIBED: "EMAIL_UNSUBSCRIBED",
  };

  // Determine which event to fire based on status and timestamps
  let eventType: AnalyticsEventType = "EMAIL_SENT";
  let occurredAt = delivery.sentAt || new Date();

  if (delivery.openedAt) {
    eventType = "EMAIL_OPENED";
    occurredAt = delivery.openedAt;
  } else if (delivery.clickedAt) {
    eventType = "EMAIL_CLICKED";
    occurredAt = delivery.clickedAt;
  } else if (delivery.deliveredAt) {
    eventType = "EMAIL_DELIVERED";
    occurredAt = delivery.deliveredAt;
  } else if (delivery.bouncedAt) {
    eventType = "EMAIL_BOUNCED";
    occurredAt = delivery.bouncedAt;
  } else if (delivery.complainedAt) {
    eventType = "EMAIL_COMPLAINED";
    occurredAt = delivery.complainedAt;
  } else if (delivery.unsubscribedAt) {
    eventType = "EMAIL_UNSUBSCRIBED";
    occurredAt = delivery.unsubscribedAt;
  } else if (delivery.sentAt) {
    eventType = "EMAIL_SENT";
    occurredAt = delivery.sentAt;
  }

  return ingestAnalyticsEvent({
    workspaceId,
    eventType,
    source: "EMAIL_MARKETING",
    sourceEventId: delivery.id,
    sourceEntityType: "EmailDelivery",
    sourceEntityId: delivery.id,
    contactId: delivery.contactId,
    eventName: `email_${eventTypeMap[delivery.status]?.toLowerCase() || "event"}`,
    occurredAt,
    consentGiven: true,
    trackingAllowed: true,
  });
}

export async function syncSocialEngagementToAnalytics(
  workspaceId: string,
  engagement: {
    id: string;
    socialAccountId: string;
    postId: string | null;
    eventType: "IMPRESSION" | "ENGAGEMENT" | "CLICK" | "SHARE" | "COMMENT" | "FOLLOW";
    count: number;
    occurredAt: Date;
  }
) {
  const eventTypeMap: Record<string, AnalyticsEventType> = {
    IMPRESSION: "SOCIAL_IMPRESSION",
    ENGAGEMENT: "SOCIAL_ENGAGEMENT",
    CLICK: "SOCIAL_CLICK",
    SHARE: "SOCIAL_SHARE",
    COMMENT: "SOCIAL_COMMENT",
    FOLLOW: "SOCIAL_FOLLOW",
  };

  return ingestAnalyticsEvent({
    workspaceId,
    eventType: eventTypeMap[engagement.eventType],
    source: "SOCIAL_PUBLISHING",
    sourceEventId: engagement.id,
    sourceEntityType: "SocialPostTarget",
    sourceEntityId: engagement.postId || engagement.id,
    eventName: `social_${engagement.eventType.toLowerCase()}`,
    metadata: { count: engagement.count },
    occurredAt: engagement.occurredAt,
    consentGiven: true,
    trackingAllowed: true,
  });
}

export async function syncFormSubmissionToAnalytics(
  workspaceId: string,
  submission: {
    id: string;
    formId: string;
    contactId: string | null;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    utmTerm: string | null;
    utmContent: string | null;
    referrerUrl: string | null;
    landingPageUrl: string | null;
    createdAt: Date;
  }
) {
  return ingestAnalyticsEvent({
    workspaceId,
    eventType: "FORM_SUBMIT",
    source: "CRM",
    sourceEventId: submission.id,
    sourceEntityType: "CRMFormSubmission",
    sourceEntityId: submission.id,
    contactId: submission.contactId,
    utmSource: submission.utmSource,
    utmMedium: submission.utmMedium,
    utmCampaign: submission.utmCampaign,
    utmTerm: submission.utmTerm,
    utmContent: submission.utmContent,
    referrerUrl: submission.referrerUrl,
    landingPageUrl: submission.landingPageUrl,
    eventName: "form_submission",
    occurredAt: submission.createdAt,
    consentGiven: true,
    trackingAllowed: true,
  });
}
