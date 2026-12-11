import {isPrivateIp, validateUrl} from "./validation";

export interface CrawlResult {
  url: string;
  httpStatus: number;
  responseTimeMs: number;
  contentType: string;
  contentLength: number;
  html: string;
  finalUrl: string;
  redirectChain: string[];
  headers: Record<string, string>;
  error?: string;
}

export interface CrawlOptions {
  maxPages: number;
  maxDepth: number;
  respectRobotsTxt: boolean;
  crawlDelayMs: number;
  userAgent: string;
  allowSubdomains: boolean;
  allowExternalLinks: boolean;
  timeoutMs: number;
  maxResponseSize: number;
}

export const DEFAULT_CRAWL_OPTIONS: CrawlOptions = {
  maxPages: 1000,
  maxDepth: 10,
  respectRobotsTxt: true,
  crawlDelayMs: 1000,
  userAgent: "GrowthManagerBot/1.0",
  allowSubdomains: false,
  allowExternalLinks: false,
  timeoutMs: 30000,
  maxResponseSize: 10 * 1024 * 1024,
};

export class SEOCrawler {
  private options: CrawlOptions;
  private visitedUrls: Set<string> = new Set();
  private queuedUrls: Map<string, number> = new Map();
  private robotsTxtCache: Map<string, RobotsTxtRules> = new Map();
  private sitemapUrls: Set<string> = new Set();
  private baseDomain: string;
  private baseUrl: URL;
  private pagesCrawled = 0;
  private pagesFailed = 0;
  private abortController: AbortController;

  constructor(baseUrl: string, options: Partial<CrawlOptions> = {}) {
    this.options = {...DEFAULT_CRAWL_OPTIONS, ...options};
    this.baseUrl = new URL(baseUrl);
    this.baseDomain = this.baseUrl.hostname;
    this.abortController = new AbortController();
  }

  abort(): void {
    this.abortController.abort();
  }

  async crawl(startUrls: string[], sitemapUrls: string[] = []): Promise<CrawlResult[]> {
    const results: CrawlResult[] = [];

    for (const url of startUrls) {
      if (this.isValidCrawlTarget(url)) {
        this.queuedUrls.set(this.normalizeUrl(url), 0);
      }
    }

    for (const sitemapUrl of sitemapUrls) {
      if (this.isValidCrawlTarget(sitemapUrl)) {
        await this.processSitemap(sitemapUrl);
      }
    }

    for (const url of this.sitemapUrls) {
      if (this.isValidCrawlTarget(url)) {
        this.queuedUrls.set(this.normalizeUrl(url), 0);
      }
    }

    while (this.queuedUrls.size > 0 && this.pagesCrawled < this.options.maxPages) {
      if (this.abortController.signal.aborted) break;

      const [url, depth] = this.queuedUrls.entries().next().value!;
      this.queuedUrls.delete(url);

      if (this.visitedUrls.has(url) || depth > this.options.maxDepth) continue;

      if (this.options.respectRobotsTxt) {
        const allowed = await this.checkRobotsTxt(url);
        if (!allowed) continue;
      }

      const result = await this.crawlUrl(url);
      results.push(result);
      this.pagesCrawled++;

      if (result.error) {
        this.pagesFailed++;
        continue;
      }

      if (result.contentType.includes("text/html")) {
        const links = this.extractLinks(result.html, result.finalUrl);
        for (const link of links) {
          const normalized = this.normalizeUrl(link);
          if (this.isValidCrawlTarget(normalized) && !this.visitedUrls.has(normalized)) {
            const existingDepth = this.queuedUrls.get(normalized);
            if (existingDepth === undefined || existingDepth > depth + 1) {
              this.queuedUrls.set(normalized, depth + 1);
            }
          }
        }
      }

      if (this.options.crawlDelayMs > 0) {
        await this.sleep(this.options.crawlDelayMs);
      }
    }

    return results;
  }

