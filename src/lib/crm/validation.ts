import {z} from "zod";

export const leadSourceCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum([
    "WEBSITE_FORM", "WEBSITE_CHAT", "WEBSITE_POPUP", "LANDING_PAGE",
    "SOCIAL_MEDIA", "EMAIL_CAMPAIGN", "REFERRAL", "DIRECT",
    "ORGANIC_SEARCH", "PAID_SEARCH", "TRADE_SHOW", "WEBINAR",
    "COLD_OUTREACH", "PARTNER", "OTHER"
  ]),
  description: z.string().trim().max(2000).optional().nullable(),
  utmSource: z.string().trim().max(200).optional().nullable(),
  utmMedium: z.string().trim().max(200).optional().nullable(),
  utmCampaign: z.string().trim().max(200).optional().nullable(),
  utmTerm: z.string().trim().max(200).optional().nullable(),
  utmContent: z.string().trim().max(200).optional().nullable(),
  isActive: z.boolean().default(true),
}).strict();

export const leadSourcePatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  type: z.enum([
    "WEBSITE_FORM", "WEBSITE_CHAT", "WEBSITE_POPUP", "LANDING_PAGE",
    "SOCIAL_MEDIA", "EMAIL_CAMPAIGN", "REFERRAL", "DIRECT",
    "ORGANIC_SEARCH", "PAID_SEARCH", "TRADE_SHOW", "WEBINAR",
    "COLD_OUTREACH", "PARTNER", "OTHER"
  ]).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  utmSource: z.string().trim().max(200).nullable().optional(),
  utmMedium: z.string().trim().max(200).nullable().optional(),
  utmCampaign: z.string().trim().max(200).nullable().optional(),
  utmTerm: z.string().trim().max(200).nullable().optional(),
  utmContent: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean().optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const contactCreateSchema = z.object({
  type: z.enum(["PERSON", "COMPANY"]).default("PERSON"),
  firstName: z.string().trim().max(120).optional().nullable(),
  lastName: z.string().trim().max(120).optional().nullable(),
  companyName: z.string().trim().max(200).optional().nullable(),
  jobTitle: z.string().trim().max(120).optional().nullable(),
  email: z.string().email().max(320).optional().nullable(),
  phone: z.string().trim().max(50).optional().nullable(),
  secondaryEmail: z.string().email().max(320).optional().nullable(),
  secondaryPhone: z.string().trim().max(50).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  website: z.string().url().max(2048).optional().nullable(),
  linkedinUrl: z.string().url().max(2048).optional().nullable(),
  twitterHandle: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(10000).optional().nullable(),
  timezone: z.string().trim().max(50).optional().nullable(),
  language: z.string().trim().max(10).optional().nullable(),
}).strict();

