-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED', 'LOST');

-- CreateEnum
CREATE TYPE "LeadSourceType" AS ENUM ('WEBSITE_FORM', 'WEBSITE_CHAT', 'WEBSITE_POPUP', 'LANDING_PAGE', 'SOCIAL_MEDIA', 'EMAIL_CAMPAIGN', 'REFERRAL', 'DIRECT', 'ORGANIC_SEARCH', 'PAID_SEARCH', 'TRADE_SHOW', 'WEBINAR', 'COLD_OUTREACH', 'PARTNER', 'OTHER');

-- CreateEnum
CREATE TYPE "ContactType" AS ENUM ('PERSON', 'COMPANY');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('OPEN', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "PipelineStageType" AS ENUM ('LEAD', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'CLOSED_WON', 'CLOSED_LOST');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('NOTE', 'TASK', 'CALL', 'MEETING', 'EMAIL', 'FOLLOW_UP', 'DEMO', 'PROPOSAL_SENT', 'CONTRACT_SENT');

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "FormFieldType" AS ENUM ('TEXT', 'TEXTAREA', 'EMAIL', 'PHONE', 'NUMBER', 'SELECT', 'MULTISELECT', 'CHECKBOX', 'RADIO', 'DATE', 'HIDDEN', 'RECAPTCHA');

-- CreateEnum
CREATE TYPE "EmailCampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'PAUSED', 'CANCELLED', 'FAILED');

-- CreateEnum
CREATE TYPE "EmailDeliveryStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'BOUNCED', 'COMPLAINED', 'DEFERRED', 'FAILED', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "EmailSubscriptionStatus" AS ENUM ('SUBSCRIBED', 'UNSUBSCRIBED', 'PENDING_CONFIRMATION', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "EmailAutomationStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DRAFT', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EmailAutomationTriggerType" AS ENUM ('CONTACT_SUBSCRIBED', 'CONTACT_ADDED_TO_LIST', 'CONTACT_TAG_ADDED', 'FORM_SUBMITTED', 'WEBSITE_VISIT', 'CAMPAIGN_OPENED', 'CAMPAIGN_CLICKED', 'DEAL_STAGE_CHANGED', 'CUSTOM_EVENT');

-- CreateEnum
CREATE TYPE "EmailAutomationActionType" AS ENUM ('SEND_EMAIL', 'DELAY', 'CONDITION', 'ADD_TAG', 'REMOVE_TAG', 'ADD_TO_LIST', 'REMOVE_FROM_LIST', 'UPDATE_CONTACT', 'WEBHOOK');

-- CreateEnum
CREATE TYPE "EmailListType" AS ENUM ('STATIC', 'DYNAMIC');

-- CreateEnum
CREATE TYPE "EmailBounceType" AS ENUM ('HARD', 'SOFT', 'TRANSIENT');

-- CreateEnum
CREATE TYPE "SocialInboxItemType" AS ENUM ('COMMENT', 'MENTION', 'MESSAGE', 'REACTION', 'REVIEW', 'STORY_REPLY', 'LIVE_CHAT');

-- CreateEnum
CREATE TYPE "SocialInboxItemStatus" AS ENUM ('UNREAD', 'READ', 'OPEN', 'RESOLVED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SocialInboxItemDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "SocialConversationStatus" AS ENUM ('OPEN', 'PENDING', 'RESOLVED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SocialInboxAssignmentType" AS ENUM ('USER', 'TEAM', 'UNASSIGNED');

-- CreateEnum
CREATE TYPE "SocialModerationAction" AS ENUM ('REPLY', 'HIDE', 'DELETE', 'BLOCK_USER', 'REPORT', 'MARK_SPAM', 'LIKE', 'UNLIKE', 'PIN', 'UNPIN');

-- CreateEnum
CREATE TYPE "AnalyticsEventType" AS ENUM ('PAGE_VIEW', 'SESSION_START', 'SESSION_END', 'FORM_SUBMIT', 'BUTTON_CLICK', 'SIGNUP', 'LEAD_CREATED', 'LEAD_QUALIFIED', 'LEAD_CONVERTED', 'CONTACT_CREATED', 'DEAL_CREATED', 'DEAL_STAGE_CHANGED', 'DEAL_WON', 'DEAL_LOST', 'EMAIL_SENT', 'EMAIL_DELIVERED', 'EMAIL_OPENED', 'EMAIL_CLICKED', 'EMAIL_BOUNCED', 'EMAIL_COMPLAINED', 'EMAIL_UNSUBSCRIBED', 'SOCIAL_IMPRESSION', 'SOCIAL_ENGAGEMENT', 'SOCIAL_CLICK', 'SOCIAL_SHARE', 'SOCIAL_COMMENT', 'SOCIAL_FOLLOW', 'CAMPAIGN_STARTED', 'CAMPAIGN_ENDED', 'CAMPAIGN_INTERACTION', 'CONVERSION', 'REVENUE', 'PIPELINE_VALUE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AnalyticsEventSource" AS ENUM ('WEBSITE_TRACKING', 'CRM', 'EMAIL_MARKETING', 'SOCIAL_PUBLISHING', 'SOCIAL_INBOX', 'CAMPAIGNS', 'AUTOMATION', 'IMPORT', 'API');

-- CreateEnum
CREATE TYPE "AttributionModel" AS ENUM ('FIRST_TOUCH', 'LAST_TOUCH', 'LINEAR', 'POSITION_BASED', 'TIME_DECAY');

-- CreateEnum
CREATE TYPE "AttributionWindowType" AS ENUM ('DAYS', 'HOURS');

-- CreateEnum
CREATE TYPE "RevenueEventType" AS ENUM ('DEAL_WON', 'SUBSCRIPTION_REVENUE', 'ONE_TIME_REVENUE', 'RECURRING_REVENUE', 'REFUND', 'CHARGEBACK');

-- CreateEnum
CREATE TYPE "ReportFormat" AS ENUM ('CSV', 'JSON');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'GENERATING', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AggregationJobType" AS ENUM ('HOURLY_ROLLUP', 'DAILY_ROLLUP', 'ATTRIBUTION_COMPUTE', 'REVENUE_ATTRIBUTION', 'REPORT_GENERATION');

-- CreateEnum
CREATE TYPE "AggregationJobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "MetricType" AS ENUM ('OBSERVED', 'IMPORTED', 'ESTIMATED', 'DERIVED');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "BillingPlanStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'DRAFT');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'PAUSED', 'EXPIRED', 'INCOMPLETE');

-- CreateEnum
CREATE TYPE "SubscriptionChangeType" AS ENUM ('UPGRADE', 'DOWNGRADE', 'CANCELLATION', 'REACTIVATION', 'PAUSE', 'RESUME', 'TRIAL_START', 'TRIAL_END', 'PLAN_CHANGE', 'QUANTITY_CHANGE', 'BILLING_INTERVAL_CHANGE');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('PAYSTACK', 'FLUTTERWAVE', 'STRIPE');

-- CreateEnum
CREATE TYPE "PaymentMethodType" AS ENUM ('CARD', 'BANK_TRANSFER', 'MOBILE_MONEY', 'USSD', 'BANK_ACCOUNT', 'WALLET', 'OTHER');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'VOIDED', 'DISPUTED', 'CHARGEBACK');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('CHARGE', 'REFUND', 'SUBSCRIPTION_PAYMENT', 'USAGE_CHARGE', 'SETUP_FEE', 'TRIAL_CHARGE');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE', 'PAST_DUE');

-- CreateEnum
CREATE TYPE "WebhookEventType" AS ENUM ('PAYMENT_SUCCESS', 'PAYMENT_FAILED', 'SUBSCRIPTION_CREATED', 'SUBSCRIPTION_UPDATED', 'SUBSCRIPTION_CANCELED', 'SUBSCRIPTION_RENEWED', 'SUBSCRIPTION_PAST_DUE', 'REFUND_PROCESSED', 'CHARGEBACK_RECEIVED', 'INVOICE_CREATED', 'INVOICE_PAID', 'INVOICE_FAILED', 'MANDATE_UPDATED', 'CUSTOMER_UPDATED');

-- CreateEnum
CREATE TYPE "WebhookProcessingStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'COMPLETED', 'FAILED', 'IGNORED');

-- CreateEnum
CREATE TYPE "UsageMetric" AS ENUM ('SOCIAL_ACCOUNTS', 'PUBLISHED_POSTS', 'AI_GENERATIONS', 'TEAM_MEMBERS', 'WEBSITES', 'TRACKED_EVENTS', 'CRM_CONTACTS', 'CRM_LEADS', 'EMAIL_SENDS', 'API_REQUESTS', 'STORAGE_GB', 'N8N_INTEGRATIONS', 'N8N_EXECUTIONS');