  private async crawlUrl(url: string): Promise<CrawlResult> {
    this.visitedUrls.add(url);

    const startTime = Date.now();
    const redirectChain: string[] = [url];
    let currentUrl = url;
    let redirectCount = 0;
    const maxRedirects = 10;

    try {
      while (redirectCount < maxRedirects) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.options.timeoutMs);

        const response = await fetch(currentUrl, {
          method: "GET",
          headers: {
            "User-Agent": this.options.userAgent,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
          redirect: "manual",
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        const contentLength = parseInt(response.headers.get("content-length") || "0", 10);
        if (contentLength > this.options.maxResponseSize) {
          return this.createErrorResult(url, Date.now() - startTime, `Response too large: ${contentLength} bytes`, redirectChain);
        }

        const location = response.headers.get("location");
        if (response.status >= 300 && response.status < 400 && location) {
          try {
            const redirectUrl = new URL(location, currentUrl).toString();
            if (!this.isValidCrawlTarget(redirectUrl)) {
              return this.createErrorResult(url, Date.now() - startTime, `Redirect to disallowed target: ${redirectUrl}`, redirectChain);
            }
            redirectChain.push(redirectUrl);
            currentUrl = redirectUrl;
            redirectCount++;
            continue;
          } catch {
            return this.createErrorResult(url, Date.now() - startTime, `Invalid redirect URL: ${location}`, redirectChain);
          }
        }

        const contentType = response.headers.get("content-type") || "";
        const html = await response.text();
        
        const headers: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });

        return {
          url,
          httpStatus: response.status,
          responseTimeMs: Date.now() - startTime,
          contentType,
          contentLength: html.length,
          html,
          finalUrl: currentUrl,
          redirectChain,
          headers,
        };
      }

      return this.createErrorResult(url, Date.now() - startTime, "Too many redirects", redirectChain);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return this.createErrorResult(url, Date.now() - startTime, "Request timeout", redirectChain);
      }
      return this.createErrorResult(url, Date.now() - startTime, error instanceof Error ? error.message : "Unknown error", redirectChain);
    }
  }

  private createErrorResult(url: string, responseTimeMs: number, error: string, redirectChain: string[]): CrawlResult {
    return {
      url,
      httpStatus: 0,
      responseTimeMs,
      contentType: "",
      contentLength: 0,
      html: "",
      finalUrl: url,
      redirectChain,
      headers: {},
      error,
    };
  }

  private isValidCrawlTarget(url: string): boolean {
    if (!validateUrl(url)) return false;

    try {
      const parsed = new URL(url);
      
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return false;
      }

      if (isPrivateIp(parsed.hostname)) {
        return false;
      }

      const isBaseDomain = parsed.hostname === this.baseDomain;
      const isSubdomain = parsed.hostname.endsWith(`.${this.baseDomain}`);
      const isExternal = !isBaseDomain && !isSubdomain;

      if (isBaseDomain) return true;
      if (isSubdomain && this.options.allowSubdomains) return true;
      if (isExternal && this.options.allowExternalLinks) return true;

      return false;
    } catch {
      return false;
    }
  }

  private normalizeUrl(url: string): string {
    try {
      const parsed = new URL(url);
      parsed.hash = "";
      const params = Array.from(parsed.searchParams.entries()).sort(([a], [b]) => a.localeCompare(b));
      parsed.search = new URLSearchParams(params).toString();
      return parsed.toString();
    } catch {
      return url;
    }
  }

  private async checkRobotsTxt(url: string): Promise<boolean> {
    try {
      const parsed = new URL(url);
      const robotsKey = `${parsed.protocol}//${parsed.host}`;

      let rules = this.robotsTxtCache.get(robotsKey);
      if (!rules) {
        rules = await this.fetchRobotsTxt(robotsKey);
        this.robotsTxtCache.set(robotsKey, rules);
      }

      return rules.isAllowed(url, this.options.userAgent);
    } catch {
      return true;
    }
  }

  private async fetchRobotsTxt(origin: string): Promise<RobotsTxtRules> {
    try {
      const response = await fetch(`${origin}/robots.txt`, {
        headers: {"User-Agent": this.options.userAgent},
        signal: this.abortController.signal,
      });

      if (!response.ok) return new RobotsTxtRules([]);

      const text = await response.text();
      return new RobotsTxtRules(text.split("\n"));
    } catch {
      return new RobotsTxtRules([]);
    }
  }

  private async processSitemap(sitemapUrl: string): Promise<void> {
    try {
      const response = await fetch(sitemapUrl, {
        headers: {"User-Agent": this.options.userAgent},
        signal: this.abortController.signal,
      });

      if (!response.ok) return;

      const contentType = response.headers.get("content-type") || "";
      const text = await response.text();

      if (contentType.includes("xml") || sitemapUrl.endsWith(".xml")) {
        await this.parseSitemap(text);
      }
    } catch {
      // Ignore sitemap errors
    }
  }

  private async parseSitemap(xml: string): Promise<void> {
    const urlMatches = xml.match(/<url>[\s\S]*?<\/url>/g);
    if (!urlMatches) return;

    for (const urlBlock of urlMatches) {
      const locMatch = urlBlock.match(/<loc>([\s\S]*?)<\/loc>/);
      if (locMatch) {
        const url = locMatch[1].trim();
        if (this.isValidCrawlTarget(url)) {
          this.sitemapUrls.add(this.normalizeUrl(url));
        }
      }
    }

    const sitemapMatches = xml.match(/<sitemap>[\s\S]*?<\/sitemap>/g);
    if (sitemapMatches) {
      for (const sitemapBlock of sitemapMatches) {
        const locMatch = sitemapBlock.match(/<loc>([\s\S]*?)<\/loc>/);
        if (locMatch) {
          await this.processSitemap(locMatch[1].trim());
        }
      }
    }
  }

  private extractLinks(html: string, baseUrl: string): string[] {
    const links: string[] = [];
    const base = new URL(baseUrl);

    const anchorRegex = /<a\s+[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi;
    let match;
    while ((match = anchorRegex.exec(html)) !== null) {
      try {
        const href = match[1].trim();
        const absolute = new URL(href, base).toString();
        links.push(absolute);
      } catch {
        // Invalid URL, skip
      }
    }

    return links;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  getStats() {
    return {
      pagesCrawled: this.pagesCrawled,
      pagesFailed: this.pagesFailed,
      queuedUrls: this.queuedUrls.size,
      visitedUrls: this.visitedUrls.size,
      sitemapUrls: this.sitemapUrls.size,
    };
  }
}

class RobotsTxtRules {
  private rules: Map<string, {allow: string[]; disallow: string[]}> = new Map();
  private currentUserAgent = "*";

  constructor(lines: string[]) {
    this.parse(lines);
  }

  private parse(lines: string[]): void {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const [directive, ...valueParts] = trimmed.split(":");
      const value = valueParts.join(":").trim();

      switch (directive.toLowerCase()) {
        case "user-agent":
          this.currentUserAgent = value.toLowerCase();
          if (!this.rules.has(this.currentUserAgent)) {
            this.rules.set(this.currentUserAgent, {allow: [], disallow: []});
          }
          break;
        case "allow":
          this.rules.get(this.currentUserAgent)?.allow.push(value);
          break;
        case "disallow":
          this.rules.get(this.currentUserAgent)?.disallow.push(value);
          break;
      }
    }
  }

  isAllowed(url: string, userAgent: string): boolean {
    const parsed = new URL(url);
    const path = parsed.pathname + parsed.search;

    const specificRules = this.rules.get(userAgent.toLowerCase());
    const genericRules = this.rules.get("*");

    const rules = specificRules || genericRules;
    if (!rules) return true;

    for (const allow of rules.allow) {
      if (this.matchPath(path, allow)) return true;
    }

    for (const disallow of rules.disallow) {
      if (this.matchPath(path, disallow)) return false;
    }

    return true;
  }

  private matchPath(path: string, pattern: string): boolean {
    if (!pattern) return false;
    if (pattern === "/") return true;
    
    const regexPattern = pattern
      .replace(/\./g, "\\.")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".");
    
    return new RegExp(`^${regexPattern}`).test(path);
  }
}