export const contactPatchSchema = z.object({
  type: z.enum(["PERSON", "COMPANY"]).optional(),
  firstName: z.string().trim().max(120).optional().nullable(),
  lastName: z.string().trim().max(120).optional().nullable(),
  companyName: z.string().trim().max(200).optional().nullable(),
  jobTitle: z.string().trim().max(120).optional().nullable(),
  email: z.string().email().max(320).optional().nullable(),
  phone: z.string().trim().max(50).optional().nullable(),
  secondaryEmail: z.string().email().max(320).optional().nullable(),
  secondaryPhone: z.string().trim().max(50).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  website: z.string().url().max(2048).optional().nullable(),
  linkedinUrl: z.string().url().max(2048).optional().nullable(),
  twitterHandle: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(10000).optional().nullable(),
  timezone: z.string().trim().max(50).optional().nullable(),
  language: z.string().trim().max(10).optional().nullable(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const leadCreateSchema = z.object({
  sourceId: z.string().cuid().optional().nullable(),
  contactId: z.string().cuid().optional().nullable(),
  assignedToId: z.string().cuid().optional().nullable(),
  status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"]).default("NEW"),
  score: z.number().int().min(0).max(100).default(0),
  title: z.string().trim().max(200).optional().nullable(),
  description: z.string().trim().max(5000).optional().nullable(),
  value: z.number().nonnegative().max(9999999999.99).optional().nullable(),
  currency: z.string().length(3).default("USD"),
  expectedCloseAt: z.iso.datetime().optional().nullable(),
  utmSource: z.string().trim().max(200).optional().nullable(),
  utmMedium: z.string().trim().max(200).optional().nullable(),
  utmCampaign: z.string().trim().max(200).optional().nullable(),
  utmTerm: z.string().trim().max(200).optional().nullable(),
  utmContent: z.string().trim().max(200).optional().nullable(),
  referrerUrl: z.string().url().max(2048).optional().nullable(),
  landingPageUrl: z.string().url().max(2048).optional().nullable(),
  ipAddress: z.string().trim().max(45).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

export const leadPatchSchema = z.object({
  sourceId: z.string().cuid().optional().nullable(),
  contactId: z.string().cuid().optional().nullable(),
  assignedToId: z.string().cuid().optional().nullable(),
  status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"]).optional(),
  score: z.number().int().min(0).max(100).optional(),
  title: z.string().trim().max(200).optional().nullable(),
  description: z.string().trim().max(5000).optional().nullable(),
  value: z.number().nonnegative().max(9999999999.99).optional().nullable(),
  currency: z.string().length(3).optional(),
  expectedCloseAt: z.iso.datetime().optional().nullable(),
  utmSource: z.string().trim().max(200).optional().nullable(),
  utmMedium: z.string().trim().max(200).optional().nullable(),
  utmCampaign: z.string().trim().max(200).optional().nullable(),
  utmTerm: z.string().trim().max(200).optional().nullable(),
  utmContent: z.string().trim().max(200).optional().nullable(),
  referrerUrl: z.string().url().max(2048).optional().nullable(),
  landingPageUrl: z.string().url().max(2048).optional().nullable(),
  ipAddress: z.string().trim().max(45).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const pipelineCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
}).strict();

export const pipelinePatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const pipelineStageCreateSchema = z.object({
  pipelineId: z.string().cuid(),
  name: z.string().trim().min(1).max(120),
  type: z.enum(["LEAD", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "CLOSED_WON", "CLOSED_LOST"]),
  order: z.number().int().min(0),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6366f1"),
  probability: z.number().int().min(0).max(100).default(0),
  isActive: z.boolean().default(true),
}).strict();

export const pipelineStagePatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  type: z.enum(["LEAD", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "CLOSED_WON", "CLOSED_LOST"]).optional(),
  order: z.number().int().min(0).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const dealCreateSchema = z.object({
  pipelineId: z.string().cuid(),
  stageId: z.string().cuid(),
  contactId: z.string().cuid().optional().nullable(),
  companyId: z.string().cuid().optional().nullable(),
  ownerId: z.string().cuid().optional().nullable(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional().nullable(),
  value: z.number().nonnegative().max(9999999999.99).default(0),
  currency: z.string().length(3).default("USD"),
  status: z.enum(["OPEN", "WON", "LOST"]).default("OPEN"),
  probability: z.number().int().min(0).max(100).optional(),
  expectedCloseAt: z.iso.datetime().optional().nullable(),
  lostReason: z.string().trim().max(2000).optional().nullable(),
  wonReason: z.string().trim().max(2000).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

export const dealPatchSchema = z.object({
  pipelineId: z.string().cuid().optional().nullable(),
  stageId: z.string().cuid().optional().nullable(),
  contactId: z.string().cuid().optional().nullable(),
  companyId: z.string().cuid().optional().nullable(),
  ownerId: z.string().cuid().optional().nullable(),
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  value: z.number().nonnegative().max(9999999999.99).optional().nullable(),
  currency: z.string().length(3).optional(),
  status: z.enum(["OPEN", "WON", "LOST"]).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedCloseAt: z.iso.datetime().optional().nullable(),
  lostReason: z.string().trim().max(2000).optional().nullable(),
  wonReason: z.string().trim().max(2000).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const activityCreateSchema = z.object({
  dealId: z.string().cuid().optional().nullable(),
  contactId: z.string().cuid().optional().nullable(),
  leadId: z.string().cuid().optional().nullable(),
  type: z.enum(["NOTE", "TASK", "CALL", "MEETING", "EMAIL", "FOLLOW_UP", "DEMO", "PROPOSAL_SENT", "CONTRACT_SENT"]),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10000).optional().nullable(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).default("PENDING"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  dueAt: z.iso.datetime().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

export const activityPatchSchema = z.object({
  dealId: z.string().cuid().optional().nullable(),
  contactId: z.string().cuid().optional().nullable(),
  leadId: z.string().cuid().optional().nullable(),
  type: z.enum(["NOTE", "TASK", "CALL", "MEETING", "EMAIL", "FOLLOW_UP", "DEMO", "PROPOSAL_SENT", "CONTRACT_SENT"]).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(10000).optional().nullable(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  dueAt: z.iso.datetime().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const taskCreateSchema = z.object({
  contactId: z.string().cuid().optional().nullable(),
  dealId: z.string().cuid().optional().nullable(),
  leadId: z.string().cuid().optional().nullable(),
  assignedToId: z.string().cuid().optional().nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10000).optional().nullable(),
  type: z.enum(["NOTE", "TASK", "CALL", "MEETING", "EMAIL", "FOLLOW_UP", "DEMO", "PROPOSAL_SENT", "CONTRACT_SENT"]).default("TASK"),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).default("PENDING"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  dueAt: z.iso.datetime().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

export const taskPatchSchema = z.object({
  contactId: z.string().cuid().optional().nullable(),
  dealId: z.string().cuid().optional().nullable(),
  leadId: z.string().cuid().optional().nullable(),
  assignedToId: z.string().cuid().optional().nullable(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(10000).optional().nullable(),
  type: z.enum(["NOTE", "TASK", "CALL", "MEETING", "EMAIL", "FOLLOW_UP", "DEMO", "PROPOSAL_SENT", "CONTRACT_SENT"]).optional(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  dueAt: z.iso.datetime().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const noteCreateSchema = z.object({
  contactId: z.string().cuid().optional().nullable(),
  dealId: z.string().cuid().optional().nullable(),
  leadId: z.string().cuid().optional().nullable(),
  content: z.string().min(1).max(10000),
  isPrivate: z.boolean().default(false),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

export const notePatchSchema = z.object({
  content: z.string().min(1).max(10000).optional(),
  isPrivate: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const formCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  submitButtonText: z.string().trim().max(50).default("Submit"),
  successMessage: z.string().trim().max(500).default("Thank you for your submission!"),
  redirectUrl: z.string().url().max(2048).optional().nullable(),
  isActive: z.boolean().default(true),
  requireRecaptcha: z.boolean().default(false),
  recaptchaSiteKey: z.string().trim().max(200).optional().nullable(),
  recaptchaSecretKey: z.string().trim().max(200).optional().nullable(),
  notifyEmails: z.array(z.string().email()).default([]),
  webhookUrl: z.string().url().max(2048).optional().nullable(),
}).strict();

export const formPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  submitButtonText: z.string().trim().max(50).optional(),
  successMessage: z.string().trim().max(500).optional(),
  redirectUrl: z.string().url().max(2048).optional().nullable(),
  isActive: z.boolean().optional(),
  requireRecaptcha: z.boolean().optional(),
  recaptchaSiteKey: z.string().trim().max(200).optional().nullable(),
  recaptchaSecretKey: z.string().trim().max(200).optional().nullable(),
  notifyEmails: z.array(z.string().email()).optional(),
  webhookUrl: z.string().url().max(2048).optional().nullable(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const formFieldCreateSchema = z.object({
  label: z.string().trim().min(1).max(120),
  type: z.enum(["TEXT", "TEXTAREA", "EMAIL", "PHONE", "NUMBER", "SELECT", "MULTISELECT", "CHECKBOX", "RADIO", "DATE", "HIDDEN", "RECAPTCHA"]),
  name: z.string().trim().min(1).max(60).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  placeholder: z.string().trim().max(200).optional().nullable(),
  helpText: z.string().trim().max(500).optional().nullable(),
  isRequired: z.boolean().default(false),
  order: z.number().int().min(0),
  options: z.array(z.string().trim().max(200)).optional().nullable(),
  validation: z.record(z.string(), z.unknown()).optional().nullable(),
  defaultValue: z.unknown().optional().nullable(),
}).strict();

export const formFieldPatchSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  type: z.enum(["TEXT", "TEXTAREA", "EMAIL", "PHONE", "NUMBER", "SELECT", "MULTISELECT", "CHECKBOX", "RADIO", "DATE", "HIDDEN", "RECAPTCHA"]).optional(),
  name: z.string().trim().min(1).max(60).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).optional(),
  placeholder: z.string().trim().max(200).optional().nullable(),
  helpText: z.string().trim().max(500).optional().nullable(),
  isRequired: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
  options: z.array(z.string().trim().max(200)).optional().nullable(),
  validation: z.record(z.string(), z.unknown()).optional().nullable(),
  defaultValue: z.unknown().optional().nullable(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.string().optional(),
  assignedToId: z.string().cuid().optional(),
  sourceId: z.string().cuid().optional(),
  pipelineId: z.string().cuid().optional(),
  stageId: z.string().cuid().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict();
