import {describe, it, expect} from "vitest";
import {normalizeDomain, normalizeKeyword, validateUrl, isPrivateIp} from "./validation";
import {SEOCrawler} from "./crawler";

describe("SEO Validation", () => {
  describe("normalizeDomain", () => {
    it("should normalize domain with protocol", () => {
      expect(normalizeDomain("https://example.com")).toBe("example.com");
      expect(normalizeDomain("http://example.com")).toBe("example.com");
    });

    it("should normalize domain with www", () => {
      expect(normalizeDomain("www.example.com")).toBe("example.com");
      expect(normalizeDomain("https://www.example.com")).toBe("example.com");
    });

    it("should normalize domain with trailing slash (root only)", () => {
      expect(normalizeDomain("example.com/")).toBe("example.com");
      // Path is preserved, only trailing slash removed
      expect(normalizeDomain("https://example.com/path/")).toBe("example.com/path");
    });

    it("should handle subdomains", () => {
      expect(normalizeDomain("blog.example.com")).toBe("blog.example.com");
      expect(normalizeDomain("https://sub.domain.example.com")).toBe("sub.domain.example.com");
    });
  });

  describe("normalizeKeyword", () => {
    it("should lowercase and trim", () => {
      expect(normalizeKeyword("  SEO Tools  ")).toBe("seo tools");
      expect(normalizeKeyword("KEYWORD RESEARCH")).toBe("keyword research");
    });
  });

  describe("validateUrl", () => {
    it("should validate HTTP/HTTPS URLs", () => {
      expect(validateUrl("https://example.com")).toBe(true);
      expect(validateUrl("http://example.com")).toBe(true);
      expect(validateUrl("https://example.com/path")).toBe(true);
    });

    it("should reject invalid protocols", () => {
      expect(validateUrl("ftp://example.com")).toBe(false);
      expect(validateUrl("javascript:alert(1)")).toBe(false);
      expect(validateUrl("data:text/html,<script>")).toBe(false);
    });

    it("should reject malformed URLs", () => {
      expect(validateUrl("not a url")).toBe(false);
      expect(validateUrl("")).toBe(false);
    });
  });

  describe("isPrivateIp", () => {
    it("should detect localhost", () => {
      expect(isPrivateIp("localhost")).toBe(true);
      expect(isPrivateIp("127.0.0.1")).toBe(true);
      expect(isPrivateIp("::1")).toBe(true);
    });

    it("should detect private IPv4 ranges", () => {
      expect(isPrivateIp("10.0.0.1")).toBe(true);
      expect(isPrivateIp("10.255.255.255")).toBe(true);
      expect(isPrivateIp("172.16.0.1")).toBe(true);
      expect(isPrivateIp("172.31.255.255")).toBe(true);
      expect(isPrivateIp("192.168.0.1")).toBe(true);
      expect(isPrivateIp("192.168.255.255")).toBe(true);
    });

    it("should detect link-local and reserved", () => {
      expect(isPrivateIp("169.254.0.1")).toBe(true);
      expect(isPrivateIp("0.0.0.1")).toBe(true);
      expect(isPrivateIp("224.0.0.1")).toBe(true);
      expect(isPrivateIp("240.0.0.1")).toBe(true);
    });

    it("should allow public IPs", () => {
      expect(isPrivateIp("8.8.8.8")).toBe(false);
      expect(isPrivateIp("1.1.1.1")).toBe(false);
      expect(isPrivateIp("example.com")).toBe(false);
    });
  });
});

describe("SEOCrawler", () => {
  it("should normalize URLs correctly", () => {
    const crawler = new SEOCrawler("https://example.com");
    
    // Test URL normalization - access private method via bracket notation
    expect((crawler as unknown as {normalizeUrl(url: string): string}).normalizeUrl("https://example.com/path?b=2&a=1#fragment")).toBe("https://example.com/path?a=1&b=2");
    expect((crawler as unknown as {normalizeUrl(url: string): string}).normalizeUrl("https://example.com/")).toBe("https://example.com/");
  });

  it("should validate crawl targets - default (no subdomains)", () => {
    const crawler = new SEOCrawler("https://example.com");
    
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://example.com/page")).toBe(true);
    // Subdomain should NOT be allowed by default
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://sub.example.com/page")).toBe(false);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://other.com/page")).toBe(false);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("http://localhost/page")).toBe(false);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("ftp://example.com/page")).toBe(false);
  });

  it("should allow subdomains when configured", () => {
    const crawler = new SEOCrawler("https://example.com", {allowSubdomains: true});
    
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://example.com/page")).toBe(true);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://sub.example.com/page")).toBe(true);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://other.com/page")).toBe(false);
  });

  it("should allow external links when configured", () => {
    const crawler = new SEOCrawler("https://example.com", {allowExternalLinks: true});
    
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://other.com/page")).toBe(true);
  });

  it("should allow external links with subdomains when both configured", () => {
    const crawler = new SEOCrawler("https://example.com", {allowSubdomains: true, allowExternalLinks: true});
    
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://example.com/page")).toBe(true);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://sub.example.com/page")).toBe(true);
    expect((crawler as unknown as {isValidCrawlTarget(url: string): boolean}).isValidCrawlTarget("https://other.com/page")).toBe(true);
  });
});