-- CreateEnum
CREATE TYPE "UsageAggregationPeriod" AS ENUM ('HOURLY', 'DAILY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "EntitlementType" AS ENUM ('FEATURE', 'USAGE_LIMIT', 'TEAM_SEATS', 'API_ACCESS', 'INTEGRATIONS', 'PUBLISHING', 'ANALYTICS', 'STORAGE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "LimitExceededAction" AS ENUM ('BLOCK', 'ALLOW_OVERAGE', 'NOTIFY_ONLY', 'READ_ONLY');

-- CreateEnum
CREATE TYPE "BillingContactType" AS ENUM ('PRIMARY', 'FINANCE', 'TECHNICAL', 'LEGAL');

-- CreateEnum
CREATE TYPE "SEOProjectStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SEOPropertyType" AS ENUM ('WEBSITE', 'ANDROID_APP', 'IOS_APP');

-- CreateEnum
CREATE TYPE "SEOVerificationMethod" AS ENUM ('DNS_TXT', 'DNS_CNAME', 'HTML_FILE', 'HTML_TAG', 'GOOGLE_ANALYTICS', 'GOOGLE_TAG_MANAGER', 'SEARCH_CONSOLE');

-- CreateEnum
CREATE TYPE "SEOVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "SEOCrawlStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SEOCrawlIssueSeverity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO');

-- CreateEnum
CREATE TYPE "SEOCrawlIssueCategory" AS ENUM ('HTTP_STATUS', 'BROKEN_LINKS', 'TITLE_TAGS', 'META_DESCRIPTIONS', 'CANONICAL_URLS', 'ROBOTS_DIRECTIVES', 'SITEMAP', 'ROBOTS_TXT', 'REDIRECT_CHAINS', 'REDIRECT_LOOPS', 'DUPLICATE_CONTENT', 'MISSING_ALT_TEXT', 'HEADING_HIERARCHY', 'STRUCTURED_DATA', 'MOBILE_USABILITY', 'CORE_WEB_VITALS', 'INDEXABILITY', 'CRAWL_BUDGET');

-- CreateEnum
CREATE TYPE "SEOAuditStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "SEOKeywordIntent" AS ENUM ('INFORMATIONAL', 'NAVIGATIONAL', 'TRANSACTIONAL', 'COMMERCIAL', 'LOCAL');

-- CreateEnum
CREATE TYPE "SearchConsolePermissionLevel" AS ENUM ('OWNER', 'FULL', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "BacklinkImportStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "SEOReportType" AS ENUM ('TECHNICAL_AUDIT', 'KEYWORD_RANKINGS', 'SEARCH_PERFORMANCE', 'BACKLINK_PROFILE', 'COMPETITOR_ANALYSIS', 'ON_PAGE_SEO', 'CUSTOM');

-- CreateEnum
CREATE TYPE "SEOReportStatus" AS ENUM ('PENDING', 'GENERATING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "SEOSyncJobType" AS ENUM ('SEARCH_CONSOLE_PERFORMANCE', 'SEARCH_CONSOLE_SITEMAPS', 'SEARCH_CONSOLE_COVERAGE', 'BING_WEBMASTER_PERFORMANCE', 'BACKLINK_IMPORT', 'KEYWORD_OBSERVATIONS', 'COMPETITOR_ANALYSIS', 'SCHEDULED_AUDIT');

-- CreateEnum
CREATE TYPE "SEOSyncJobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AIAgentStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'DISABLED');

-- CreateEnum
CREATE TYPE "AIAgentPurpose" AS ENUM ('GROWTH_AUTOMATION', 'CRM_AUTOMATION', 'EMAIL_MARKETING', 'SOCIAL_MEDIA', 'ANALYTICS_REPORTING', 'SEO_OPTIMIZATION', 'LEAD_GENERATION', 'CUSTOMER_SUPPORT', 'CONTENT_CREATION', 'WORKFLOW_AUTOMATION', 'GENERAL_ASSISTANT');

-- CreateEnum
CREATE TYPE "AIAgentExecutionStatus" AS ENUM ('PENDING', 'RUNNING', 'WAITING_APPROVAL', 'WAITING_TOOL', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'PARTIAL');

-- CreateEnum
CREATE TYPE "AIAgentStepType" AS ENUM ('MODEL_CALL', 'TOOL_CALL', 'APPROVAL_GATE', 'CONDITION', 'DELEGATION', 'HUMAN_INPUT', 'WAIT');

-- CreateEnum
CREATE TYPE "AIAgentStepStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AIAgentToolCategory" AS ENUM ('CRM', 'EMAIL', 'SOCIAL', 'ANALYTICS', 'SEO', 'N8N', 'BILLING', 'KNOWLEDGE', 'MEMORY', 'WEB', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AIAgentApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AIAgentKnowledgeSourceType" AS ENUM ('DOCUMENT', 'UPLOAD', 'CRM_RECORD', 'WEBSITE_CONTENT', 'SEO_DATA', 'ANALYTICS_REPORT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AIAgentKnowledgeStatus" AS ENUM ('PENDING', 'PROCESSING', 'INDEXED', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "AIAgentTriggerType" AS ENUM ('MANUAL', 'SCHEDULE', 'EVENT', 'WEBHOOK', 'N8N_WORKFLOW');

-- CreateEnum
CREATE TYPE "AIAgentMemoryType" AS ENUM ('SHORT_TERM', 'LONG_TERM', 'APPROVED_FACT', 'USER_PREFERENCE');

-- CreateEnum
CREATE TYPE "AIAgentDelegationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "AIModelProvider" AS ENUM ('OPENAI', 'ANTHROPIC', 'GEMINI', 'GROQ', 'OPENROUTER', 'CUSTOM');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WorkspaceNotificationType" ADD VALUE 'SOCIAL_INBOX_ITEM_ASSIGNED';
ALTER TYPE "WorkspaceNotificationType" ADD VALUE 'SOCIAL_INBOX_ITEM_MENTION';
ALTER TYPE "WorkspaceNotificationType" ADD VALUE 'SOCIAL_INBOX_ITEM_MESSAGE';
ALTER TYPE "WorkspaceNotificationType" ADD VALUE 'SOCIAL_INBOX_ITEM_REPLY';

-- AlterTable
ALTER TABLE "N8nWorkflow" ALTER COLUMN "tags" DROP DEFAULT;

-- CreateTable
CREATE TABLE "SocialPost" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT,
    "accountId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "mediaIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "externalId" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailList" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "EmailListType" NOT NULL DEFAULT 'STATIC',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "contactCount" INTEGER NOT NULL DEFAULT 0,
    "filterJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "EmailList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailListMembership" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "addedById" TEXT,

    CONSTRAINT "EmailListMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailSegment" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "filterJson" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "contactCount" INTEGER NOT NULL DEFAULT 0,
    "lastRefreshedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "EmailSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailSubscription" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "listId" TEXT,
    "status" "EmailSubscriptionStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "source" TEXT,
    "sourceId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "unsubscribedAt" TIMESTAMP(3),
    "unsubscribeToken" TEXT,
    "unsubscribeTokenExpiresAt" TIMESTAMP(3),
    "doubleOptIn" BOOLEAN NOT NULL DEFAULT false,
    "preferences" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailCampaign" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "listId" TEXT,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "preheaderText" TEXT,
    "fromName" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "replyToEmail" TEXT,
    "htmlContent" TEXT NOT NULL,
    "textContent" TEXT,
    "templateId" TEXT,
    "status" "EmailCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "totalRecipients" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "bouncedCount" INTEGER NOT NULL DEFAULT 0,
    "complainedCount" INTEGER NOT NULL DEFAULT 0,
    "openedCount" INTEGER NOT NULL DEFAULT 0,
    "clickedCount" INTEGER NOT NULL DEFAULT 0,
    "unsubscribedCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "EmailCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailDelivery" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "status" "EmailDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "providerMessageId" TEXT,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "bouncedAt" TIMESTAMP(3),
    "bounceType" "EmailBounceType",
    "bounceReason" TEXT,
    "complainedAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "unsubscribedAt" TIMESTAMP(3),
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "lastErrorMessage" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "subject" TEXT,
    "htmlContent" TEXT NOT NULL,
    "textContent" TEXT,
    "variables" JSONB,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailAutomation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "campaignId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "triggerType" "EmailAutomationTriggerType" NOT NULL,
    "triggerConfig" JSONB NOT NULL,
    "status" "EmailAutomationStatus" NOT NULL DEFAULT 'DRAFT',
    "actionsJson" JSONB NOT NULL,
    "entryCriteriaJson" JSONB,
    "exitCriteriaJson" JSONB,
    "frequencyCap" INTEGER,
    "frequencyPeriod" TEXT,
    "maxExecutions" INTEGER,
    "executionCount" INTEGER NOT NULL DEFAULT 0,
    "lastExecutedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "EmailAutomation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailAutomationExecution" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "contextJson" JSONB,

    CONSTRAINT "EmailAutomationExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailWebhookEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "messageId" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "rawPayload" JSONB NOT NULL,
    "processedAt" TIMESTAMP(3),
    "processingError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailUnsubscribeToken" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "listId" TEXT,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailUnsubscribeToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadSource" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "LeadSourceType" NOT NULL,
    "description" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "LeadSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "type" "ContactType" NOT NULL DEFAULT 'PERSON',
    "firstName" TEXT,
    "lastName" TEXT,
    "companyName" TEXT,
    "jobTitle" TEXT,
    "email" VARCHAR(320),
    "phone" VARCHAR(50),
    "secondaryEmail" VARCHAR(320),
    "secondaryPhone" VARCHAR(50),
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postalCode" TEXT,
    "country" TEXT,
    "website" TEXT,
    "linkedinUrl" TEXT,
    "twitterHandle" TEXT,
    "notes" TEXT,
    "timezone" TEXT,
    "language" TEXT,
    "avatarUrl" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactTag" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#6366f1',
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactTagAssignment" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactTagAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "sourceId" TEXT,
    "contactId" TEXT,
    "assignedToId" TEXT,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "score" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT,
    "description" TEXT,
    "value" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "expectedCloseAt" TIMESTAMP(3),
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "referrerUrl" TEXT,
    "landingPageUrl" TEXT,
    "ipAddress" VARCHAR(45),
    "userAgent" TEXT,
    "metadata" JSONB,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "convertedAt" TIMESTAMP(3),
    "convertedToDealId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadActivity" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT,
    "type" "ActivityType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadAssignment" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "fromUserId" TEXT,
    "toUserId" TEXT NOT NULL,
    "reason" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pipeline" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Pipeline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineStage" (
    "id" TEXT NOT NULL,
    "pipelineId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "PipelineStageType" NOT NULL,
    "order" INTEGER NOT NULL,
    "probability" INTEGER NOT NULL DEFAULT 0,
    "color" TEXT NOT NULL DEFAULT '#6366f1',
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PipelineStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "pipelineId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "contactId" TEXT,
    "ownerId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "value" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "DealStatus" NOT NULL DEFAULT 'OPEN',
    "probability" INTEGER NOT NULL DEFAULT 0,
    "expectedCloseAt" TIMESTAMP(3),
    "actualCloseAt" TIMESTAMP(3),
    "lostReason" TEXT,
    "wonReason" TEXT,
    "metadata" JSONB,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealContact" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PRIMARY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealStageHistory" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "fromStageId" TEXT,
    "toStageId" TEXT NOT NULL,
    "changedById" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB,

    CONSTRAINT "DealStageHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMActivity" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "dealId" TEXT,
    "contactId" TEXT,
    "leadId" TEXT,
    "userId" TEXT,
    "type" "ActivityType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "ActivityStatus" NOT NULL DEFAULT 'PENDING',
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMNote" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contactId" TEXT,
    "dealId" TEXT,
    "leadId" TEXT,
    "userId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMTask" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "contactId" TEXT,
    "dealId" TEXT,
    "leadId" TEXT,
    "assignedToId" TEXT,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "ActivityType" NOT NULL DEFAULT 'TASK',
    "status" "ActivityStatus" NOT NULL DEFAULT 'PENDING',
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMForm" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "submitButtonText" TEXT NOT NULL DEFAULT 'Submit',
    "successMessage" TEXT NOT NULL DEFAULT 'Thank you for your submission!',
    "redirectUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "requireRecaptcha" BOOLEAN NOT NULL DEFAULT false,
    "recaptchaSiteKey" TEXT,
    "recaptchaSecretKey" TEXT,
    "notifyEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "webhookUrl" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "CRMForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMFormField" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" "FormFieldType" NOT NULL,
    "name" TEXT NOT NULL,
    "placeholder" TEXT,
    "helpText" TEXT,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL,
    "options" JSONB,
    "validation" JSONB,
    "defaultValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMFormField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMFormSubmission" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "contactId" TEXT,
    "leadId" TEXT,
    "data" JSONB NOT NULL,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "utmTerm" TEXT,
    "utmContent" TEXT,
    "referrerUrl" TEXT,
    "landingPageUrl" TEXT,
    "ipAddress" VARCHAR(45),
    "userAgent" TEXT,
    "recaptchaScore" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "processedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMFormSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialInboxItem" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT,
    "socialAccountId" TEXT NOT NULL,
    "provider" "SocialProvider" NOT NULL,
    "type" "SocialInboxItemType" NOT NULL,
    "status" "SocialInboxItemStatus" NOT NULL DEFAULT 'UNREAD',
    "direction" "SocialInboxItemDirection" NOT NULL DEFAULT 'INBOUND',
    "providerItemId" TEXT NOT NULL,
    "providerConversationId" TEXT,
    "providerParentItemId" TEXT,
    "providerPostId" TEXT,
    "providerAuthorId" TEXT,
    "providerAuthorName" TEXT,
    "providerAuthorHandle" TEXT,
    "providerAuthorImage" TEXT,
    "content" TEXT NOT NULL,
    "contentPreview" TEXT,
    "mediaUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB,
    "assignedToUserId" TEXT,
    "assignedToTeamId" TEXT,
    "assignmentType" "SocialInboxAssignmentType" NOT NULL DEFAULT 'UNASSIGNED',
    "assignedAt" TIMESTAMP(3),
    "assignedByUserId" TEXT,
    "readAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "resolvedByUserId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedByUserId" TEXT,
    "providerCreatedAt" TIMESTAMP(3) NOT NULL,
    "providerUpdatedAt" TIMESTAMP(3),
    "ingestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialInboxItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialConversation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT,
    "socialAccountId" TEXT NOT NULL,
    "provider" "SocialProvider" NOT NULL,
    "providerConversationId" TEXT NOT NULL,
    "status" "SocialConversationStatus" NOT NULL DEFAULT 'OPEN',
    "subject" TEXT,
    "participantCount" INTEGER NOT NULL DEFAULT 0,
    "lastMessageAt" TIMESTAMP(3),
    "lastMessagePreview" TEXT,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "assignedToUserId" TEXT,
    "assignedToTeamId" TEXT,
    "assignmentType" "SocialInboxAssignmentType" NOT NULL DEFAULT 'UNASSIGNED',
    "assignedAt" TIMESTAMP(3),
    "assignedByUserId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialInboxReply" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "inboxItemId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "mediaAssetIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "providerReplyId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "errorCode" TEXT,
    "errorDetails" JSONB,
    "createdByUserId" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialInboxReply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialModerationActionLog" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "inboxItemId" TEXT NOT NULL,
    "socialAccountId" TEXT NOT NULL,
    "action" "SocialModerationAction" NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "providerActionId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "errorCode" TEXT,
    "errorDetails" JSONB,
    "requestPayload" JSONB,
    "responsePayload" JSONB,
    "actorUserId" TEXT NOT NULL,
    "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialModerationActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialInboxNote" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "inboxItemId" TEXT,
    "conversationId" TEXT,
    "content" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "isInternal" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialInboxNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialInboxAuditLog" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "inboxItemId" TEXT,
    "conversationId" TEXT,
    "action" TEXT NOT NULL,
    "previousValue" JSONB,
    "newValue" JSONB,
    "actorUserId" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialInboxAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialWebhookEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "socialAccountId" TEXT NOT NULL,
    "provider" "SocialProvider" NOT NULL,
    "eventType" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "providerDeliveryId" TEXT,
    "payload" JSONB NOT NULL,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "processedAt" TIMESTAMP(3),
    "processingError" TEXT,
    "processingAttempts" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "eventType" "AnalyticsEventType" NOT NULL,
    "source" "AnalyticsEventSource" NOT NULL,
    "sourceEventId" TEXT,
    "sourceEntityType" TEXT,
    "sourceEntityId" TEXT,
    "anonymousId" TEXT,
    "sessionId" TEXT,
    "contactId" TEXT,
    "visitorId" TEXT,
    "utmSource" VARCHAR(200),
    "utmMedium" VARCHAR(200),
    "utmCampaign" VARCHAR(200),
    "utmTerm" VARCHAR(200),
    "utmContent" VARCHAR(200),
    "referrerUrl" VARCHAR(2048),
    "landingPageUrl" VARCHAR(2048),
    "channel" VARCHAR(100),
    "medium" VARCHAR(100),
    "eventName" VARCHAR(100) NOT NULL,
    "pageUrl" VARCHAR(2048),
    "pagePath" VARCHAR(1024),
    "pageTitle" VARCHAR(300),
    "metadata" JSONB,
    "revenueAmount" DECIMAL(12,2),
    "revenueCurrency" VARCHAR(3),
    "conversionValue" DECIMAL(12,2),
    "conversionCurrency" VARCHAR(3),
    "consentGiven" BOOLEAN NOT NULL DEFAULT false,
    "trackingAllowed" BOOLEAN NOT NULL DEFAULT true,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ingestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributionTouchpoint" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "analyticsEventId" TEXT NOT NULL,
    "visitorId" TEXT,
    "contactId" TEXT,
    "sessionId" TEXT,
    "channel" VARCHAR(100),
    "medium" VARCHAR(100),
    "campaign" VARCHAR(200),
    "content" VARCHAR(200),
    "term" VARCHAR(200),
    "referrerUrl" VARCHAR(2048),
    "landingPageUrl" VARCHAR(2048),
    "touchpointIndex" INTEGER NOT NULL DEFAULT 0,
    "totalTouchpoints" INTEGER NOT NULL DEFAULT 0,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttributionTouchpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributionResult" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "model" "AttributionModel" NOT NULL,
    "attributionWindowDays" INTEGER NOT NULL DEFAULT 90,
    "attributionWindowType" "AttributionWindowType" NOT NULL DEFAULT 'DAYS',
    "conversionEventId" TEXT NOT NULL,
    "conversionType" TEXT NOT NULL,
    "conversionValue" DECIMAL(12,2),
    "conversionCurrency" VARCHAR(3),
    "contactId" TEXT,
    "dealId" TEXT,
    "attributedTouchpoints" JSONB NOT NULL,
    "channelAttribution" JSONB,
    "mediumAttribution" JSONB,
    "campaignAttribution" JSONB,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "computationVersion" TEXT NOT NULL DEFAULT '1.0',
    "metadata" JSONB,

    CONSTRAINT "AttributionResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "eventType" "RevenueEventType" NOT NULL,
    "sourceEntityType" TEXT NOT NULL,
    "sourceEntityId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "amountUsd" DECIMAL(12,2),
    "exchangeRate" DECIMAL(10,6),
    "exchangeRateAt" TIMESTAMP(3),
    "attributedAmount" DECIMAL(12,2),
    "attributedAmountUsd" DECIMAL(12,2),
    "attributionResultId" TEXT,
    "contactId" TEXT,
    "dealId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'VERIFIED',
    "verifiedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RevenueEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CurrencyExchangeRate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "fromCurrency" VARCHAR(3) NOT NULL,
    "toCurrency" VARCHAR(3) NOT NULL,
    "rate" DECIMAL(10,6) NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CurrencyExchangeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedReport" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "reportType" VARCHAR(100) NOT NULL,
    "config" JSONB NOT NULL,
    "schedule" JSONB,
    "isScheduled" BOOLEAN NOT NULL DEFAULT false,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportExport" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "savedReportId" TEXT,
    "reportType" VARCHAR(100) NOT NULL,
    "format" "ReportFormat" NOT NULL DEFAULT 'CSV',
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "config" JSONB NOT NULL,
    "filePath" TEXT,
    "fileSize" INTEGER,
    "rowCount" INTEGER,
    "errorMessage" TEXT,
    "requestedById" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AggregationJob" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "jobType" "AggregationJobType" NOT NULL,
    "status" "AggregationJobStatus" NOT NULL DEFAULT 'PENDING',
    "config" JSONB NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "cursor" TEXT,
    "processedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "scheduledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AggregationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsConfiguration" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "defaultAttributionModel" "AttributionModel" NOT NULL DEFAULT 'LINEAR',
    "attributionWindowDays" INTEGER NOT NULL DEFAULT 90,
    "attributionWindowType" "AttributionWindowType" NOT NULL DEFAULT 'DAYS',
    "positionBasedFirstWeight" DECIMAL(3,2) NOT NULL DEFAULT 0.4,
    "positionBasedLastWeight" DECIMAL(3,2) NOT NULL DEFAULT 0.4,
    "positionBasedMiddleWeight" DECIMAL(3,2) NOT NULL DEFAULT 0.2,
    "timeDecayHalfLifeDays" INTEGER NOT NULL DEFAULT 7,
    "baseCurrency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "autoCurrencyConversion" BOOLEAN NOT NULL DEFAULT false,
    "exchangeRateProvider" TEXT,
    "exchangeRateApiKey" TEXT,
    "eventRetentionDays" INTEGER NOT NULL DEFAULT 730,
    "aggregationRetentionDays" INTEGER NOT NULL DEFAULT 2555,
    "piiRetentionDays" INTEGER NOT NULL DEFAULT 90,
    "requireConsentForTracking" BOOLEAN NOT NULL DEFAULT true,
    "anonymizeIpAddresses" BOOLEAN NOT NULL DEFAULT true,
    "hashAnonymousIds" BOOLEAN NOT NULL DEFAULT false,
    "hourlyRollupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "dailyRollupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "attributionRecomputeEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalyticsConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsConsentLog" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "websiteId" TEXT,
    "anonymousId" TEXT NOT NULL,
    "consentGiven" BOOLEAN NOT NULL,
    "consentCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "consentVersion" TEXT NOT NULL DEFAULT '1.0',
    "ipHash" VARCHAR(64),
    "userAgent" VARCHAR(500),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsConsentLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingPlan" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "status" "BillingPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "monthlyPriceCents" INTEGER NOT NULL,
    "annualPriceCents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "setupFeeCents" INTEGER NOT NULL DEFAULT 0,
    "trialDays" INTEGER NOT NULL DEFAULT 0,
    "trialRequiresPayment" BOOLEAN NOT NULL DEFAULT false,
    "maxSocialAccounts" INTEGER,
    "maxPublishedPosts" INTEGER,
    "maxAIGenerations" INTEGER,
    "maxTeamMembers" INTEGER,
    "maxWebsites" INTEGER,
    "maxTrackedEvents" INTEGER,
    "maxCRMContacts" INTEGER,
    "maxCRMLeads" INTEGER,
    "maxEmailSends" INTEGER,
    "maxAPIRequests" INTEGER,
    "maxStorageGB" INTEGER,
    "maxN8NIntegrations" INTEGER,
    "maxN8NExecutions" INTEGER,
    "features" JSONB NOT NULL DEFAULT '{}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPopular" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceSubscription" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "billingPlanId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'INCOMPLETE',
    "billingInterval" "BillingInterval" NOT NULL DEFAULT 'MONTHLY',
    "provider" "PaymentProvider" NOT NULL,
    "providerCustomerId" TEXT NOT NULL,
    "providerSubscriptionId" TEXT,
    "providerPriceId" TEXT,
    "currentPeriodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trialStart" TIMESTAMP(3),
    "trialEnd" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "gracePeriodDays" INTEGER NOT NULL DEFAULT 7,
    "gracePeriodEndsAt" TIMESTAMP(3),
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "priceCents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "pauseCollection" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkspaceSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingCustomer" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "providerCustomerId" TEXT NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "name" TEXT,
    "phone" VARCHAR(50),
    "taxId" VARCHAR(100),
    "address" JSONB,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingCustomer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethodReference" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "customerId" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "providerPaymentMethodId" TEXT NOT NULL,
    "type" "PaymentMethodType" NOT NULL,
    "brand" TEXT,
    "last4" VARCHAR(4),
    "expMonth" INTEGER,
    "expYear" INTEGER,
    "bankName" TEXT,
    "accountLast4" TEXT,
    "country" VARCHAR(2),
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentMethodReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentTransaction" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "customerId" TEXT NOT NULL,
    "paymentMethodId" TEXT,
    "invoiceId" TEXT,
    "provider" "PaymentProvider" NOT NULL,
    "providerTransactionId" TEXT NOT NULL,
    "providerInvoiceId" TEXT,
    "type" "TransactionType" NOT NULL DEFAULT 'CHARGE',
    "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "amountCents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "amountRefundedCents" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "idempotencyKey" VARCHAR(128),
    "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "failureCode" TEXT,
    "refundedAt" TIMESTAMP(3),
    "refundReason" TEXT,
    "isReconciled" BOOLEAN NOT NULL DEFAULT false,
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "customerId" TEXT NOT NULL,
    "provider" "PaymentProvider",
    "providerInvoiceId" TEXT,
    "number" TEXT NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "amountPaidCents" INTEGER NOT NULL DEFAULT 0,
    "amountDueCents" INTEGER NOT NULL DEFAULT 0,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3),
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "voidedAt" TIMESTAMP(3),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "documentUrl" TEXT,
    "documentGeneratedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceLineItem" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "transactionId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPriceCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "type" "TransactionType" NOT NULL DEFAULT 'CHARGE',
    "usageMetric" "UsageMetric",
    "usageQuantity" INTEGER,
    "usageUnit" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingWebhookEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "provider" "PaymentProvider" NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" "WebhookEventType" NOT NULL,
    "status" "WebhookProcessingStatus" NOT NULL DEFAULT 'RECEIVED',
    "rawPayload" TEXT NOT NULL,
    "processedPayload" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "lastError" TEXT,
    "processedAt" TIMESTAMP(3),
    "signatureVerified" BOOLEAN NOT NULL DEFAULT false,
    "subscriptionId" TEXT,
    "transactionId" TEXT,
    "invoiceId" TEXT,
    "customerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageRecord" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "metric" "UsageMetric" NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'count',
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "referenceId" TEXT,
    "referenceType" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsageRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageAggregation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "metric" "UsageMetric" NOT NULL,
    "period" "UsageAggregationPeriod" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "limitQuantity" INTEGER,
    "overageQuantity" INTEGER NOT NULL DEFAULT 0,
    "overagePriceCents" INTEGER NOT NULL DEFAULT 0,
    "isBilled" BOOLEAN NOT NULL DEFAULT false,
    "billedAt" TIMESTAMP(3),
    "billedTransactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsageAggregation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionChange" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "type" "SubscriptionChangeType" NOT NULL,
    "fromPlanId" TEXT,
    "toPlanId" TEXT,
    "fromInterval" "BillingInterval",
    "toInterval" "BillingInterval",
    "fromQuantity" INTEGER,
    "toQuantity" INTEGER,
    "fromPriceCents" INTEGER,
    "toPriceCents" INTEGER,
    "prorationCents" INTEGER NOT NULL DEFAULT 0,
    "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "reason" TEXT,
    "initiatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingConfiguration" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "billingEmail" VARCHAR(255) NOT NULL,
    "billingName" TEXT,
    "billingPhone" VARCHAR(50),
    "taxId" VARCHAR(100),
    "billingAddress" JSONB,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "taxExempt" BOOLEAN NOT NULL DEFAULT false,
    "taxExemptCertificate" TEXT,
    "taxCalculationEnabled" BOOLEAN NOT NULL DEFAULT true,
    "invoicePrefix" TEXT NOT NULL DEFAULT 'INV',
    "invoiceNumberSequence" INTEGER NOT NULL DEFAULT 1,
    "autoChargeInvoices" BOOLEAN NOT NULL DEFAULT true,
    "invoiceDueDays" INTEGER NOT NULL DEFAULT 30,
    "paymentGracePeriodDays" INTEGER NOT NULL DEFAULT 7,
    "cancellationGracePeriodDays" INTEGER NOT NULL DEFAULT 0,
    "primaryProvider" "PaymentProvider" NOT NULL DEFAULT 'PAYSTACK',
    "paystackEnabled" BOOLEAN NOT NULL DEFAULT false,
    "flutterwaveEnabled" BOOLEAN NOT NULL DEFAULT false,
    "stripeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "usageMeteringEnabled" BOOLEAN NOT NULL DEFAULT true,
    "usageRolloverEnabled" BOOLEAN NOT NULL DEFAULT false,
    "notifyOnPaymentFailure" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnSubscriptionChange" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnUsageLimit" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnInvoiceDue" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOProject" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "SEOProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "defaultLanguage" TEXT NOT NULL DEFAULT 'en',
    "defaultCountry" TEXT NOT NULL DEFAULT 'US',
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOProperty" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "websiteId" TEXT,
    "type" "SEOPropertyType" NOT NULL DEFAULT 'WEBSITE',
    "name" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "preferredProtocol" TEXT NOT NULL DEFAULT 'https',
    "preferredDomain" TEXT,
    "subdomain" TEXT,
    "pathPrefix" TEXT,
    "verificationStatus" "SEOVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "lastVerifiedAt" TIMESTAMP(3),
    "crawlSettings" JSONB NOT NULL DEFAULT '{}',
    "searchConsolePropertyId" TEXT,
    "bingWebmasterPropertyId" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOProperty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOVerification" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "method" "SEOVerificationMethod" NOT NULL,
    "token" TEXT NOT NULL,
    "dnsRecordName" TEXT,
    "dnsRecordType" TEXT,
    "htmlFilePath" TEXT,
    "htmlTagContent" TEXT,
    "status" "SEOVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verifiedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "expiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOPage" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "url" VARCHAR(2048) NOT NULL,
    "canonicalUrl" VARCHAR(2048),
    "title" VARCHAR(600),
    "metaDescription" TEXT,
    "robotsDirectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ogTitle" VARCHAR(300),
    "ogDescription" TEXT,
    "ogImage" VARCHAR(2048),
    "ogType" VARCHAR(100),
    "twitterCard" VARCHAR(50),
    "twitterTitle" VARCHAR(300),
    "twitterDescription" TEXT,
    "twitterImage" VARCHAR(2048),
    "structuredData" JSONB,
    "headingStructure" JSONB,
    "images" JSONB,
    "internalLinks" JSONB,
    "wordCount" INTEGER,
    "contentHash" VARCHAR(64),
    "lastCrawledAt" TIMESTAMP(3),
    "lastAuditAt" TIMESTAMP(3),
    "indexable" BOOLEAN NOT NULL DEFAULT true,
    "crawlDepth" INTEGER NOT NULL DEFAULT 0,
    "httpStatus" INTEGER,
    "responseTimeMs" INTEGER,
    "redirectChain" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOCrawlJob" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "status" "SEOCrawlStatus" NOT NULL DEFAULT 'PENDING',
    "trigger" TEXT NOT NULL DEFAULT 'MANUAL',
    "sitemapUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "startUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxPages" INTEGER NOT NULL DEFAULT 1000,
    "maxDepth" INTEGER NOT NULL DEFAULT 10,
    "respectRobotsTxt" BOOLEAN NOT NULL DEFAULT true,
    "crawlDelayMs" INTEGER NOT NULL DEFAULT 1000,
    "userAgent" TEXT NOT NULL DEFAULT 'GrowthManagerBot/1.0',
    "allowSubdomains" BOOLEAN NOT NULL DEFAULT false,
    "allowExternalLinks" BOOLEAN NOT NULL DEFAULT false,
    "pagesCrawled" INTEGER NOT NULL DEFAULT 0,
    "pagesQueued" INTEGER NOT NULL DEFAULT 0,
    "pagesFailed" INTEGER NOT NULL DEFAULT 0,
    "issuesFound" INTEGER NOT NULL DEFAULT 0,
    "criticalIssues" INTEGER NOT NULL DEFAULT 0,
    "highIssues" INTEGER NOT NULL DEFAULT 0,
    "mediumIssues" INTEGER NOT NULL DEFAULT 0,
    "lowIssues" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "idempotencyKey" VARCHAR(128),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOCrawlJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOCrawlIssue" (
    "id" TEXT NOT NULL,
    "crawlJobId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "pageId" TEXT,
    "url" VARCHAR(2048) NOT NULL,
    "category" "SEOCrawlIssueCategory" NOT NULL,
    "severity" "SEOCrawlIssueSeverity" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "recommendation" TEXT,
    "evidence" JSONB,
    "affectedUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "firstDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOCrawlIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOAudit" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "crawlJobId" TEXT,
    "status" "SEOAuditStatus" NOT NULL DEFAULT 'PENDING',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scope" JSONB NOT NULL DEFAULT '{}',
    "overallScore" INTEGER,
    "criticalCount" INTEGER NOT NULL DEFAULT 0,
    "highCount" INTEGER NOT NULL DEFAULT 0,
    "mediumCount" INTEGER NOT NULL DEFAULT 0,
    "lowCount" INTEGER NOT NULL DEFAULT 0,
    "infoCount" INTEGER NOT NULL DEFAULT 0,
    "pagesAnalyzed" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "reportData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOKeyword" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "propertyId" TEXT,
    "groupId" TEXT,
    "keyword" VARCHAR(500) NOT NULL,
    "normalizedKeyword" VARCHAR(500) NOT NULL,
    "intent" "SEOKeywordIntent",
    "language" TEXT NOT NULL DEFAULT 'en',
    "country" TEXT NOT NULL DEFAULT 'US',
    "searchVolume" INTEGER,
    "difficulty" INTEGER,
    "cpc" INTEGER,
    "targetUrl" VARCHAR(2048),
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "isTracked" BOOLEAN NOT NULL DEFAULT true,
    "lastObservedAt" TIMESTAMP(3),
    "currentPosition" INTEGER,
    "bestPosition" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOKeyword_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOKeywordGroup" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" VARCHAR(7),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOKeywordGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOKeywordObservation" (
    "id" TEXT NOT NULL,
    "keywordId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "position" INTEGER,
    "url" VARCHAR(2048),
    "searchVolume" INTEGER,
    "clicks" INTEGER,
    "impressions" INTEGER,
    "ctr" DOUBLE PRECISION,
    "date" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'SEARCH_CONSOLE',
    "device" TEXT,
    "country" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SEOKeywordObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchConsoleConnection" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "googleAccountEmail" TEXT NOT NULL,
    "accessTokenEncrypted" TEXT NOT NULL,
    "refreshTokenEncrypted" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "propertyIdGoogle" TEXT NOT NULL,
    "permissionLevel" "SearchConsolePermissionLevel" NOT NULL DEFAULT 'RESTRICTED',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "syncEnabled" BOOLEAN NOT NULL DEFAULT true,
    "syncFrequencyHours" INTEGER NOT NULL DEFAULT 24,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchConsoleConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchPerformanceRecord" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "query" VARCHAR(500) NOT NULL,
    "page" VARCHAR(2048) NOT NULL,
    "country" VARCHAR(2) NOT NULL,
    "device" VARCHAR(20) NOT NULL,
    "searchType" VARCHAR(20) NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "ctr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchPerformanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOCompetitor" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "name" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "trackedKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastAnalyzedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOCompetitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BacklinkRecord" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "sourceUrl" VARCHAR(2048) NOT NULL,
    "targetUrl" VARCHAR(2048) NOT NULL,
    "anchorText" TEXT,
    "referringDomain" TEXT NOT NULL,
    "targetDomain" TEXT NOT NULL,
    "linkType" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "lostAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "domainAuthority" INTEGER,
    "pageAuthority" INTEGER,
    "spamScore" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'IMPORT',
    "importBatchId" VARCHAR(64),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BacklinkRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOReport" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "SEOReportType" NOT NULL,
    "status" "SEOReportStatus" NOT NULL DEFAULT 'PENDING',
    "description" TEXT,
    "config" JSONB NOT NULL DEFAULT '{}',
    "filters" JSONB NOT NULL DEFAULT '{}',
    "fileUrl" TEXT,
    "fileSize" INTEGER,
    "generatedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "scheduledCron" TEXT,
    "lastSentAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SEOSyncJob" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "propertyId" TEXT,
    "type" "SEOSyncJobType" NOT NULL,
    "status" "SEOSyncJobStatus" NOT NULL DEFAULT 'PENDING',
    "config" JSONB NOT NULL DEFAULT '{}',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "itemsProcessed" INTEGER NOT NULL DEFAULT 0,
    "itemsTotal" INTEGER NOT NULL DEFAULT 0,
    "itemsFailed" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "cronExpression" TEXT,
    "idempotencyKey" VARCHAR(128),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SEOSyncJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "instructions" TEXT NOT NULL,
    "purpose" "AIAgentPurpose" NOT NULL,
    "status" "AIAgentStatus" NOT NULL DEFAULT 'ACTIVE',
    "modelProvider" "AIModelProvider" NOT NULL,
    "modelName" TEXT NOT NULL,
    "modelSettings" JSONB NOT NULL DEFAULT '{}',
    "fallbackProviders" JSONB NOT NULL DEFAULT '[]',
    "enabledTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "toolPermissions" JSONB NOT NULL DEFAULT '{}',
    "knowledgeSourceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "knowledgeSettings" JSONB NOT NULL DEFAULT '{}',
    "maxSteps" INTEGER NOT NULL DEFAULT 10,
    "maxDurationSeconds" INTEGER NOT NULL DEFAULT 300,
    "maxTokensPerExecution" INTEGER NOT NULL DEFAULT 100000,
    "maxToolCallsPerExecution" INTEGER NOT NULL DEFAULT 50,
    "monthlyTokenBudget" INTEGER,
    "monthlyCostBudgetUsd" DECIMAL(12,4),
    "dailyTokenBudget" INTEGER,
    "dailyCostBudgetUsd" DECIMAL(12,4),
    "scheduleCron" TEXT,
    "scheduleTimezone" TEXT DEFAULT 'UTC',
    "scheduleEnabled" BOOLEAN NOT NULL DEFAULT false,
    "requireApprovalFor" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "approvalPolicy" JSONB NOT NULL DEFAULT '{}',
    "parentAgentId" TEXT,
    "delegationDepth" INTEGER NOT NULL DEFAULT 0,
    "maxDelegationDepth" INTEGER NOT NULL DEFAULT 3,
    "canDelegate" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "AIAgent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentVersion" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "instructions" TEXT NOT NULL,
    "modelProvider" "AIModelProvider" NOT NULL,
    "modelName" TEXT NOT NULL,
    "modelSettings" JSONB NOT NULL DEFAULT '{}',
    "fallbackProviders" JSONB NOT NULL DEFAULT '[]',
    "enabledTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "toolPermissions" JSONB NOT NULL DEFAULT '{}',
    "knowledgeSourceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "knowledgeSettings" JSONB NOT NULL DEFAULT '{}',
    "maxSteps" INTEGER NOT NULL DEFAULT 10,
    "maxDurationSeconds" INTEGER NOT NULL DEFAULT 300,
    "maxTokensPerExecution" INTEGER NOT NULL DEFAULT 100000,
    "maxToolCallsPerExecution" INTEGER NOT NULL DEFAULT 50,
    "monthlyTokenBudget" INTEGER,
    "monthlyCostBudgetUsd" DECIMAL(12,4),
    "dailyTokenBudget" INTEGER,
    "dailyCostBudgetUsd" DECIMAL(12,4),
    "scheduleCron" TEXT,
    "scheduleTimezone" TEXT,
    "scheduleEnabled" BOOLEAN NOT NULL DEFAULT false,
    "requireApprovalFor" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "approvalPolicy" JSONB NOT NULL DEFAULT '{}',
    "canDelegate" BOOLEAN NOT NULL DEFAULT false,
    "maxDelegationDepth" INTEGER NOT NULL DEFAULT 3,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "changelog" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "AIAgentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentExecution" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentVersion" INTEGER NOT NULL,
    "status" "AIAgentExecutionStatus" NOT NULL DEFAULT 'PENDING',
    "initiatedBy" TEXT NOT NULL,
    "initiationType" TEXT NOT NULL,
    "triggerId" TEXT,
    "parentExecutionId" TEXT,
    "input" JSONB NOT NULL DEFAULT '{}',
    "output" JSONB,
    "finalOutput" JSONB,
    "modelProvider" "AIModelProvider" NOT NULL,
    "modelName" TEXT NOT NULL,
    "modelSettings" JSONB NOT NULL DEFAULT '{}',
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "totalSteps" INTEGER NOT NULL DEFAULT 0,
    "promptTokens" INTEGER NOT NULL DEFAULT 0,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "actualCostUsd" DECIMAL(12,6),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "lastStepAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "idempotencyKey" VARCHAR(128),
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "AIAgentExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentExecutionStep" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "type" "AIAgentStepType" NOT NULL,
    "status" "AIAgentStepStatus" NOT NULL DEFAULT 'PENDING',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "input" JSONB NOT NULL DEFAULT '{}',
    "output" JSONB,
    "modelProvider" "AIModelProvider",
    "modelName" TEXT,
    "promptTokens" INTEGER,
    "completionTokens" INTEGER,
    "totalTokens" INTEGER,
    "estimatedCostUsd" DECIMAL(12,6),
    "toolName" TEXT,
    "toolCategory" "AIAgentToolCategory",
    "toolInput" JSONB,
    "toolOutput" JSONB,
    "toolDurationMs" INTEGER,
    "toolExecutionId" TEXT,
    "approvalId" TEXT,
    "delegatedAgentId" TEXT,
    "delegationId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "AIAgentExecutionStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentTool" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "AIAgentToolCategory" NOT NULL,
    "inputSchema" JSONB NOT NULL,
    "outputSchema" JSONB NOT NULL,
    "timeoutSeconds" INTEGER NOT NULL DEFAULT 30,
    "maxRetries" INTEGER NOT NULL DEFAULT 2,
    "rateLimitPerMinute" INTEGER,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "approvalRule" JSONB,
    "requiredPermissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sensitiveAction" BOOLEAN NOT NULL DEFAULT false,
    "idempotent" BOOLEAN NOT NULL DEFAULT false,
    "handler" TEXT NOT NULL,
    "handlerConfig" JSONB NOT NULL DEFAULT '{}',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isSystem" BOOLEAN NOT NULL DEFAULT true,
    "availableForAgents" BOOLEAN NOT NULL DEFAULT true,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentToolExecution" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "stepId" TEXT,
    "toolId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "input" JSONB NOT NULL DEFAULT '{}',
    "output" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "maxRetries" INTEGER NOT NULL DEFAULT 2,
    "idempotencyKey" VARCHAR(128),
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "AIAgentToolExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentApproval" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "stepId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "actionPayload" JSONB NOT NULL DEFAULT '{}',
    "actionPayloadHash" VARCHAR(64) NOT NULL,
    "status" "AIAgentApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "assignedTo" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "assignedRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "expiresAt" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentKnowledgeSource" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "AIAgentKnowledgeSourceType" NOT NULL,
    "status" "AIAgentKnowledgeStatus" NOT NULL DEFAULT 'PENDING',
    "sourceConfig" JSONB NOT NULL DEFAULT '{}',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "chunkSize" INTEGER NOT NULL DEFAULT 1000,
    "chunkOverlap" INTEGER NOT NULL DEFAULT 200,
    "embeddingModel" TEXT NOT NULL DEFAULT 'text-embedding-3-small',
    "embeddingDimensions" INTEGER NOT NULL DEFAULT 1536,
    "topK" INTEGER NOT NULL DEFAULT 5,
    "similarityThreshold" DOUBLE PRECISION NOT NULL DEFAULT 0.7,
    "metadataFilters" JSONB NOT NULL DEFAULT '{}',
    "documentCount" INTEGER NOT NULL DEFAULT 0,
    "chunkCount" INTEGER NOT NULL DEFAULT 0,
    "lastIndexedAt" TIMESTAMP(3),
    "indexingError" TEXT,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "allowedAgentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "AIAgentKnowledgeSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentKnowledgeDocument" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "contentHash" VARCHAR(64) NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "chunkCount" INTEGER NOT NULL DEFAULT 0,
    "chunksIndexed" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "indexedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentKnowledgeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentKnowledgeChunk" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "contentHash" VARCHAR(64) NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "embeddingId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIAgentKnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentMemory" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT,
    "type" "AIAgentMemoryType" NOT NULL,
    "key" VARCHAR(256) NOT NULL,
    "value" JSONB NOT NULL DEFAULT '{}',
    "content" TEXT,
    "source" TEXT NOT NULL,
    "sourceExecutionId" TEXT,
    "sourceUserId" TEXT,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "allowedAgentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "visibility" TEXT NOT NULL DEFAULT 'agent',
    "expiresAt" TIMESTAMP(3),
    "isApproved" BOOLEAN NOT NULL DEFAULT false,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "accessCount" INTEGER NOT NULL DEFAULT 0,
    "lastAccessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentMemory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentSchedule" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "cronExpression" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "inputTemplate" JSONB NOT NULL DEFAULT '{}',
    "maxConcurrent" INTEGER NOT NULL DEFAULT 1,
    "maxExecutionsPerDay" INTEGER,
    "maxExecutionsPerMonth" INTEGER,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "runCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "AIAgentSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentTrigger" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "AIAgentTriggerType" NOT NULL,
    "eventType" TEXT,
    "eventFilter" JSONB NOT NULL DEFAULT '{}',
    "webhookSecret" VARCHAR(128),
    "n8nWorkflowId" TEXT,
    "inputTemplate" JSONB NOT NULL DEFAULT '{}',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "dedupeKey" VARCHAR(128),
    "maxExecutionsPerMinute" INTEGER NOT NULL DEFAULT 10,
    "maxExecutionsPerHour" INTEGER NOT NULL DEFAULT 100,
    "maxExecutionsPerDay" INTEGER NOT NULL DEFAULT 1000,
    "lastTriggeredAt" TIMESTAMP(3),
    "triggerCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "AIAgentTrigger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentUsage" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "executionCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "cancellationCount" INTEGER NOT NULL DEFAULT 0,
    "promptTokens" INTEGER NOT NULL DEFAULT 0,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "actualCostUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "toolCallCount" INTEGER NOT NULL DEFAULT 0,
    "toolSuccessCount" INTEGER NOT NULL DEFAULT 0,
    "toolFailureCount" INTEGER NOT NULL DEFAULT 0,
    "avgDurationMs" INTEGER,
    "p50DurationMs" INTEGER,
    "p95DurationMs" INTEGER,
    "p99DurationMs" INTEGER,
    "providerBreakdown" JSONB NOT NULL DEFAULT '{}',
    "modelBreakdown" JSONB NOT NULL DEFAULT '{}',
    "toolBreakdown" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentBudget" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT,
    "periodType" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "tokenLimit" INTEGER,
    "costLimitUsd" DECIMAL(12,4),
    "executionLimit" INTEGER,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "costUsedUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "executionsUsed" INTEGER NOT NULL DEFAULT 0,
    "alertThresholdPercent" INTEGER NOT NULL DEFAULT 80,
    "alertSent" BOOLEAN NOT NULL DEFAULT false,
    "alertSentAt" TIMESTAMP(3),
    "enforceHardLimit" BOOLEAN NOT NULL DEFAULT true,
    "blockOnExceed" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAgentDelegation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "parentExecutionId" TEXT NOT NULL,
    "childAgentId" TEXT NOT NULL,
    "parentAgentId" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "input" JSONB NOT NULL DEFAULT '{}',
    "output" JSONB,
    "status" "AIAgentDelegationStatus" NOT NULL DEFAULT 'PENDING',
    "maxSteps" INTEGER NOT NULL DEFAULT 5,
    "maxDurationSeconds" INTEGER NOT NULL DEFAULT 120,
    "maxTokens" INTEGER NOT NULL DEFAULT 50000,
    "childExecutionId" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAgentDelegation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SocialPost_workspaceId_status_idx" ON "SocialPost"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "SocialPost_workspaceId_provider_idx" ON "SocialPost"("workspaceId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "SocialPost_workspaceId_id_key" ON "SocialPost"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "EmailList_workspaceId_type_idx" ON "EmailList"("workspaceId", "type");

-- CreateIndex
CREATE INDEX "EmailList_workspaceId_isActive_idx" ON "EmailList"("workspaceId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "EmailList_workspaceId_id_key" ON "EmailList"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailList_workspaceId_name_key" ON "EmailList"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "EmailListMembership_workspaceId_contactId_idx" ON "EmailListMembership"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "EmailListMembership_workspaceId_listId_idx" ON "EmailListMembership"("workspaceId", "listId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailListMembership_workspaceId_listId_contactId_key" ON "EmailListMembership"("workspaceId", "listId", "contactId");

-- CreateIndex
CREATE INDEX "EmailSegment_workspaceId_isActive_idx" ON "EmailSegment"("workspaceId", "isActive");

-- CreateIndex
CREATE INDEX "EmailSegment_workspaceId_listId_idx" ON "EmailSegment"("workspaceId", "listId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailSegment_workspaceId_id_key" ON "EmailSegment"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailSegment_listId_name_key" ON "EmailSegment"("listId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "EmailSubscription_unsubscribeToken_key" ON "EmailSubscription"("unsubscribeToken");

-- CreateIndex
CREATE INDEX "EmailSubscription_workspaceId_contactId_idx" ON "EmailSubscription"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "EmailSubscription_workspaceId_listId_idx" ON "EmailSubscription"("workspaceId", "listId");

-- CreateIndex
CREATE INDEX "EmailSubscription_workspaceId_status_idx" ON "EmailSubscription"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "EmailSubscription_unsubscribeToken_idx" ON "EmailSubscription"("unsubscribeToken");

-- CreateIndex
CREATE UNIQUE INDEX "EmailSubscription_workspaceId_id_key" ON "EmailSubscription"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailSubscription_workspaceId_contactId_listId_key" ON "EmailSubscription"("workspaceId", "contactId", "listId");

-- CreateIndex
CREATE INDEX "EmailCampaign_workspaceId_status_idx" ON "EmailCampaign"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "EmailCampaign_workspaceId_listId_idx" ON "EmailCampaign"("workspaceId", "listId");

-- CreateIndex
CREATE INDEX "EmailCampaign_workspaceId_scheduledAt_idx" ON "EmailCampaign"("workspaceId", "scheduledAt");

-- CreateIndex
CREATE INDEX "EmailCampaign_workspaceId_createdAt_idx" ON "EmailCampaign"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailCampaign_workspaceId_id_key" ON "EmailCampaign"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDelivery_idempotencyKey_key" ON "EmailDelivery"("idempotencyKey");

-- CreateIndex
CREATE INDEX "EmailDelivery_workspaceId_campaignId_idx" ON "EmailDelivery"("workspaceId", "campaignId");

-- CreateIndex
CREATE INDEX "EmailDelivery_workspaceId_status_idx" ON "EmailDelivery"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "EmailDelivery_workspaceId_contactId_idx" ON "EmailDelivery"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "EmailDelivery_workspaceId_nextRetryAt_idx" ON "EmailDelivery"("workspaceId", "nextRetryAt");

-- CreateIndex
CREATE INDEX "EmailDelivery_idempotencyKey_idx" ON "EmailDelivery"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDelivery_workspaceId_id_key" ON "EmailDelivery"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDelivery_workspaceId_campaignId_contactId_key" ON "EmailDelivery"("workspaceId", "campaignId", "contactId");

-- CreateIndex
CREATE INDEX "EmailTemplate_workspaceId_isSystem_idx" ON "EmailTemplate"("workspaceId", "isSystem");

-- CreateIndex
CREATE UNIQUE INDEX "EmailTemplate_workspaceId_id_key" ON "EmailTemplate"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailTemplate_workspaceId_name_key" ON "EmailTemplate"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "EmailAutomation_workspaceId_status_idx" ON "EmailAutomation"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "EmailAutomation_workspaceId_triggerType_idx" ON "EmailAutomation"("workspaceId", "triggerType");

-- CreateIndex
CREATE UNIQUE INDEX "EmailAutomation_workspaceId_id_key" ON "EmailAutomation"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "EmailAutomationExecution_workspaceId_automationId_idx" ON "EmailAutomationExecution"("workspaceId", "automationId");

-- CreateIndex
CREATE INDEX "EmailAutomationExecution_workspaceId_contactId_idx" ON "EmailAutomationExecution"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "EmailAutomationExecution_workspaceId_status_idx" ON "EmailAutomationExecution"("workspaceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EmailAutomationExecution_workspaceId_id_key" ON "EmailAutomationExecution"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "EmailWebhookEvent_workspaceId_eventType_idx" ON "EmailWebhookEvent"("workspaceId", "eventType");

-- CreateIndex
CREATE INDEX "EmailWebhookEvent_workspaceId_email_idx" ON "EmailWebhookEvent"("workspaceId", "email");

-- CreateIndex
CREATE INDEX "EmailWebhookEvent_workspaceId_createdAt_idx" ON "EmailWebhookEvent"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailWebhookEvent_integrationId_providerEventId_key" ON "EmailWebhookEvent"("integrationId", "providerEventId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailUnsubscribeToken_token_key" ON "EmailUnsubscribeToken"("token");

-- CreateIndex
CREATE INDEX "EmailUnsubscribeToken_workspaceId_contactId_idx" ON "EmailUnsubscribeToken"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "EmailUnsubscribeToken_token_idx" ON "EmailUnsubscribeToken"("token");

-- CreateIndex
CREATE INDEX "EmailUnsubscribeToken_expiresAt_idx" ON "EmailUnsubscribeToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailUnsubscribeToken_workspaceId_id_key" ON "EmailUnsubscribeToken"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "LeadSource_workspaceId_type_idx" ON "LeadSource"("workspaceId", "type");

-- CreateIndex
CREATE INDEX "LeadSource_workspaceId_isActive_idx" ON "LeadSource"("workspaceId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LeadSource_workspaceId_id_key" ON "LeadSource"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "LeadSource_workspaceId_name_key" ON "LeadSource"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_type_idx" ON "Contact"("workspaceId", "type");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_companyName_idx" ON "Contact"("workspaceId", "companyName");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_isDeleted_idx" ON "Contact"("workspaceId", "isDeleted");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_createdAt_idx" ON "Contact"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_email_idx" ON "Contact"("workspaceId", "email");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_phone_idx" ON "Contact"("workspaceId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Contact_workspaceId_id_key" ON "Contact"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "ContactTag_workspaceId_idx" ON "ContactTag"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactTag_workspaceId_id_key" ON "ContactTag"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ContactTag_workspaceId_name_key" ON "ContactTag"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "ContactTagAssignment_contactId_idx" ON "ContactTagAssignment"("contactId");

-- CreateIndex
CREATE INDEX "ContactTagAssignment_tagId_idx" ON "ContactTagAssignment"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactTagAssignment_contactId_tagId_key" ON "ContactTagAssignment"("contactId", "tagId");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_status_idx" ON "Lead"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_assignedToId_idx" ON "Lead"("workspaceId", "assignedToId");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_sourceId_idx" ON "Lead"("workspaceId", "sourceId");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_contactId_idx" ON "Lead"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_isDeleted_idx" ON "Lead"("workspaceId", "isDeleted");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_createdAt_idx" ON "Lead"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_score_idx" ON "Lead"("workspaceId", "score");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_workspaceId_id_key" ON "Lead"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "LeadActivity_leadId_occurredAt_idx" ON "LeadActivity"("leadId", "occurredAt");

-- CreateIndex
CREATE INDEX "LeadActivity_workspaceId_type_idx" ON "LeadActivity"("workspaceId", "type");

-- CreateIndex
CREATE INDEX "LeadActivity_workspaceId_userId_idx" ON "LeadActivity"("workspaceId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "LeadActivity_workspaceId_id_key" ON "LeadActivity"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "LeadAssignment_leadId_assignedAt_idx" ON "LeadAssignment"("leadId", "assignedAt");

-- CreateIndex
CREATE INDEX "LeadAssignment_workspaceId_toUserId_idx" ON "LeadAssignment"("workspaceId", "toUserId");

-- CreateIndex
CREATE UNIQUE INDEX "LeadAssignment_workspaceId_id_key" ON "LeadAssignment"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "Pipeline_workspaceId_isActive_idx" ON "Pipeline"("workspaceId", "isActive");

-- CreateIndex
CREATE INDEX "Pipeline_workspaceId_isDefault_idx" ON "Pipeline"("workspaceId", "isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "Pipeline_workspaceId_id_key" ON "Pipeline"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Pipeline_workspaceId_name_key" ON "Pipeline"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "PipelineStage_pipelineId_order_idx" ON "PipelineStage"("pipelineId", "order");

-- CreateIndex
CREATE INDEX "PipelineStage_workspaceId_idx" ON "PipelineStage"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineStage_workspaceId_id_key" ON "PipelineStage"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineStage_pipelineId_order_key" ON "PipelineStage"("pipelineId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineStage_pipelineId_name_key" ON "PipelineStage"("pipelineId", "name");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_pipelineId_idx" ON "Deal"("workspaceId", "pipelineId");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_stageId_idx" ON "Deal"("workspaceId", "stageId");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_ownerId_idx" ON "Deal"("workspaceId", "ownerId");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_status_idx" ON "Deal"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_expectedCloseAt_idx" ON "Deal"("workspaceId", "expectedCloseAt");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_isDeleted_idx" ON "Deal"("workspaceId", "isDeleted");

-- CreateIndex
CREATE INDEX "Deal_workspaceId_createdAt_idx" ON "Deal"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Deal_workspaceId_id_key" ON "Deal"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "DealContact_dealId_idx" ON "DealContact"("dealId");

-- CreateIndex
CREATE INDEX "DealContact_contactId_idx" ON "DealContact"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "DealContact_dealId_contactId_key" ON "DealContact"("dealId", "contactId");

-- CreateIndex
CREATE INDEX "DealStageHistory_dealId_changedAt_idx" ON "DealStageHistory"("dealId", "changedAt");

-- CreateIndex
CREATE INDEX "DealStageHistory_workspaceId_idx" ON "DealStageHistory"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "DealStageHistory_workspaceId_id_key" ON "DealStageHistory"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "CRMActivity_workspaceId_type_idx" ON "CRMActivity"("workspaceId", "type");

-- CreateIndex
CREATE INDEX "CRMActivity_workspaceId_status_idx" ON "CRMActivity"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "CRMActivity_workspaceId_userId_idx" ON "CRMActivity"("workspaceId", "userId");

-- CreateIndex
CREATE INDEX "CRMActivity_dealId_occurredAt_idx" ON "CRMActivity"("dealId", "occurredAt");

-- CreateIndex
CREATE INDEX "CRMActivity_contactId_occurredAt_idx" ON "CRMActivity"("contactId", "occurredAt");

-- CreateIndex
CREATE INDEX "CRMActivity_leadId_occurredAt_idx" ON "CRMActivity"("leadId", "occurredAt");

-- CreateIndex
CREATE INDEX "CRMActivity_workspaceId_dueAt_idx" ON "CRMActivity"("workspaceId", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "CRMActivity_workspaceId_id_key" ON "CRMActivity"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "CRMNote_workspaceId_userId_idx" ON "CRMNote"("workspaceId", "userId");

-- CreateIndex
CREATE INDEX "CRMNote_contactId_createdAt_idx" ON "CRMNote"("contactId", "createdAt");

-- CreateIndex
CREATE INDEX "CRMNote_dealId_createdAt_idx" ON "CRMNote"("dealId", "createdAt");

-- CreateIndex
CREATE INDEX "CRMNote_leadId_createdAt_idx" ON "CRMNote"("leadId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CRMNote_workspaceId_id_key" ON "CRMNote"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "CRMTask_workspaceId_status_idx" ON "CRMTask"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "CRMTask_workspaceId_assignedToId_idx" ON "CRMTask"("workspaceId", "assignedToId");

-- CreateIndex
CREATE INDEX "CRMTask_workspaceId_dueAt_idx" ON "CRMTask"("workspaceId", "dueAt");

-- CreateIndex
CREATE INDEX "CRMTask_contactId_dueAt_idx" ON "CRMTask"("contactId", "dueAt");

-- CreateIndex
CREATE INDEX "CRMTask_dealId_dueAt_idx" ON "CRMTask"("dealId", "dueAt");

-- CreateIndex
CREATE INDEX "CRMTask_leadId_dueAt_idx" ON "CRMTask"("leadId", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "CRMTask_workspaceId_id_key" ON "CRMTask"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "CRMForm_workspaceId_isActive_idx" ON "CRMForm"("workspaceId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "CRMForm_workspaceId_id_key" ON "CRMForm"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CRMForm_workspaceId_name_key" ON "CRMForm"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "CRMFormField_formId_order_idx" ON "CRMFormField"("formId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "CRMFormField_formId_name_key" ON "CRMFormField"("formId", "name");

-- CreateIndex
CREATE INDEX "CRMFormSubmission_workspaceId_formId_idx" ON "CRMFormSubmission"("workspaceId", "formId");

-- CreateIndex
CREATE INDEX "CRMFormSubmission_workspaceId_contactId_idx" ON "CRMFormSubmission"("workspaceId", "contactId");

-- CreateIndex
CREATE INDEX "CRMFormSubmission_workspaceId_leadId_idx" ON "CRMFormSubmission"("workspaceId", "leadId");

-- CreateIndex
CREATE INDEX "CRMFormSubmission_workspaceId_status_idx" ON "CRMFormSubmission"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "CRMFormSubmission_workspaceId_createdAt_idx" ON "CRMFormSubmission"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CRMFormSubmission_workspaceId_id_key" ON "CRMFormSubmission"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SocialInboxItem_workspaceId_status_providerCreatedAt_idx" ON "SocialInboxItem"("workspaceId", "status", "providerCreatedAt");

-- CreateIndex
CREATE INDEX "SocialInboxItem_workspaceId_socialAccountId_status_provider_idx" ON "SocialInboxItem"("workspaceId", "socialAccountId", "status", "providerCreatedAt");

-- CreateIndex
CREATE INDEX "SocialInboxItem_workspaceId_brandId_status_providerCreatedA_idx" ON "SocialInboxItem"("workspaceId", "brandId", "status", "providerCreatedAt");

-- CreateIndex
CREATE INDEX "SocialInboxItem_workspaceId_assignedToUserId_status_idx" ON "SocialInboxItem"("workspaceId", "assignedToUserId", "status");

-- CreateIndex
CREATE INDEX "SocialInboxItem_workspaceId_providerConversationId_provider_idx" ON "SocialInboxItem"("workspaceId", "providerConversationId", "providerCreatedAt");

-- CreateIndex
CREATE INDEX "SocialInboxItem_workspaceId_type_status_idx" ON "SocialInboxItem"("workspaceId", "type", "status");

-- CreateIndex
CREATE INDEX "SocialInboxItem_providerItemId_idx" ON "SocialInboxItem"("providerItemId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialInboxItem_workspaceId_id_key" ON "SocialInboxItem"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SocialInboxItem_ws_acct_item_key" ON "SocialInboxItem"("workspaceId", "socialAccountId", "providerItemId");

-- CreateIndex
CREATE INDEX "SocialConversation_workspaceId_status_lastMessageAt_idx" ON "SocialConversation"("workspaceId", "status", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SocialConversation_workspaceId_socialAccountId_status_idx" ON "SocialConversation"("workspaceId", "socialAccountId", "status");

-- CreateIndex
CREATE INDEX "SocialConversation_workspaceId_brandId_status_idx" ON "SocialConversation"("workspaceId", "brandId", "status");

-- CreateIndex
CREATE INDEX "SocialConversation_workspaceId_assignedToUserId_status_idx" ON "SocialConversation"("workspaceId", "assignedToUserId", "status");

-- CreateIndex
CREATE INDEX "SocialConversation_providerConversationId_idx" ON "SocialConversation"("providerConversationId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialConversation_workspaceId_id_key" ON "SocialConversation"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SocialConversation_ws_acct_conv_key" ON "SocialConversation"("workspaceId", "socialAccountId", "providerConversationId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialConversation_ws_conv_key" ON "SocialConversation"("workspaceId", "providerConversationId");

-- CreateIndex
CREATE INDEX "SocialInboxReply_workspaceId_inboxItemId_createdAt_idx" ON "SocialInboxReply"("workspaceId", "inboxItemId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxReply_workspaceId_createdByUserId_createdAt_idx" ON "SocialInboxReply"("workspaceId", "createdByUserId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxReply_providerReplyId_idx" ON "SocialInboxReply"("providerReplyId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialInboxReply_workspaceId_id_key" ON "SocialInboxReply"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SocialModerationActionLog_workspaceId_inboxItemId_performed_idx" ON "SocialModerationActionLog"("workspaceId", "inboxItemId", "performedAt");

-- CreateIndex
CREATE INDEX "SocialModerationActionLog_workspaceId_socialAccountId_perfo_idx" ON "SocialModerationActionLog"("workspaceId", "socialAccountId", "performedAt");

-- CreateIndex
CREATE INDEX "SocialModerationActionLog_workspaceId_actorUserId_performed_idx" ON "SocialModerationActionLog"("workspaceId", "actorUserId", "performedAt");

-- CreateIndex
CREATE INDEX "SocialModerationActionLog_action_status_performedAt_idx" ON "SocialModerationActionLog"("action", "status", "performedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialModerationActionLog_workspaceId_id_key" ON "SocialModerationActionLog"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SocialInboxNote_workspaceId_inboxItemId_createdAt_idx" ON "SocialInboxNote"("workspaceId", "inboxItemId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxNote_workspaceId_conversationId_createdAt_idx" ON "SocialInboxNote"("workspaceId", "conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxNote_workspaceId_createdByUserId_createdAt_idx" ON "SocialInboxNote"("workspaceId", "createdByUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialInboxNote_workspaceId_id_key" ON "SocialInboxNote"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SocialInboxAuditLog_workspaceId_inboxItemId_createdAt_idx" ON "SocialInboxAuditLog"("workspaceId", "inboxItemId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxAuditLog_workspaceId_conversationId_createdAt_idx" ON "SocialInboxAuditLog"("workspaceId", "conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxAuditLog_workspaceId_actorUserId_createdAt_idx" ON "SocialInboxAuditLog"("workspaceId", "actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "SocialInboxAuditLog_action_createdAt_idx" ON "SocialInboxAuditLog"("action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialInboxAuditLog_workspaceId_id_key" ON "SocialInboxAuditLog"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SocialWebhookEvent_workspaceId_processed_receivedAt_idx" ON "SocialWebhookEvent"("workspaceId", "processed", "receivedAt");

-- CreateIndex
CREATE INDEX "SocialWebhookEvent_workspaceId_socialAccountId_eventType_idx" ON "SocialWebhookEvent"("workspaceId", "socialAccountId", "eventType");

-- CreateIndex
CREATE INDEX "SocialWebhookEvent_providerEventId_idx" ON "SocialWebhookEvent"("providerEventId");

-- CreateIndex
CREATE INDEX "SocialWebhookEvent_providerDeliveryId_idx" ON "SocialWebhookEvent"("providerDeliveryId");

-- CreateIndex
CREATE UNIQUE INDEX "SocialWebhookEvent_workspaceId_id_key" ON "SocialWebhookEvent"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SocialWebhookEvent_ws_acct_event_key" ON "SocialWebhookEvent"("workspaceId", "socialAccountId", "providerEventId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_eventType_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_source_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "source", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_anonymousId_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "anonymousId", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_sessionId_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "sessionId", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_contactId_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "contactId", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_utmCampaign_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "utmCampaign", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_channel_medium_occurredAt_idx" ON "AnalyticsEvent"("workspaceId", "channel", "medium", "occurredAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_sourceEventId_idx" ON "AnalyticsEvent"("sourceEventId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_workspaceId_ingestedAt_idx" ON "AnalyticsEvent"("workspaceId", "ingestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsEvent_workspaceId_id_key" ON "AnalyticsEvent"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AttributionTouchpoint_workspaceId_contactId_occurredAt_idx" ON "AttributionTouchpoint"("workspaceId", "contactId", "occurredAt");

-- CreateIndex
CREATE INDEX "AttributionTouchpoint_workspaceId_visitorId_occurredAt_idx" ON "AttributionTouchpoint"("workspaceId", "visitorId", "occurredAt");

-- CreateIndex
CREATE INDEX "AttributionTouchpoint_workspaceId_channel_medium_occurredAt_idx" ON "AttributionTouchpoint"("workspaceId", "channel", "medium", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "AttributionTouchpoint_workspaceId_id_key" ON "AttributionTouchpoint"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AttributionResult_workspaceId_model_computedAt_idx" ON "AttributionResult"("workspaceId", "model", "computedAt");

-- CreateIndex
CREATE INDEX "AttributionResult_workspaceId_contactId_computedAt_idx" ON "AttributionResult"("workspaceId", "contactId", "computedAt");

-- CreateIndex
CREATE INDEX "AttributionResult_workspaceId_dealId_computedAt_idx" ON "AttributionResult"("workspaceId", "dealId", "computedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AttributionResult_workspaceId_id_key" ON "AttributionResult"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AttributionResult_conversion_model_key" ON "AttributionResult"("workspaceId", "conversionEventId", "model");

-- CreateIndex
CREATE INDEX "RevenueEvent_workspaceId_occurredAt_idx" ON "RevenueEvent"("workspaceId", "occurredAt");

-- CreateIndex
CREATE INDEX "RevenueEvent_workspaceId_eventType_occurredAt_idx" ON "RevenueEvent"("workspaceId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "RevenueEvent_workspaceId_contactId_occurredAt_idx" ON "RevenueEvent"("workspaceId", "contactId", "occurredAt");

-- CreateIndex
CREATE INDEX "RevenueEvent_workspaceId_dealId_occurredAt_idx" ON "RevenueEvent"("workspaceId", "dealId", "occurredAt");

-- CreateIndex
CREATE INDEX "RevenueEvent_workspaceId_status_occurredAt_idx" ON "RevenueEvent"("workspaceId", "status", "occurredAt");

-- CreateIndex
CREATE INDEX "RevenueEvent_workspaceId_currency_occurredAt_idx" ON "RevenueEvent"("workspaceId", "currency", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueEvent_workspaceId_id_key" ON "RevenueEvent"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "CurrencyExchangeRate_workspaceId_fromCurrency_toCurrency_va_idx" ON "CurrencyExchangeRate"("workspaceId", "fromCurrency", "toCurrency", "validFrom");

-- CreateIndex
CREATE INDEX "CurrencyExchangeRate_workspaceId_recordedAt_idx" ON "CurrencyExchangeRate"("workspaceId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CurrencyExchangeRate_workspaceId_id_key" ON "CurrencyExchangeRate"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CurrencyExchangeRate_ws_from_to_from_key" ON "CurrencyExchangeRate"("workspaceId", "fromCurrency", "toCurrency", "validFrom");

-- CreateIndex
CREATE INDEX "SavedReport_workspaceId_createdById_idx" ON "SavedReport"("workspaceId", "createdById");

-- CreateIndex
CREATE INDEX "SavedReport_workspaceId_isScheduled_nextRunAt_idx" ON "SavedReport"("workspaceId", "isScheduled", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "SavedReport_workspaceId_id_key" ON "SavedReport"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "ReportExport_workspaceId_status_createdAt_idx" ON "ReportExport"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ReportExport_workspaceId_savedReportId_createdAt_idx" ON "ReportExport"("workspaceId", "savedReportId", "createdAt");

-- CreateIndex
CREATE INDEX "ReportExport_workspaceId_requestedById_createdAt_idx" ON "ReportExport"("workspaceId", "requestedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReportExport_workspaceId_id_key" ON "ReportExport"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AggregationJob_workspaceId_jobType_status_scheduledAt_idx" ON "AggregationJob"("workspaceId", "jobType", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "AggregationJob_workspaceId_status_scheduledAt_idx" ON "AggregationJob"("workspaceId", "status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "AggregationJob_workspaceId_id_key" ON "AggregationJob"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsConfiguration_workspaceId_key" ON "AnalyticsConfiguration"("workspaceId");

-- CreateIndex
CREATE INDEX "AnalyticsConfiguration_workspaceId_idx" ON "AnalyticsConfiguration"("workspaceId");

-- CreateIndex
CREATE INDEX "AnalyticsConsentLog_workspaceId_anonymousId_createdAt_idx" ON "AnalyticsConsentLog"("workspaceId", "anonymousId", "createdAt");

-- CreateIndex
CREATE INDEX "AnalyticsConsentLog_workspaceId_websiteId_createdAt_idx" ON "AnalyticsConsentLog"("workspaceId", "websiteId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsConsentLog_workspaceId_id_key" ON "AnalyticsConsentLog"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "BillingPlan_workspaceId_status_sortOrder_idx" ON "BillingPlan"("workspaceId", "status", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "BillingPlan_workspace_slug_key" ON "BillingPlan"("workspaceId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "BillingPlan_workspaceId_id_key" ON "BillingPlan"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "WorkspaceSubscription_workspaceId_status_idx" ON "WorkspaceSubscription"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "WorkspaceSubscription_workspaceId_provider_providerCustomer_idx" ON "WorkspaceSubscription"("workspaceId", "provider", "providerCustomerId");

-- CreateIndex
CREATE INDEX "WorkspaceSubscription_providerSubscriptionId_idx" ON "WorkspaceSubscription"("providerSubscriptionId");

-- CreateIndex
CREATE INDEX "WorkspaceSubscription_currentPeriodEnd_status_idx" ON "WorkspaceSubscription"("currentPeriodEnd", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceSubscription_workspaceId_id_key" ON "WorkspaceSubscription"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceSubscription_provider_sub_key" ON "WorkspaceSubscription"("provider", "providerSubscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingCustomer_workspaceId_key" ON "BillingCustomer"("workspaceId");

-- CreateIndex
CREATE INDEX "BillingCustomer_workspaceId_idx" ON "BillingCustomer"("workspaceId");

-- CreateIndex
CREATE INDEX "BillingCustomer_email_idx" ON "BillingCustomer"("email");

-- CreateIndex
CREATE UNIQUE INDEX "BillingCustomer_provider_customer_key" ON "BillingCustomer"("provider", "providerCustomerId");

-- CreateIndex
CREATE INDEX "PaymentMethodReference_workspaceId_isDefault_idx" ON "PaymentMethodReference"("workspaceId", "isDefault");

-- CreateIndex
CREATE INDEX "PaymentMethodReference_subscriptionId_idx" ON "PaymentMethodReference"("subscriptionId");

-- CreateIndex
CREATE INDEX "PaymentMethodReference_customerId_idx" ON "PaymentMethodReference"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMethodReference_workspaceId_id_key" ON "PaymentMethodReference"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMethodReference_provider_pm_key" ON "PaymentMethodReference"("provider", "providerPaymentMethodId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_workspaceId_status_initiatedAt_idx" ON "PaymentTransaction"("workspaceId", "status", "initiatedAt");

-- CreateIndex
CREATE INDEX "PaymentTransaction_workspaceId_subscriptionId_initiatedAt_idx" ON "PaymentTransaction"("workspaceId", "subscriptionId", "initiatedAt");

-- CreateIndex
CREATE INDEX "PaymentTransaction_customerId_initiatedAt_idx" ON "PaymentTransaction"("customerId", "initiatedAt");

-- CreateIndex
CREATE INDEX "PaymentTransaction_subscriptionId_status_idx" ON "PaymentTransaction"("subscriptionId", "status");

-- CreateIndex
CREATE INDEX "PaymentTransaction_invoiceId_idx" ON "PaymentTransaction"("invoiceId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_idempotencyKey_idx" ON "PaymentTransaction"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_workspaceId_id_key" ON "PaymentTransaction"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_provider_txn_key" ON "PaymentTransaction"("provider", "providerTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_idempotency_key" ON "PaymentTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Invoice_workspaceId_status_issuedAt_idx" ON "Invoice"("workspaceId", "status", "issuedAt");

-- CreateIndex
CREATE INDEX "Invoice_workspaceId_subscriptionId_periodStart_idx" ON "Invoice"("workspaceId", "subscriptionId", "periodStart");

-- CreateIndex
CREATE INDEX "Invoice_workspaceId_customerId_issuedAt_idx" ON "Invoice"("workspaceId", "customerId", "issuedAt");

-- CreateIndex
CREATE INDEX "Invoice_dueAt_status_idx" ON "Invoice"("dueAt", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_workspaceId_id_key" ON "Invoice"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_workspace_number_key" ON "Invoice"("workspaceId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_provider_invoice_key" ON "Invoice"("provider", "providerInvoiceId");

-- CreateIndex
CREATE INDEX "InvoiceLineItem_workspaceId_invoiceId_sortOrder_idx" ON "InvoiceLineItem"("workspaceId", "invoiceId", "sortOrder");

-- CreateIndex
CREATE INDEX "InvoiceLineItem_workspaceId_usageMetric_idx" ON "InvoiceLineItem"("workspaceId", "usageMetric");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLineItem_workspaceId_id_key" ON "InvoiceLineItem"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "BillingWebhookEvent_workspaceId_status_createdAt_idx" ON "BillingWebhookEvent"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "BillingWebhookEvent_provider_eventType_createdAt_idx" ON "BillingWebhookEvent"("provider", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "BillingWebhookEvent_subscriptionId_idx" ON "BillingWebhookEvent"("subscriptionId");

-- CreateIndex
CREATE INDEX "BillingWebhookEvent_transactionId_idx" ON "BillingWebhookEvent"("transactionId");

-- CreateIndex
CREATE INDEX "BillingWebhookEvent_invoiceId_idx" ON "BillingWebhookEvent"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingWebhookEvent_workspaceId_id_key" ON "BillingWebhookEvent"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BillingWebhookEvent_provider_event_key" ON "BillingWebhookEvent"("provider", "providerEventId");

-- CreateIndex
CREATE INDEX "UsageRecord_workspaceId_subscriptionId_metric_periodStart_idx" ON "UsageRecord"("workspaceId", "subscriptionId", "metric", "periodStart");

-- CreateIndex
CREATE INDEX "UsageRecord_workspaceId_metric_recordedAt_idx" ON "UsageRecord"("workspaceId", "metric", "recordedAt");

-- CreateIndex
CREATE INDEX "UsageRecord_referenceId_referenceType_idx" ON "UsageRecord"("referenceId", "referenceType");

-- CreateIndex
CREATE INDEX "UsageRecord_subscriptionId_periodStart_periodEnd_idx" ON "UsageRecord"("subscriptionId", "periodStart", "periodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "UsageRecord_workspaceId_id_key" ON "UsageRecord"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "UsageRecord_idempotency_key" ON "UsageRecord"("idempotencyKey");

-- CreateIndex
CREATE INDEX "UsageAggregation_workspaceId_subscriptionId_period_periodSt_idx" ON "UsageAggregation"("workspaceId", "subscriptionId", "period", "periodStart");

-- CreateIndex
CREATE INDEX "UsageAggregation_workspaceId_metric_periodStart_idx" ON "UsageAggregation"("workspaceId", "metric", "periodStart");

-- CreateIndex
CREATE INDEX "UsageAggregation_isBilled_periodStart_idx" ON "UsageAggregation"("isBilled", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "UsageAggregation_workspaceId_id_key" ON "UsageAggregation"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "UsageAggregation_sub_metric_period_key" ON "UsageAggregation"("subscriptionId", "metric", "period", "periodStart");

-- CreateIndex
CREATE INDEX "SubscriptionChange_workspaceId_subscriptionId_effectiveAt_idx" ON "SubscriptionChange"("workspaceId", "subscriptionId", "effectiveAt");

-- CreateIndex
CREATE INDEX "SubscriptionChange_subscriptionId_type_effectiveAt_idx" ON "SubscriptionChange"("subscriptionId", "type", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionChange_workspaceId_id_key" ON "SubscriptionChange"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BillingConfiguration_workspaceId_key" ON "BillingConfiguration"("workspaceId");

-- CreateIndex
CREATE INDEX "BillingConfiguration_workspaceId_idx" ON "BillingConfiguration"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingConfiguration_workspaceId_id_key" ON "BillingConfiguration"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SEOProject_workspaceId_status_createdAt_idx" ON "SEOProject"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SEOProject_workspaceId_updatedAt_idx" ON "SEOProject"("workspaceId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SEOProject_workspaceId_id_key" ON "SEOProject"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SEOProperty_workspaceId_projectId_verificationStatus_idx" ON "SEOProperty"("workspaceId", "projectId", "verificationStatus");

-- CreateIndex
CREATE INDEX "SEOProperty_workspaceId_searchConsolePropertyId_idx" ON "SEOProperty"("workspaceId", "searchConsolePropertyId");

-- CreateIndex
CREATE INDEX "SEOProperty_workspaceId_isPrimary_idx" ON "SEOProperty"("workspaceId", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "SEOProperty_workspaceId_id_key" ON "SEOProperty"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOProperty_project_domain_type_key" ON "SEOProperty"("projectId", "domain", "type");

-- CreateIndex
CREATE UNIQUE INDEX "SEOProperty_workspace_domain_type_key" ON "SEOProperty"("workspaceId", "domain", "type");

-- CreateIndex
CREATE INDEX "SEOVerification_workspaceId_propertyId_status_idx" ON "SEOVerification"("workspaceId", "propertyId", "status");

-- CreateIndex
CREATE INDEX "SEOVerification_propertyId_status_expiresAt_idx" ON "SEOVerification"("propertyId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "SEOVerification_workspaceId_id_key" ON "SEOVerification"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOVerification_property_method_key" ON "SEOVerification"("propertyId", "method");

-- CreateIndex
CREATE UNIQUE INDEX "SEOPage_url_key" ON "SEOPage"("url");

-- CreateIndex
CREATE INDEX "SEOPage_workspaceId_propertyId_lastCrawledAt_idx" ON "SEOPage"("workspaceId", "propertyId", "lastCrawledAt");

-- CreateIndex
CREATE INDEX "SEOPage_workspaceId_propertyId_indexable_idx" ON "SEOPage"("workspaceId", "propertyId", "indexable");

-- CreateIndex
CREATE INDEX "SEOPage_workspaceId_contentHash_idx" ON "SEOPage"("workspaceId", "contentHash");

-- CreateIndex
CREATE INDEX "SEOPage_propertyId_httpStatus_idx" ON "SEOPage"("propertyId", "httpStatus");

-- CreateIndex
CREATE UNIQUE INDEX "SEOPage_workspaceId_id_key" ON "SEOPage"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOPage_property_url_key" ON "SEOPage"("propertyId", "url");

-- CreateIndex
CREATE INDEX "SEOCrawlJob_workspaceId_propertyId_status_createdAt_idx" ON "SEOCrawlJob"("workspaceId", "propertyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SEOCrawlJob_propertyId_status_startedAt_idx" ON "SEOCrawlJob"("propertyId", "status", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SEOCrawlJob_workspaceId_id_key" ON "SEOCrawlJob"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOCrawlJob_workspace_idempotency_key" ON "SEOCrawlJob"("workspaceId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "SEOCrawlIssue_workspaceId_propertyId_category_severity_idx" ON "SEOCrawlIssue"("workspaceId", "propertyId", "category", "severity");

-- CreateIndex
CREATE INDEX "SEOCrawlIssue_workspaceId_propertyId_isResolved_lastDetecte_idx" ON "SEOCrawlIssue"("workspaceId", "propertyId", "isResolved", "lastDetectedAt");

-- CreateIndex
CREATE INDEX "SEOCrawlIssue_crawlJobId_category_severity_idx" ON "SEOCrawlIssue"("crawlJobId", "category", "severity");

-- CreateIndex
CREATE INDEX "SEOCrawlIssue_pageId_isResolved_idx" ON "SEOCrawlIssue"("pageId", "isResolved");

-- CreateIndex
CREATE UNIQUE INDEX "SEOCrawlIssue_workspaceId_id_key" ON "SEOCrawlIssue"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SEOAudit_workspaceId_propertyId_status_createdAt_idx" ON "SEOAudit"("workspaceId", "propertyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SEOAudit_propertyId_status_completedAt_idx" ON "SEOAudit"("propertyId", "status", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SEOAudit_workspaceId_id_key" ON "SEOAudit"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SEOKeyword_workspaceId_projectId_isTracked_lastObservedAt_idx" ON "SEOKeyword"("workspaceId", "projectId", "isTracked", "lastObservedAt");

-- CreateIndex
CREATE INDEX "SEOKeyword_workspaceId_propertyId_isTracked_idx" ON "SEOKeyword"("workspaceId", "propertyId", "isTracked");

-- CreateIndex
CREATE INDEX "SEOKeyword_workspaceId_groupId_idx" ON "SEOKeyword"("workspaceId", "groupId");

-- CreateIndex
CREATE INDEX "SEOKeyword_workspaceId_intent_idx" ON "SEOKeyword"("workspaceId", "intent");

-- CreateIndex
CREATE INDEX "SEOKeyword_normalizedKeyword_language_country_idx" ON "SEOKeyword"("normalizedKeyword", "language", "country");

-- CreateIndex
CREATE UNIQUE INDEX "SEOKeyword_workspaceId_id_key" ON "SEOKeyword"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOKeyword_project_normkw_lang_country_key" ON "SEOKeyword"("projectId", "normalizedKeyword", "language", "country");

-- CreateIndex
CREATE INDEX "SEOKeywordGroup_workspaceId_projectId_createdAt_idx" ON "SEOKeywordGroup"("workspaceId", "projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SEOKeywordGroup_workspaceId_id_key" ON "SEOKeywordGroup"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOKeywordGroup_project_name_key" ON "SEOKeywordGroup"("projectId", "name");

-- CreateIndex
CREATE INDEX "SEOKeywordObservation_workspaceId_keywordId_date_idx" ON "SEOKeywordObservation"("workspaceId", "keywordId", "date");

-- CreateIndex
CREATE INDEX "SEOKeywordObservation_workspaceId_date_source_idx" ON "SEOKeywordObservation"("workspaceId", "date", "source");

-- CreateIndex
CREATE INDEX "SEOKeywordObservation_keywordId_position_idx" ON "SEOKeywordObservation"("keywordId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "SEOKeywordObservation_workspaceId_id_key" ON "SEOKeywordObservation"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOKeywordObservation_keyword_date_source_device_country_key" ON "SEOKeywordObservation"("keywordId", "date", "source", "device", "country");

-- CreateIndex
CREATE UNIQUE INDEX "SearchConsoleConnection_propertyId_key" ON "SearchConsoleConnection"("propertyId");

-- CreateIndex
CREATE INDEX "SearchConsoleConnection_workspaceId_isActive_syncEnabled_idx" ON "SearchConsoleConnection"("workspaceId", "isActive", "syncEnabled");

-- CreateIndex
CREATE INDEX "SearchConsoleConnection_propertyIdGoogle_idx" ON "SearchConsoleConnection"("propertyIdGoogle");

-- CreateIndex
CREATE UNIQUE INDEX "SearchConsoleConnection_workspaceId_id_key" ON "SearchConsoleConnection"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SearchPerformanceRecord_workspaceId_connectionId_date_idx" ON "SearchPerformanceRecord"("workspaceId", "connectionId", "date");

-- CreateIndex
CREATE INDEX "SearchPerformanceRecord_workspaceId_date_query_idx" ON "SearchPerformanceRecord"("workspaceId", "date", "query");

-- CreateIndex
CREATE INDEX "SearchPerformanceRecord_workspaceId_date_page_idx" ON "SearchPerformanceRecord"("workspaceId", "date", "page");

-- CreateIndex
CREATE INDEX "SearchPerformanceRecord_connectionId_clicks_idx" ON "SearchPerformanceRecord"("connectionId", "clicks");

-- CreateIndex
CREATE INDEX "SearchPerformanceRecord_connectionId_impressions_idx" ON "SearchPerformanceRecord"("connectionId", "impressions");

-- CreateIndex
CREATE UNIQUE INDEX "SearchPerformanceRecord_workspaceId_id_key" ON "SearchPerformanceRecord"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SearchPerformanceRecord_unique_key" ON "SearchPerformanceRecord"("connectionId", "date", "query", "page", "country", "device", "searchType");

-- CreateIndex
CREATE INDEX "SEOCompetitor_workspaceId_projectId_isActive_idx" ON "SEOCompetitor"("workspaceId", "projectId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SEOCompetitor_workspaceId_id_key" ON "SEOCompetitor"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOCompetitor_project_domain_key" ON "SEOCompetitor"("projectId", "domain");

-- CreateIndex
CREATE INDEX "BacklinkRecord_workspaceId_propertyId_referringDomain_idx" ON "BacklinkRecord"("workspaceId", "propertyId", "referringDomain");

-- CreateIndex
CREATE INDEX "BacklinkRecord_workspaceId_propertyId_targetUrl_idx" ON "BacklinkRecord"("workspaceId", "propertyId", "targetUrl");

-- CreateIndex
CREATE INDEX "BacklinkRecord_workspaceId_propertyId_status_lastSeenAt_idx" ON "BacklinkRecord"("workspaceId", "propertyId", "status", "lastSeenAt");

-- CreateIndex
CREATE INDEX "BacklinkRecord_referringDomain_targetDomain_idx" ON "BacklinkRecord"("referringDomain", "targetDomain");

-- CreateIndex
CREATE INDEX "BacklinkRecord_importBatchId_idx" ON "BacklinkRecord"("importBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "BacklinkRecord_workspaceId_id_key" ON "BacklinkRecord"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "BacklinkRecord_property_source_target_key" ON "BacklinkRecord"("propertyId", "sourceUrl", "targetUrl");

-- CreateIndex
CREATE INDEX "SEOReport_workspaceId_projectId_type_status_idx" ON "SEOReport"("workspaceId", "projectId", "type", "status");

-- CreateIndex
CREATE INDEX "SEOReport_workspaceId_createdBy_createdAt_idx" ON "SEOReport"("workspaceId", "createdBy", "createdAt");

-- CreateIndex
CREATE INDEX "SEOReport_scheduledCron_status_idx" ON "SEOReport"("scheduledCron", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SEOReport_workspaceId_id_key" ON "SEOReport"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "SEOSyncJob_workspaceId_projectId_type_status_idx" ON "SEOSyncJob"("workspaceId", "projectId", "type", "status");

-- CreateIndex
CREATE INDEX "SEOSyncJob_workspaceId_propertyId_status_nextRunAt_idx" ON "SEOSyncJob"("workspaceId", "propertyId", "status", "nextRunAt");

-- CreateIndex
CREATE INDEX "SEOSyncJob_status_nextRunAt_idx" ON "SEOSyncJob"("status", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "SEOSyncJob_workspaceId_id_key" ON "SEOSyncJob"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SEOSyncJob_workspace_idempotency_key" ON "SEOSyncJob"("workspaceId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "AIAgent_workspaceId_status_idx" ON "AIAgent"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "AIAgent_workspaceId_purpose_idx" ON "AIAgent"("workspaceId", "purpose");

-- CreateIndex
CREATE INDEX "AIAgent_workspaceId_createdBy_idx" ON "AIAgent"("workspaceId", "createdBy");

-- CreateIndex
CREATE INDEX "AIAgent_parentAgentId_idx" ON "AIAgent"("parentAgentId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgent_workspaceId_id_key" ON "AIAgent"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AIAgentVersion_agentId_createdAt_idx" ON "AIAgentVersion"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "AIAgentVersion_workspaceId_agentId_idx" ON "AIAgentVersion"("workspaceId", "agentId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentVersion_agentId_version_key" ON "AIAgentVersion"("agentId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentVersion_workspace_agent_version_key" ON "AIAgentVersion"("workspaceId", "agentId", "version");

-- CreateIndex
CREATE INDEX "AIAgentExecution_workspaceId_agentId_status_idx" ON "AIAgentExecution"("workspaceId", "agentId", "status");

-- CreateIndex
CREATE INDEX "AIAgentExecution_workspaceId_initiatedBy_startedAt_idx" ON "AIAgentExecution"("workspaceId", "initiatedBy", "startedAt");

-- CreateIndex
CREATE INDEX "AIAgentExecution_workspaceId_status_startedAt_idx" ON "AIAgentExecution"("workspaceId", "status", "startedAt");

-- CreateIndex
CREATE INDEX "AIAgentExecution_parentExecutionId_idx" ON "AIAgentExecution"("parentExecutionId");

-- CreateIndex
CREATE INDEX "AIAgentExecution_triggerId_idx" ON "AIAgentExecution"("triggerId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentExecution_workspaceId_id_key" ON "AIAgentExecution"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentExecution_idempotency_key" ON "AIAgentExecution"("workspaceId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentExecutionStep_toolExecutionId_key" ON "AIAgentExecutionStep"("toolExecutionId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentExecutionStep_approvalId_key" ON "AIAgentExecutionStep"("approvalId");

-- CreateIndex
CREATE INDEX "AIAgentExecutionStep_executionId_status_idx" ON "AIAgentExecutionStep"("executionId", "status");

-- CreateIndex
CREATE INDEX "AIAgentExecutionStep_workspaceId_executionId_idx" ON "AIAgentExecutionStep"("workspaceId", "executionId");

-- CreateIndex
CREATE INDEX "AIAgentExecutionStep_approvalId_idx" ON "AIAgentExecutionStep"("approvalId");

-- CreateIndex
CREATE INDEX "AIAgentExecutionStep_delegationId_idx" ON "AIAgentExecutionStep"("delegationId");

-- CreateIndex
CREATE INDEX "AIAgentExecutionStep_toolExecutionId_idx" ON "AIAgentExecutionStep"("toolExecutionId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentExecutionStep_executionId_stepNumber_key" ON "AIAgentExecutionStep"("executionId", "stepNumber");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentExecutionStep_workspace_execution_step_key" ON "AIAgentExecutionStep"("workspaceId", "executionId", "stepNumber");

-- CreateIndex
CREATE INDEX "AIAgentTool_workspaceId_category_isEnabled_idx" ON "AIAgentTool"("workspaceId", "category", "isEnabled");

-- CreateIndex
CREATE INDEX "AIAgentTool_workspaceId_name_isEnabled_idx" ON "AIAgentTool"("workspaceId", "name", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentTool_workspace_name_key" ON "AIAgentTool"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "AIAgentToolExecution_executionId_status_idx" ON "AIAgentToolExecution"("executionId", "status");

-- CreateIndex
CREATE INDEX "AIAgentToolExecution_workspaceId_executionId_idx" ON "AIAgentToolExecution"("workspaceId", "executionId");

-- CreateIndex
CREATE INDEX "AIAgentToolExecution_toolId_status_startedAt_idx" ON "AIAgentToolExecution"("toolId", "status", "startedAt");

-- CreateIndex
CREATE INDEX "AIAgentToolExecution_idempotencyKey_idx" ON "AIAgentToolExecution"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentToolExecution_execution_step_tool_key" ON "AIAgentToolExecution"("executionId", "stepId", "toolName");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentToolExecution_workspace_execution_step_tool_key" ON "AIAgentToolExecution"("workspaceId", "executionId", "stepId", "toolName");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentApproval_stepId_key" ON "AIAgentApproval"("stepId");

-- CreateIndex
CREATE INDEX "AIAgentApproval_workspaceId_status_expiresAt_idx" ON "AIAgentApproval"("workspaceId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "AIAgentApproval_executionId_status_idx" ON "AIAgentApproval"("executionId", "status");

-- CreateIndex
CREATE INDEX "AIAgentApproval_agentId_status_idx" ON "AIAgentApproval"("agentId", "status");

-- CreateIndex
CREATE INDEX "AIAgentApproval_assignedTo_idx" ON "AIAgentApproval"("assignedTo");

-- CreateIndex
CREATE INDEX "AIAgentApproval_actionPayloadHash_idx" ON "AIAgentApproval"("actionPayloadHash");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentApproval_workspaceId_id_key" ON "AIAgentApproval"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeSource_workspaceId_status_idx" ON "AIAgentKnowledgeSource"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeSource_workspaceId_type_idx" ON "AIAgentKnowledgeSource"("workspaceId", "type");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeSource_agentId_idx" ON "AIAgentKnowledgeSource"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentKnowledgeSource_workspaceId_id_key" ON "AIAgentKnowledgeSource"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeDocument_workspaceId_status_idx" ON "AIAgentKnowledgeDocument"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeDocument_sourceId_status_idx" ON "AIAgentKnowledgeDocument"("sourceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentKnowledgeDocument_workspaceId_id_key" ON "AIAgentKnowledgeDocument"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentKnowledgeDocument_source_contentHash_key" ON "AIAgentKnowledgeDocument"("sourceId", "contentHash");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeChunk_workspaceId_sourceId_idx" ON "AIAgentKnowledgeChunk"("workspaceId", "sourceId");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeChunk_sourceId_chunkIndex_idx" ON "AIAgentKnowledgeChunk"("sourceId", "chunkIndex");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeChunk_documentId_chunkIndex_idx" ON "AIAgentKnowledgeChunk"("documentId", "chunkIndex");

-- CreateIndex
CREATE INDEX "AIAgentKnowledgeChunk_embeddingId_idx" ON "AIAgentKnowledgeChunk"("embeddingId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentKnowledgeChunk_workspaceId_id_key" ON "AIAgentKnowledgeChunk"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AIAgentMemory_workspaceId_agentId_type_idx" ON "AIAgentMemory"("workspaceId", "agentId", "type");

-- CreateIndex
CREATE INDEX "AIAgentMemory_workspaceId_expiresAt_idx" ON "AIAgentMemory"("workspaceId", "expiresAt");

-- CreateIndex
CREATE INDEX "AIAgentMemory_sourceExecutionId_idx" ON "AIAgentMemory"("sourceExecutionId");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentMemory_workspaceId_id_key" ON "AIAgentMemory"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentMemory_agent_type_key_key" ON "AIAgentMemory"("workspaceId", "agentId", "type", "key");

-- CreateIndex
CREATE INDEX "AIAgentSchedule_workspaceId_agentId_isEnabled_idx" ON "AIAgentSchedule"("workspaceId", "agentId", "isEnabled");

-- CreateIndex
CREATE INDEX "AIAgentSchedule_nextRunAt_isEnabled_idx" ON "AIAgentSchedule"("nextRunAt", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentSchedule_workspaceId_id_key" ON "AIAgentSchedule"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AIAgentTrigger_workspaceId_agentId_isEnabled_idx" ON "AIAgentTrigger"("workspaceId", "agentId", "isEnabled");

-- CreateIndex
CREATE INDEX "AIAgentTrigger_type_isEnabled_idx" ON "AIAgentTrigger"("type", "isEnabled");

-- CreateIndex
CREATE INDEX "AIAgentTrigger_eventType_isEnabled_idx" ON "AIAgentTrigger"("eventType", "isEnabled");

-- CreateIndex
CREATE INDEX "AIAgentTrigger_dedupeKey_idx" ON "AIAgentTrigger"("dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentTrigger_workspaceId_id_key" ON "AIAgentTrigger"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "AIAgentUsage_workspaceId_periodStart_idx" ON "AIAgentUsage"("workspaceId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentUsage_workspace_agent_period_key" ON "AIAgentUsage"("workspaceId", "agentId", "periodStart");

-- CreateIndex
CREATE INDEX "AIAgentBudget_workspaceId_agentId_periodEnd_idx" ON "AIAgentBudget"("workspaceId", "agentId", "periodEnd");

-- CreateIndex
CREATE INDEX "AIAgentBudget_workspaceId_enforceHardLimit_periodEnd_idx" ON "AIAgentBudget"("workspaceId", "enforceHardLimit", "periodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentBudget_workspace_agent_period_type_key" ON "AIAgentBudget"("workspaceId", "agentId", "periodType", "periodStart");

-- CreateIndex
CREATE INDEX "AIAgentDelegation_workspaceId_parentExecutionId_idx" ON "AIAgentDelegation"("workspaceId", "parentExecutionId");

-- CreateIndex
CREATE INDEX "AIAgentDelegation_workspaceId_childAgentId_status_idx" ON "AIAgentDelegation"("workspaceId", "childAgentId", "status");

-- CreateIndex
CREATE INDEX "AIAgentDelegation_parentAgentId_status_idx" ON "AIAgentDelegation"("parentAgentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AIAgentDelegation_workspaceId_id_key" ON "AIAgentDelegation"("workspaceId", "id");

-- AddForeignKey
ALTER TABLE "EmailList" ADD CONSTRAINT "EmailList_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailList" ADD CONSTRAINT "EmailList_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailListMembership" ADD CONSTRAINT "EmailListMembership_listId_fkey" FOREIGN KEY ("listId") REFERENCES "EmailList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailListMembership" ADD CONSTRAINT "EmailListMembership_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailListMembership" ADD CONSTRAINT "EmailListMembership_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailSegment" ADD CONSTRAINT "EmailSegment_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailSegment" ADD CONSTRAINT "EmailSegment_listId_fkey" FOREIGN KEY ("listId") REFERENCES "EmailList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailSegment" ADD CONSTRAINT "EmailSegment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailSubscription" ADD CONSTRAINT "EmailSubscription_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailSubscription" ADD CONSTRAINT "EmailSubscription_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailSubscription" ADD CONSTRAINT "EmailSubscription_listId_fkey" FOREIGN KEY ("listId") REFERENCES "EmailList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailCampaign" ADD CONSTRAINT "EmailCampaign_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailCampaign" ADD CONSTRAINT "EmailCampaign_listId_fkey" FOREIGN KEY ("listId") REFERENCES "EmailList"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailCampaign" ADD CONSTRAINT "EmailCampaign_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmailCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "EmailSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailTemplate" ADD CONSTRAINT "EmailTemplate_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailTemplate" ADD CONSTRAINT "EmailTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAutomation" ADD CONSTRAINT "EmailAutomation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAutomation" ADD CONSTRAINT "EmailAutomation_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "EmailCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAutomation" ADD CONSTRAINT "EmailAutomation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAutomationExecution" ADD CONSTRAINT "EmailAutomationExecution_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "EmailAutomation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAutomationExecution" ADD CONSTRAINT "EmailAutomationExecution_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAutomationExecution" ADD CONSTRAINT "EmailAutomationExecution_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailWebhookEvent" ADD CONSTRAINT "EmailWebhookEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailWebhookEvent" ADD CONSTRAINT "EmailWebhookEvent_workspaceId_integrationId_fkey" FOREIGN KEY ("workspaceId", "integrationId") REFERENCES "Integration"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailUnsubscribeToken" ADD CONSTRAINT "EmailUnsubscribeToken_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailUnsubscribeToken" ADD CONSTRAINT "EmailUnsubscribeToken_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailUnsubscribeToken" ADD CONSTRAINT "EmailUnsubscribeToken_listId_fkey" FOREIGN KEY ("listId") REFERENCES "EmailList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactTag" ADD CONSTRAINT "ContactTag_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactTagAssignment" ADD CONSTRAINT "ContactTagAssignment_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactTagAssignment" ADD CONSTRAINT "ContactTagAssignment_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "ContactTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LeadSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadAssignment" ADD CONSTRAINT "LeadAssignment_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadAssignment" ADD CONSTRAINT "LeadAssignment_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadAssignment" ADD CONSTRAINT "LeadAssignment_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadAssignment" ADD CONSTRAINT "LeadAssignment_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pipeline" ADD CONSTRAINT "Pipeline_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pipeline" ADD CONSTRAINT "Pipeline_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "Pipeline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "Pipeline"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "PipelineStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealContact" ADD CONSTRAINT "DealContact_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealContact" ADD CONSTRAINT "DealContact_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealContact" ADD CONSTRAINT "DealContact_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealStageHistory" ADD CONSTRAINT "DealStageHistory_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealStageHistory" ADD CONSTRAINT "DealStageHistory_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealStageHistory" ADD CONSTRAINT "DealStageHistory_fromStageId_fkey" FOREIGN KEY ("fromStageId") REFERENCES "PipelineStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealStageHistory" ADD CONSTRAINT "DealStageHistory_toStageId_fkey" FOREIGN KEY ("toStageId") REFERENCES "PipelineStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealStageHistory" ADD CONSTRAINT "DealStageHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMNote" ADD CONSTRAINT "CRMNote_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMNote" ADD CONSTRAINT "CRMNote_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMNote" ADD CONSTRAINT "CRMNote_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMNote" ADD CONSTRAINT "CRMNote_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMNote" ADD CONSTRAINT "CRMNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMTask" ADD CONSTRAINT "CRMTask_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMTask" ADD CONSTRAINT "CRMTask_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMTask" ADD CONSTRAINT "CRMTask_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMTask" ADD CONSTRAINT "CRMTask_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMTask" ADD CONSTRAINT "CRMTask_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMTask" ADD CONSTRAINT "CRMTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMForm" ADD CONSTRAINT "CRMForm_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMForm" ADD CONSTRAINT "CRMForm_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFormField" ADD CONSTRAINT "CRMFormField_formId_fkey" FOREIGN KEY ("formId") REFERENCES "CRMForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFormSubmission" ADD CONSTRAINT "CRMFormSubmission_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFormSubmission" ADD CONSTRAINT "CRMFormSubmission_formId_fkey" FOREIGN KEY ("formId") REFERENCES "CRMForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFormSubmission" ADD CONSTRAINT "CRMFormSubmission_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFormSubmission" ADD CONSTRAINT "CRMFormSubmission_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "Brand"("workspaceId", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_workspaceId_socialAccountId_fkey" FOREIGN KEY ("workspaceId", "socialAccountId") REFERENCES "SocialAccount"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_resolvedByUserId_fkey" FOREIGN KEY ("resolvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_archivedByUserId_fkey" FOREIGN KEY ("archivedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxItem" ADD CONSTRAINT "SocialInboxItem_conversation" FOREIGN KEY ("workspaceId", "providerConversationId") REFERENCES "SocialConversation"("workspaceId", "providerConversationId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "Brand"("workspaceId", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_workspaceId_socialAccountId_fkey" FOREIGN KEY ("workspaceId", "socialAccountId") REFERENCES "SocialAccount"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialConversation" ADD CONSTRAINT "SocialConversation_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxReply" ADD CONSTRAINT "SocialInboxReply_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxReply" ADD CONSTRAINT "SocialInboxReply_inboxItemId_fkey" FOREIGN KEY ("inboxItemId") REFERENCES "SocialInboxItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxReply" ADD CONSTRAINT "SocialInboxReply_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialModerationActionLog" ADD CONSTRAINT "SocialModerationActionLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialModerationActionLog" ADD CONSTRAINT "SocialModerationActionLog_inboxItemId_fkey" FOREIGN KEY ("inboxItemId") REFERENCES "SocialInboxItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialModerationActionLog" ADD CONSTRAINT "SocialModerationActionLog_workspaceId_socialAccountId_fkey" FOREIGN KEY ("workspaceId", "socialAccountId") REFERENCES "SocialAccount"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialModerationActionLog" ADD CONSTRAINT "SocialModerationActionLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxNote" ADD CONSTRAINT "SocialInboxNote_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxNote" ADD CONSTRAINT "SocialInboxNote_inboxItemId_fkey" FOREIGN KEY ("inboxItemId") REFERENCES "SocialInboxItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxNote" ADD CONSTRAINT "SocialInboxNote_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SocialConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxNote" ADD CONSTRAINT "SocialInboxNote_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxAuditLog" ADD CONSTRAINT "SocialInboxAuditLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxAuditLog" ADD CONSTRAINT "SocialInboxAuditLog_inboxItemId_fkey" FOREIGN KEY ("inboxItemId") REFERENCES "SocialInboxItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxAuditLog" ADD CONSTRAINT "SocialInboxAuditLog_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SocialConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialInboxAuditLog" ADD CONSTRAINT "SocialInboxAuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialWebhookEvent" ADD CONSTRAINT "SocialWebhookEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialWebhookEvent" ADD CONSTRAINT "SocialWebhookEvent_workspaceId_socialAccountId_fkey" FOREIGN KEY ("workspaceId", "socialAccountId") REFERENCES "SocialAccount"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsEvent" ADD CONSTRAINT "AnalyticsEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsEvent" ADD CONSTRAINT "AnalyticsEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionTouchpoint" ADD CONSTRAINT "AttributionTouchpoint_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionTouchpoint" ADD CONSTRAINT "AttributionTouchpoint_analyticsEventId_fkey" FOREIGN KEY ("analyticsEventId") REFERENCES "AnalyticsEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionTouchpoint" ADD CONSTRAINT "AttributionTouchpoint_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionResult" ADD CONSTRAINT "AttributionResult_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionResult" ADD CONSTRAINT "AttributionResult_conversionEventId_fkey" FOREIGN KEY ("conversionEventId") REFERENCES "AnalyticsEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionResult" ADD CONSTRAINT "AttributionResult_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttributionResult" ADD CONSTRAINT "AttributionResult_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_attributionResultId_fkey" FOREIGN KEY ("attributionResultId") REFERENCES "AttributionResult"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrencyExchangeRate" ADD CONSTRAINT "CurrencyExchangeRate_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedReport" ADD CONSTRAINT "SavedReport_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedReport" ADD CONSTRAINT "SavedReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportExport" ADD CONSTRAINT "ReportExport_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportExport" ADD CONSTRAINT "ReportExport_savedReportId_fkey" FOREIGN KEY ("savedReportId") REFERENCES "SavedReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportExport" ADD CONSTRAINT "ReportExport_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AggregationJob" ADD CONSTRAINT "AggregationJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsConfiguration" ADD CONSTRAINT "AnalyticsConfiguration_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsConsentLog" ADD CONSTRAINT "AnalyticsConsentLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsConsentLog" ADD CONSTRAINT "AnalyticsConsentLog_websiteId_fkey" FOREIGN KEY ("websiteId") REFERENCES "Website"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingPlan" ADD CONSTRAINT "BillingPlan_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceSubscription" ADD CONSTRAINT "WorkspaceSubscription_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceSubscription" ADD CONSTRAINT "WorkspaceSubscription_billingPlanId_fkey" FOREIGN KEY ("billingPlanId") REFERENCES "BillingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingCustomer" ADD CONSTRAINT "BillingCustomer_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethodReference" ADD CONSTRAINT "PaymentMethodReference_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethodReference" ADD CONSTRAINT "PaymentMethodReference_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "WorkspaceSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethodReference" ADD CONSTRAINT "PaymentMethodReference_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "BillingCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "WorkspaceSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "BillingCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethodReference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "WorkspaceSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "BillingCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLineItem" ADD CONSTRAINT "InvoiceLineItem_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PaymentTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingWebhookEvent" ADD CONSTRAINT "BillingWebhookEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageRecord" ADD CONSTRAINT "UsageRecord_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageRecord" ADD CONSTRAINT "UsageRecord_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "WorkspaceSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageAggregation" ADD CONSTRAINT "UsageAggregation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageAggregation" ADD CONSTRAINT "UsageAggregation_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "WorkspaceSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "WorkspaceSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_fromPlanId_fkey" FOREIGN KEY ("fromPlanId") REFERENCES "BillingPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionChange" ADD CONSTRAINT "SubscriptionChange_toPlanId_fkey" FOREIGN KEY ("toPlanId") REFERENCES "BillingPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingConfiguration" ADD CONSTRAINT "BillingConfiguration_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOProject" ADD CONSTRAINT "SEOProject_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOProperty" ADD CONSTRAINT "SEOProperty_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOProperty" ADD CONSTRAINT "SEOProperty_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOProperty" ADD CONSTRAINT "SEOProperty_websiteId_fkey" FOREIGN KEY ("websiteId") REFERENCES "Website"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOVerification" ADD CONSTRAINT "SEOVerification_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOVerification" ADD CONSTRAINT "SEOVerification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOPage" ADD CONSTRAINT "SEOPage_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOPage" ADD CONSTRAINT "SEOPage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCrawlJob" ADD CONSTRAINT "SEOCrawlJob_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCrawlJob" ADD CONSTRAINT "SEOCrawlJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCrawlIssue" ADD CONSTRAINT "SEOCrawlIssue_crawlJobId_fkey" FOREIGN KEY ("crawlJobId") REFERENCES "SEOCrawlJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCrawlIssue" ADD CONSTRAINT "SEOCrawlIssue_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCrawlIssue" ADD CONSTRAINT "SEOCrawlIssue_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCrawlIssue" ADD CONSTRAINT "SEOCrawlIssue_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "SEOPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOAudit" ADD CONSTRAINT "SEOAudit_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOAudit" ADD CONSTRAINT "SEOAudit_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOAudit" ADD CONSTRAINT "SEOAudit_crawlJobId_fkey" FOREIGN KEY ("crawlJobId") REFERENCES "SEOCrawlJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOAudit" ADD CONSTRAINT "SEOAudit_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeyword" ADD CONSTRAINT "SEOKeyword_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeyword" ADD CONSTRAINT "SEOKeyword_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeyword" ADD CONSTRAINT "SEOKeyword_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeyword" ADD CONSTRAINT "SEOKeyword_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "SEOKeywordGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeyword" ADD CONSTRAINT "SEOKeyword_targetUrl_fkey" FOREIGN KEY ("targetUrl") REFERENCES "SEOPage"("url") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeywordGroup" ADD CONSTRAINT "SEOKeywordGroup_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeywordGroup" ADD CONSTRAINT "SEOKeywordGroup_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeywordObservation" ADD CONSTRAINT "SEOKeywordObservation_keywordId_fkey" FOREIGN KEY ("keywordId") REFERENCES "SEOKeyword"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOKeywordObservation" ADD CONSTRAINT "SEOKeywordObservation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchConsoleConnection" ADD CONSTRAINT "SearchConsoleConnection_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchConsoleConnection" ADD CONSTRAINT "SearchConsoleConnection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchPerformanceRecord" ADD CONSTRAINT "SearchPerformanceRecord_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "SearchConsoleConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchPerformanceRecord" ADD CONSTRAINT "SearchPerformanceRecord_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCompetitor" ADD CONSTRAINT "SEOCompetitor_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOCompetitor" ADD CONSTRAINT "SEOCompetitor_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacklinkRecord" ADD CONSTRAINT "BacklinkRecord_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacklinkRecord" ADD CONSTRAINT "BacklinkRecord_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOReport" ADD CONSTRAINT "SEOReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOReport" ADD CONSTRAINT "SEOReport_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOSyncJob" ADD CONSTRAINT "SEOSyncJob_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "SEOProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOSyncJob" ADD CONSTRAINT "SEOSyncJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SEOSyncJob" ADD CONSTRAINT "SEOSyncJob_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "SEOProperty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgent" ADD CONSTRAINT "AIAgent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgent" ADD CONSTRAINT "AIAgent_parentAgentId_fkey" FOREIGN KEY ("parentAgentId") REFERENCES "AIAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentVersion" ADD CONSTRAINT "AIAgentVersion_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentVersion" ADD CONSTRAINT "AIAgentVersion_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecution" ADD CONSTRAINT "AIAgentExecution_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecution" ADD CONSTRAINT "AIAgentExecution_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecution" ADD CONSTRAINT "AIAgentExecution_parentExecutionId_fkey" FOREIGN KEY ("parentExecutionId") REFERENCES "AIAgentExecution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecution" ADD CONSTRAINT "AIAgentExecution_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "AIAgentSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecutionStep" ADD CONSTRAINT "AIAgentExecutionStep_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecutionStep" ADD CONSTRAINT "AIAgentExecutionStep_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "AIAgentExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentExecutionStep" ADD CONSTRAINT "AIAgentExecutionStep_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "AIAgentApproval"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentTool" ADD CONSTRAINT "AIAgentTool_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentToolExecution" ADD CONSTRAINT "AIAgentToolExecution_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentToolExecution" ADD CONSTRAINT "AIAgentToolExecution_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "AIAgentExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentToolExecution" ADD CONSTRAINT "AIAgentToolExecution_toolId_fkey" FOREIGN KEY ("toolId") REFERENCES "AIAgentTool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentApproval" ADD CONSTRAINT "AIAgentApproval_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentApproval" ADD CONSTRAINT "AIAgentApproval_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentApproval" ADD CONSTRAINT "AIAgentApproval_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "AIAgentExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeSource" ADD CONSTRAINT "AIAgentKnowledgeSource_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeSource" ADD CONSTRAINT "AIAgentKnowledgeSource_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeDocument" ADD CONSTRAINT "AIAgentKnowledgeDocument_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeDocument" ADD CONSTRAINT "AIAgentKnowledgeDocument_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AIAgentKnowledgeSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeChunk" ADD CONSTRAINT "AIAgentKnowledgeChunk_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeChunk" ADD CONSTRAINT "AIAgentKnowledgeChunk_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "AIAgentKnowledgeDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentKnowledgeChunk" ADD CONSTRAINT "AIAgentKnowledgeChunk_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AIAgentKnowledgeSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentMemory" ADD CONSTRAINT "AIAgentMemory_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentMemory" ADD CONSTRAINT "AIAgentMemory_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentSchedule" ADD CONSTRAINT "AIAgentSchedule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentSchedule" ADD CONSTRAINT "AIAgentSchedule_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentTrigger" ADD CONSTRAINT "AIAgentTrigger_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentTrigger" ADD CONSTRAINT "AIAgentTrigger_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentUsage" ADD CONSTRAINT "AIAgentUsage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentUsage" ADD CONSTRAINT "AIAgentUsage_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentBudget" ADD CONSTRAINT "AIAgentBudget_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentBudget" ADD CONSTRAINT "AIAgentBudget_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentDelegation" ADD CONSTRAINT "AIAgentDelegation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentDelegation" ADD CONSTRAINT "AIAgentDelegation_parentExecutionId_fkey" FOREIGN KEY ("parentExecutionId") REFERENCES "AIAgentExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentDelegation" ADD CONSTRAINT "AIAgentDelegation_childAgentId_fkey" FOREIGN KEY ("childAgentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAgentDelegation" ADD CONSTRAINT "AIAgentDelegation_parentAgentId_fkey" FOREIGN KEY ("parentAgentId") REFERENCES "AIAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

