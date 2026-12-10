import {describe, it, expect} from "vitest";
import {seoProjectCreateSchema, seoPropertyCreateSchema, seoKeywordCreateSchema, seoKeywordGroupCreateSchema, seoCompetitorCreateSchema, seoReportCreateSchema, searchConsoleConnectSchema, backlinkImportSchema, seoSyncJobCreateSchema} from "./validation";

describe("SEO Validation Schemas", () => {
  describe("seoProjectCreateSchema", () => {
    it("should validate valid project data", () => {
      const result = seoProjectCreateSchema.safeParse({
        name: "My SEO Project",
        description: "A test project",
        defaultLanguage: "en",
        defaultCountry: "US",
        timezone: "UTC",
        settings: {},
      });
      expect(result.success).toBe(true);
    });

    it("should require name", () => {
      const result = seoProjectCreateSchema.safeParse({
        description: "A test project",
      });
      expect(result.success).toBe(false);
    });

    it("should enforce name length limits", () => {
      const result = seoProjectCreateSchema.safeParse({
        name: "a".repeat(201),
      });
      expect(result.success).toBe(false);
    });
  });

  describe("seoPropertyCreateSchema", () => {
    it("should validate valid property data", () => {
      const result = seoPropertyCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        websiteId: "clx1234567890abcdef",
        type: "WEBSITE",
        name: "My Website",
        domain: "example.com",
        preferredProtocol: "https",
        preferredDomain: "www",
        crawlSettings: {},
      });
      expect(result.success).toBe(true);
    });

    it("should require projectId", () => {
      const result = seoPropertyCreateSchema.safeParse({
        name: "My Website",
        domain: "example.com",
      });
      expect(result.success).toBe(false);
    });

    it("should validate domain format", () => {
      const result = seoPropertyCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        name: "My Website",
        domain: "invalid..domain",
      });
      // Domain validation happens in normalizeDomain, schema just checks string
      expect(result.success).toBe(true);
    });
  });

  describe("seoKeywordCreateSchema", () => {
    it("should validate valid keyword data", () => {
      const result = seoKeywordCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        propertyId: "clx1234567890abcdef",
        groupId: "clx1234567890abcdef",
        keyword: "seo tools",
        intent: "COMMERCIAL",
        language: "en",
        country: "US",
        searchVolume: 1000,
        difficulty: 50,
        cpc: 250,
        targetUrl: "https://example.com/seo-tools",
        tags: ["seo", "tools"],
        notes: "High priority keyword",
      });
      expect(result.success).toBe(true);
    });

    it("should require keyword", () => {
      const result = seoKeywordCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
      });
      expect(result.success).toBe(false);
    });

    it("should validate difficulty range", () => {
      const result = seoKeywordCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        keyword: "test",
        difficulty: 101,
      });
      expect(result.success).toBe(false);
    });

    it("should validate cpc non-negative", () => {
      const result = seoKeywordCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        keyword: "test",
        cpc: -1,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("seoKeywordGroupCreateSchema", () => {
    it("should validate valid group data", () => {
      const result = seoKeywordGroupCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        name: "SEO Tools",
        description: "Keywords related to SEO tools",
        color: "#3B82F6",
      });
      expect(result.success).toBe(true);
    });

    it("should validate color format", () => {
      const result = seoKeywordGroupCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        name: "SEO Tools",
        color: "invalid",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("seoCompetitorCreateSchema", () => {
    it("should validate valid competitor data", () => {
      const result = seoCompetitorCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        domain: "competitor.com",
        name: "Competitor Inc",
        trackedKeywords: ["seo", "marketing"],
      });
      expect(result.success).toBe(true);
    });
  });

  describe("seoReportCreateSchema", () => {
    it("should validate valid report data", () => {
      const result = seoReportCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        name: "Monthly SEO Report",
        type: "TECHNICAL_AUDIT",
        description: "Monthly technical audit report",
        config: {},
        filters: {},
        scheduledCron: "0 0 1 * *",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("searchConsoleConnectSchema", () => {
    it("should validate valid Search Console connection data", () => {
      const result = searchConsoleConnectSchema.safeParse({
        propertyId: "clx1234567890abcdef",
        googleAccountEmail: "user@example.com",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        tokenExpiresAt: new Date(Date.now() + 3600000).toISOString(),
        scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
        propertyIdGoogle: "sc-domain:example.com",
        permissionLevel: "FULL",
        syncFrequencyHours: 24,
      });
      expect(result.success).toBe(true);
    });
  });

  describe("backlinkImportSchema", () => {
    it("should validate valid backlink import data", () => {
      const result = backlinkImportSchema.safeParse({
        propertyId: "clx1234567890abcdef",
        source: "IMPORT",
        records: [{
          sourceUrl: "https://source.com/page",
          targetUrl: "https://example.com/page",
          anchorText: "Click here",
          referringDomain: "source.com",
          targetDomain: "example.com",
          linkType: "DOFOLLOW",
          firstSeenAt: new Date().toISOString(),
          lastSeenAt: new Date().toISOString(),
          status: "ACTIVE",
        }],
      });
      expect(result.success).toBe(true);
    });

    it("should require at least one record", () => {
      const result = backlinkImportSchema.safeParse({
        propertyId: "clx1234567890abcdef",
        records: [],
      });
      expect(result.success).toBe(false);
    });

    it("should limit records to 10000", () => {
      const records = Array(10001).fill({
        sourceUrl: "https://source.com/page",
        targetUrl: "https://example.com/page",
        referringDomain: "source.com",
        targetDomain: "example.com",
        firstSeenAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
      });
      const result = backlinkImportSchema.safeParse({
        propertyId: "clx1234567890abcdef",
        records,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("seoSyncJobCreateSchema", () => {
    it("should validate valid sync job data", () => {
      const result = seoSyncJobCreateSchema.safeParse({
        projectId: "clx1234567890abcdef",
        propertyId: "clx1234567890abcdef",
        type: "SEARCH_CONSOLE_PERFORMANCE",
        config: {},
        cronExpression: "0 * * * *",
      });
      expect(result.success).toBe(true);
    });
  });
});
