import { z } from "zod";
import { jsonObjectSchema, jsonArraySchema, jsonValueSchema, type JsonObject, type JsonArray } from "@/lib/ai-agents/validation";

export const seoProjectCreateSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  defaultLanguage: z.string().min(2).max(5).default("en"),
  defaultCountry: z.string().min(2).max(2).default("US"),
  timezone: z.string().default("UTC"),
  settings: jsonObjectSchema.optional(),
});

export const seoProjectUpdateSchema = seoProjectCreateSchema.partial();

export const seoPropertyCreateSchema = z.object({
  projectId: z.string().cuid(),
  websiteId: z.string().cuid().optional(),
  type: z.enum(["WEBSITE", "ANDROID_APP", "IOS_APP"]).default("WEBSITE"),
  name: z.string().min(1).max(200),
  domain: z.string().min(1).max(253),
  preferredProtocol: z.enum(["http", "https"]).default("https"),
  preferredDomain: z.enum(["www", "non-www"]).optional(),
  subdomain: z.string().max(63).optional(),
  pathPrefix: z.string().max(2000).optional(),
  crawlSettings: jsonObjectSchema.optional(),
});

export const seoPropertyUpdateSchema = seoPropertyCreateSchema.partial().omit({ projectId: true });

export const seoVerificationCreateSchema = z.object({
  propertyId: z.string().cuid(),
  method: z.enum(["DNS_TXT", "DNS_CNAME", "HTML_FILE", "HTML_TAG", "GOOGLE_ANALYTICS", "GOOGLE_TAG_MANAGER", "SEARCH_CONSOLE"]),
  token: z.string().min(1).max(500),
  dnsRecordName: z.string().max(253).optional(),
  dnsRecordType: z.enum(["TXT", "CNAME"]).optional(),
  htmlFilePath: z.string().max(500).optional(),
  htmlTagContent: z.string().max(500).optional(),
  expiresAt: z.string().datetime().optional(),
});

