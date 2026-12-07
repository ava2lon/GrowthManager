import {z} from "zod";

export const n8nConnectionCreateSchema = z.object({
  baseUrl: z.string().trim().min(1).max(2048),
  apiKey: z.string().trim().min(16).max(512),
}).strict();

export const n8nConnectionPatchSchema = z.object({
  baseUrl: z.string().trim().min(1).max(2048).optional(),
  apiKey: z.string().trim().min(16).max(512).optional(),
}).strict().refine((x) => Object.keys(x).length > 0, {message: "At least one field must be provided"});

export const n8nWorkflowSyncSchema = z.object({
  integrationId: z.string().cuid(),
}).strict();

export const n8nWorkflowActivateSchema = z.object({
  active: z.boolean(),
}).strict();

export const n8nExecutionRetrySchema = z.object({}).strict();

export const n8nSettingsSchema = z.object({
  syncEnabled: z.boolean().optional(),
  syncIntervalMinutes: z.number().int().min(5).max(10080).optional(),
  retentionDays: z.number().int().min(1).max(365).optional(),
}).strict();

export const n8nQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.string().optional(),
  active: z.coerce.boolean().optional(),
  integrationId: z.string().cuid().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict();

export const n8nExecutionQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
  workflowId: z.string().optional(),
  integrationId: z.string().cuid().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
}).strict();