export async function analyzePage(result: CrawlResult): Promise<PageAnalysis> {
  const analysis: PageAnalysis = {
    url: result.url,
    httpStatus: result.httpStatus,
    responseTimeMs: result.responseTimeMs,
    title: null,
    metaDescription: null,
    canonicalUrl: null,
    robotsDirectives: [],
    ogTitle: null,
    ogDescription: null,
    ogImage: null,
    ogType: null,
    twitterCard: null,
    twitterTitle: null,
    twitterDescription: null,
    twitterImage: null,
    structuredData: [],
    headingStructure: [],
    images: [],
    internalLinks: [],
    externalLinks: [],
    wordCount: 0,
    contentHash: "",
    redirectChain: result.redirectChain,
    issues: [],
  };

  if (result.error || !result.html) {
    analysis.issues.push({
      category: "HTTP_STATUS",
      severity: "CRITICAL",
      title: "Page fetch failed",
      description: result.error || "Unknown error",
      recommendation: "Check server configuration and page availability",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    return analysis;
  }

  if (result.httpStatus >= 400) {
    analysis.issues.push({
      category: "HTTP_STATUS",
      severity: result.httpStatus >= 500 ? "CRITICAL" : "HIGH",
      title: `HTTP ${result.httpStatus}`,
      description: `Page returned ${result.httpStatus} status code`,
      recommendation: "Check server configuration and page availability",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  }

  if (result.redirectChain.length > 1) {
    analysis.issues.push({
      category: "REDIRECT_CHAINS",
      severity: result.redirectChain.length > 5 ? "HIGH" : "MEDIUM",
      title: `Redirect chain (${result.redirectChain.length} hops)`,
      description: `URL redirects through: ${result.redirectChain.join(" -> ")}`,
      recommendation: "Reduce redirect chain length to improve crawl efficiency",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  }

  const doc = parseHTML(result.html);
  if (!doc) return analysis;

  const titleEl = doc.querySelector("title");
  analysis.title = titleEl?.textContent?.trim() || null;
  if (!analysis.title) {
    analysis.issues.push({
      category: "TITLE_TAGS",
      severity: "HIGH",
      title: "Missing title tag",
      description: "Page has no <title> element",
      recommendation: "Add a descriptive title tag (50-60 characters)",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  } else if (analysis.title.length > 60) {
    analysis.issues.push({
      category: "TITLE_TAGS",
      severity: "MEDIUM",
      title: "Title too long",
      description: `Title is ${analysis.title.length} characters (recommended: ≤60)`,
      recommendation: "Add a descriptive title tag (50-60 characters)",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  }

  const metaDesc = doc.querySelector('meta[name="description"]');
  analysis.metaDescription = metaDesc?.getAttribute("content")?.trim() || null;
  if (!analysis.metaDescription) {
    analysis.issues.push({
      category: "META_DESCRIPTIONS",
      severity: "MEDIUM",
      title: "Missing meta description",
      description: "Page has no meta description",
      recommendation: "Add a compelling meta description (150-160 characters)",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  } else if (analysis.metaDescription.length > 160) {
    analysis.issues.push({
      category: "META_DESCRIPTIONS",
      severity: "LOW",
      title: "Meta description too long",
      description: `Meta description is ${analysis.metaDescription.length} characters (recommended: ≤160)`,
      recommendation: "Add a compelling meta description (150-160 characters)",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  }

  const canonical = doc.querySelector('link[rel="canonical"]');
  analysis.canonicalUrl = canonical?.getAttribute("href")?.trim() || null;
  if (analysis.canonicalUrl) {
    try {
      const finalUrlObj = new URL(result.finalUrl);
      const canonicalUrl = new URL(analysis.canonicalUrl, finalUrlObj).toString();
      if (canonicalUrl !== result.finalUrl) {
        analysis.issues.push({
      category: "CANONICAL_URLS",
      severity: "MEDIUM",
      title: "Canonical URL differs from page URL",
      description: `Canonical points to: ${canonicalUrl}`,
      recommendation: "Ensure canonical URL matches the page URL",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
      }
    } catch {
      analysis.issues.push({
      category: "CANONICAL_URLS",
      severity: "HIGH",
      title: "Invalid canonical URL",
      description: `Cannot parse canonical: ${analysis.canonicalUrl}`,
      recommendation: "Ensure canonical URL matches the page URL",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
  }

  const robotsMeta = doc.querySelector('meta[name="robots"]');
  if (robotsMeta) {
    const content = robotsMeta.getAttribute("content")?.toLowerCase() || "";
    analysis.robotsDirectives = content.split(",").map((s) => s.trim());
    if (content.includes("noindex")) {
      analysis.issues.push({
      category: "INDEXABILITY",
      severity: "HIGH",
      title: "Page marked noindex",
      description: "Robots meta tag contains noindex directive",
      recommendation: "Remove noindex directive if page should be indexed",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
    if (content.includes("nofollow")) {
      analysis.issues.push({
      category: "ROBOTS_DIRECTIVES",
      severity: "INFO",
      title: "Page marked nofollow",
      description: "Robots meta tag contains nofollow directive",
      recommendation: "Review robots meta directives",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
  }

  analysis.ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || null;
  analysis.ogDescription = doc.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() || null;
  analysis.ogImage = doc.querySelector('meta[property="og:image"]')?.getAttribute("content")?.trim() || null;
  analysis.ogType = doc.querySelector('meta[property="og:type"]')?.getAttribute("content")?.trim() || null;

  analysis.twitterCard = doc.querySelector('meta[name="twitter:card"]')?.getAttribute("content")?.trim() || null;
  analysis.twitterTitle = doc.querySelector('meta[name="twitter:title"]')?.getAttribute("content")?.trim() || null;
  analysis.twitterDescription = doc.querySelector('meta[name="twitter:description"]')?.getAttribute("content")?.trim() || null;
  analysis.twitterImage = doc.querySelector('meta[name="twitter:image"]')?.getAttribute("content")?.trim() || null;

  const jsonLdScripts = doc.querySelectorAll('script[type="application/ld+json"]');
  for (const script of jsonLdScripts) {
    try {
      const data = JSON.parse(script.textContent || "{}");
      analysis.structuredData.push(data);
    } catch {
      analysis.issues.push({
      category: "STRUCTURED_DATA",
      severity: "MEDIUM",
      title: "Invalid JSON-LD",
      description: "Failed to parse structured data script",
      recommendation: "Add valid JSON-LD structured data",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
  }

  if (analysis.structuredData.length === 0) {
    analysis.issues.push({
      category: "STRUCTURED_DATA",
      severity: "INFO",
      title: "No structured data found",
      description: "Page has no JSON-LD structured data",
      recommendation: "Add valid JSON-LD structured data",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  }

  const headings = doc.querySelectorAll("h1, h2, h3, h4, h5, h6");
  let lastLevel = 0;
  for (const heading of headings) {
    const level = parseInt(heading.tagName[1], 10);
    const text = heading.textContent?.trim() || "";
    analysis.headingStructure.push({level, text});
    
    if (level === 1 && analysis.headingStructure.filter((h) => h.level === 1).length > 1) {
      analysis.issues.push({
      category: "HEADING_HIERARCHY",
      severity: "MEDIUM",
      title: "Multiple H1 tags",
      description: "Page has more than one H1 heading",
      recommendation: "Fix heading structure to follow proper hierarchy",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
    
    if (level > lastLevel + 1) {
      analysis.issues.push({
      category: "HEADING_HIERARCHY",
      severity: "LOW",
      title: "Heading level skipped",
      description: `Jump from H${lastLevel} to H${level}`,
      recommendation: "Fix heading structure to follow proper hierarchy",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
    lastLevel = level;
  }

  if (!analysis.headingStructure.some((h) => h.level === 1)) {
    analysis.issues.push({
      category: "HEADING_HIERARCHY",
      severity: "HIGH",
      title: "Missing H1 tag",
      description: "Page has no H1 heading",
      recommendation: "Fix heading structure to follow proper hierarchy",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
  }

  const images = doc.querySelectorAll("img");
  for (const img of images) {
    const src = img.getAttribute("src") || "";
    const alt = img.getAttribute("alt") || "";
    analysis.images.push({src, alt});
    if (!alt) {
      analysis.issues.push({
      category: "MISSING_ALT_TEXT",
      severity: "MEDIUM",
      title: "Missing alt text",
      description: `Image missing alt attribute: ${src}`,
      recommendation: "Add descriptive alt text to all images",
      affectedUrls: [analysis.url],
      evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
    });
    }
  }

  const links = doc.querySelectorAll("a[href]");
  for (const link of links) {
    const href = link.getAttribute("href") || "";
    try {
      const absolute = new URL(href, result.finalUrl).toString();
      const linkUrl = new URL(absolute);
      const finalUrlObj = new URL(result.finalUrl);
      if (linkUrl.hostname === finalUrlObj.hostname) {
        analysis.internalLinks.push(absolute);
      } else {
        analysis.externalLinks.push(absolute);
      }
    } catch {}
  }

  const bodyText = doc.body?.textContent || "";
  analysis.wordCount = bodyText.trim().split(/\s+/).filter(Boolean).length;
  const content = bodyText.trim().toLowerCase().replace(/\s+/g, " ");
  analysis.contentHash = await hashContent(content);

  return analysis;
}

function parseHTML(html: string): Document | null {
  try {
    const parser = new DOMParser();
    return parser.parseFromString(html, "text/html");
  } catch {
    return null;
  }
}

async function hashContent(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface PageAnalysis {
  redirectChain: string[];
  url: string;
  httpStatus: number;
  responseTimeMs: number;
  title: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  robotsDirectives: string[];
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  ogType: string | null;
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
  structuredData: unknown[];
  headingStructure: {level: number; text: string}[];
  images: {src: string; alt: string}[];
  internalLinks: string[];
  externalLinks: string[];
  wordCount: number;
  contentHash: string;
  issues: {
    category: string;
    severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
    title: string;
    description: string;
    recommendation?: string;
    affectedUrls: string[];
    evidence?: Record<string, unknown>;
  }[];
}