export const seoCrawlJobCreateSchema = z.object({
  propertyId: z.string().cuid(),
  trigger: z.enum(["MANUAL", "SCHEDULED", "API"]).default("MANUAL"),
  sitemapUrls: z.array(z.string().url()).max(50).default([]),
  startUrls: z.array(z.string().url()).max(50).default([]),
  maxPages: z.number().int().min(1).max(100000).default(1000),
  maxDepth: z.number().int().min(1).max(50).default(10),
  respectRobotsTxt: z.boolean().default(true),
  crawlDelayMs: z.number().int().min(100).max(60000).default(1000),
  userAgent: z.string().max(200).default("GrowthManagerBot/1.0"),
  allowSubdomains: z.boolean().default(false),
  allowExternalLinks: z.boolean().default(false),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export const seoKeywordCreateSchema = z.object({
  projectId: z.string().cuid(),
  propertyId: z.string().cuid().optional(),
  groupId: z.string().cuid().optional(),
  keyword: z.string().min(1).max(500),
  intent: z.enum(["INFORMATIONAL", "NAVIGATIONAL", "TRANSACTIONAL", "COMMERCIAL", "LOCAL"]).optional(),
  language: z.string().min(2).max(5).default("en"),
  country: z.string().min(2).max(2).default("US"),
  searchVolume: z.number().int().min(0).optional(),
  difficulty: z.number().int().min(0).max(100).optional(),
  cpc: z.number().int().min(0).optional(),
  targetUrl: z.string().url().max(2048).optional(),
  tags: z.array(z.string().max(50)).max(20).default([]),
  notes: z.string().max(2000).optional(),
  isTracked: z.boolean().default(true),
});

export const seoKeywordUpdateSchema = seoKeywordCreateSchema.partial().omit({ projectId: true });

export const seoKeywordGroupCreateSchema = z.object({
  projectId: z.string().cuid(),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

export const seoKeywordGroupUpdateSchema = seoKeywordGroupCreateSchema.partial().omit({ projectId: true });

export const seoCompetitorCreateSchema = z.object({
  projectId: z.string().cuid(),
  domain: z.string().min(1).max(253),
  name: z.string().max(200).optional(),
  trackedKeywords: z.array(z.string().max(500)).max(100).default([]),
});

export const seoCompetitorUpdateSchema = seoCompetitorCreateSchema.partial().omit({ projectId: true });

export const seoReportCreateSchema = z.object({
  projectId: z.string().cuid(),
  name: z.string().min(1).max(200),
  type: z.enum(["TECHNICAL_AUDIT", "KEYWORD_RANKINGS", "SEARCH_PERFORMANCE", "BACKLINK_PROFILE", "COMPETITOR_ANALYSIS", "ON_PAGE_SEO", "CUSTOM"]),
  description: z.string().max(2000).optional(),
  config: jsonObjectSchema.default({}),
  filters: jsonObjectSchema.default({}),
  scheduledCron: z.string().max(100).optional(),
});

export const seoReportUpdateSchema = seoReportCreateSchema.partial().omit({ projectId: true });

export const searchConsoleConnectSchema = z.object({
  propertyId: z.string().cuid(),
  googleAccountEmail: z.string().email(),
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  tokenExpiresAt: z.string().datetime(),
  scopes: z.array(z.string()).default([]),
  propertyIdGoogle: z.string().min(1),
  permissionLevel: z.enum(["OWNER", "FULL", "RESTRICTED"]).default("RESTRICTED"),
  syncFrequencyHours: z.number().int().min(1).max(168).default(24),
});

export const backlinkImportSchema = z.object({
  propertyId: z.string().cuid(),
  source: z.enum(["IMPORT", "AHREFS", "SEMRUSH", "MOZ", "MAJESTIC", "MANUAL"]).default("IMPORT"),
  records: z.array(z.object({
    sourceUrl: z.string().url().max(2048),
    targetUrl: z.string().url().max(2048),
    anchorText: z.string().max(2000).optional(),
    referringDomain: z.string().min(1).max(253),
    targetDomain: z.string().min(1).max(253),
    linkType: z.enum(["DOFOLLOW", "NOFOLLOW", "UGC", "SPONSORED"]).optional(),
    firstSeenAt: z.string().datetime(),
    lastSeenAt: z.string().datetime(),
    lostAt: z.string().datetime().optional(),
    status: z.enum(["ACTIVE", "LOST", "REDIRECTED", "BROKEN"]).default("ACTIVE"),
    domainAuthority: z.number().int().min(0).max(100).optional(),
    pageAuthority: z.number().int().min(0).max(100).optional(),
    spamScore: z.number().int().min(0).max(100).optional(),
    metadata: jsonObjectSchema.optional(),
  })).min(1).max(10000),
});

export const seoSyncJobCreateSchema = z.object({
  projectId: z.string().cuid(),
  propertyId: z.string().cuid().optional(),
  type: z.enum(["SEARCH_CONSOLE_PERFORMANCE", "SEARCH_CONSOLE_SITEMAPS", "SEARCH_CONSOLE_COVERAGE", "BING_WEBMASTER_PERFORMANCE", "BACKLINK_IMPORT", "KEYWORD_OBSERVATIONS", "COMPETITOR_ANALYSIS", "SCHEDULED_AUDIT"]),
  config: jsonObjectSchema.default({}),
  cronExpression: z.string().max(100).optional(),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export function normalizeDomain(domain: string): string {
  return domain.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
}

export function normalizeKeyword(keyword: string): string {
  return keyword.toLowerCase().trim();
}

export function validateUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isPrivateIp(hostname: string): boolean {
  try {
    const url = new URL(`http://${hostname}`);
    const host = url.hostname;
    
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      return true;
    }
    
    const ipv4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (ipv4) {
      const [, a, b, c, d] = ipv4.map(Number);
      // 10.0.0.0/8
      if (a === 10) return true;
      // 172.16.0.0/12
      if (a === 172 && b >= 16 && b <= 31) return true;
      // 192.168.0.0/16
      if (a === 192 && b === 168) return true;
      // 169.254.0.0/16 (link-local)
      if (a === 169 && b === 254) return true;
      // 127.0.0.0/8 (loopback)
      if (a === 127) return true;
      // 0.0.0.0/8
      if (a === 0) return true;
      // 224.0.0.0/4 (multicast)
      if (a >= 224 && a <= 239) return true;
      // 240.0.0.0/4 (reserved)
      if (a >= 240) return true;
    }
    
    return false;
  } catch {
    return true; // If we can't parse, treat as private/unsafe
  }
}

export type SEOProjectCreateInput = z.infer<typeof seoProjectCreateSchema>;
export type SEOProjectUpdateInput = z.infer<typeof seoProjectUpdateSchema>;
export type SEOPropertyCreateInput = z.infer<typeof seoPropertyCreateSchema>;
export type SEOPropertyUpdateInput = z.infer<typeof seoPropertyUpdateSchema>;
export type SEOVerificationCreateInput = z.infer<typeof seoVerificationCreateSchema>;
export type SEOCrawlJobCreateInput = z.infer<typeof seoCrawlJobCreateSchema>;
export type SEOKeywordCreateInput = z.infer<typeof seoKeywordCreateSchema>;
export type SEOKeywordUpdateInput = z.infer<typeof seoKeywordUpdateSchema>;
export type SEOKeywordGroupCreateInput = z.infer<typeof seoKeywordGroupCreateSchema>;
export type SEOKeywordGroupUpdateInput = z.infer<typeof seoKeywordGroupUpdateSchema>;
export type SEOCompetitorCreateInput = z.infer<typeof seoCompetitorCreateSchema>;
export type SEOCompetitorUpdateInput = z.infer<typeof seoCompetitorUpdateSchema>;
export type SEOReportCreateInput = z.infer<typeof seoReportCreateSchema>;
export type SEOReportUpdateInput = z.infer<typeof seoReportUpdateSchema>;
export type SearchConsoleConnectInput = z.infer<typeof searchConsoleConnectSchema>;
export type BacklinkImportInput = z.infer<typeof backlinkImportSchema>;
export type SEOSyncJobCreateInput = z.infer<typeof seoSyncJobCreateSchema>;
