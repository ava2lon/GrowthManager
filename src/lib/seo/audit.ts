import { Prisma } from "@prisma/client";
import {db} from "@/lib/db";
import {SEOCrawler, analyzePage, CrawlOptions} from "./crawler";
import type { PageAnalysis as CrawlerPageAnalysis } from "./crawler";
import {SEOCrawlIssueCategory, SEOCrawlIssueSeverity} from "@prisma/client";

export interface AuditConfig {
  checkHttpStatus: boolean;
  checkBrokenLinks: boolean;
  checkTitleTags: boolean;
  checkMetaDescriptions: boolean;
  checkCanonicalUrls: boolean;
  checkRobotsDirectives: boolean;
  checkSitemap: boolean;
  checkRobotsTxt: boolean;
  checkRedirectChains: boolean;
  checkRedirectLoops: boolean;
  checkDuplicateContent: boolean;
  checkMissingAltText: boolean;
  checkHeadingHierarchy: boolean;
  checkStructuredData: boolean;
  checkMobileUsability: boolean;
  checkCoreWebVitals: boolean;
  checkIndexability: boolean;
  checkCrawlBudget: boolean;
}

export const DEFAULT_AUDIT_CONFIG: AuditConfig = {
  checkHttpStatus: true,
  checkBrokenLinks: true,
  checkTitleTags: true,
  checkMetaDescriptions: true,
  checkCanonicalUrls: true,
  checkRobotsDirectives: true,
  checkSitemap: true,
  checkRobotsTxt: true,
  checkRedirectChains: true,
  checkRedirectLoops: true,
  checkDuplicateContent: true,
  checkMissingAltText: true,
  checkHeadingHierarchy: true,
  checkStructuredData: true,
  checkMobileUsability: true,
  checkCoreWebVitals: false, // Requires external API
  checkIndexability: true,
  checkCrawlBudget: true,
};

type PageAnalysis = CrawlerPageAnalysis;

export interface AuditResult {
  overallScore: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  infoCount: number;
  pagesAnalyzed: number;
  issues: AuditIssue[];
  pageAnalyses: PageAnalysis[];
}

export interface AuditIssue {
  category: SEOCrawlIssueCategory;
  severity: SEOCrawlIssueSeverity;
  title: string;
  description: string;
  recommendation?: string;
  affectedUrls: string[];
  evidence?: Record<string, unknown>;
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
  issues: AuditIssue[];
}

export class SEOAuditEngine {
  private propertyId: string;
  private workspaceId: string;
  private crawlJobId: string;
  private config: AuditConfig;
  private crawler: SEOCrawler;
  private contentHashes: Map<string, string[]> = new Map();

  constructor(
    propertyId: string,
    workspaceId: string,
    crawlJobId: string,
    baseUrl: string,
    crawlOptions: Partial<CrawlOptions>,
    auditConfig: Partial<AuditConfig> = {}
  ) {
    this.propertyId = propertyId;
    this.workspaceId = workspaceId;
    this.crawlJobId = crawlJobId;
    this.config = {...DEFAULT_AUDIT_CONFIG, ...auditConfig};
    this.crawler = new SEOCrawler(baseUrl, crawlOptions);
  }

  async run(sitemapUrls: string[], startUrls: string[]): Promise<AuditResult> {
    // Crawl the site
    const crawlResults = await this.crawler.crawl(startUrls, sitemapUrls);

    // Analyze each page
    const pageAnalyses: PageAnalysis[] = [];
    const allIssues: AuditIssue[] = [];

    for (const result of crawlResults) {
      const analysis = await analyzePage(result);
      pageAnalyses.push(analysis);

      // Convert page issues to audit issues
      for (const issue of analysis.issues) {
        allIssues.push({
          category: issue.category as SEOCrawlIssueCategory,
          severity: issue.severity as SEOCrawlIssueSeverity,
          title: issue.title,
          description: issue.description,
          affectedUrls: [analysis.url],
          evidence: {httpStatus: analysis.httpStatus, responseTimeMs: analysis.responseTimeMs},
        });
      }

      // Track content hashes for duplicate detection
      if (analysis.contentHash) {
        const existing = this.contentHashes.get(analysis.contentHash) || [];
        existing.push(analysis.url);
        this.contentHashes.set(analysis.contentHash, existing);
      }
    }

    // Post-crawl analysis
    if (this.config.checkDuplicateContent) {
      this.detectDuplicateContent(pageAnalyses, allIssues);
    }

    if (this.config.checkBrokenLinks) {
      this.detectBrokenLinks(pageAnalyses, allIssues);
    }

    if (this.config.checkRedirectLoops) {
      this.detectRedirectLoops(pageAnalyses, allIssues);
    }

    // Calculate scores
    const severityCounts = this.countSeverities(allIssues);
    const overallScore = this.calculateOverallScore(severityCounts, pageAnalyses.length);

    return {
      overallScore,
      criticalCount: severityCounts.CRITICAL,
      highCount: severityCounts.HIGH,
      mediumCount: severityCounts.MEDIUM,
      lowCount: severityCounts.LOW,
      infoCount: severityCounts.INFO,
      pagesAnalyzed: pageAnalyses.length,
      issues: allIssues,
      pageAnalyses,
    };
  }

  private detectDuplicateContent(pageAnalyses: PageAnalysis[], allIssues: AuditIssue[]): void {
    for (const [hash, urls] of this.contentHashes.entries()) {
      if (urls.length > 1) {
        allIssues.push({
          category: "DUPLICATE_CONTENT",
          severity: "HIGH",
          title: `Duplicate content detected (${urls.length} pages)`,
          description: `The following pages have identical or near-identical content: ${urls.join(", ")}`,
          recommendation: "Consolidate content, use canonical tags, or differentiate pages",
          affectedUrls: urls,
          evidence: {contentHash: hash, pageCount: urls.length},
        });
      }
    }

    // Check for duplicate titles
    const titleMap: Map<string, string[]> = new Map();
    for (const page of pageAnalyses) {
      if (page.title) {
        const existing = titleMap.get(page.title) || [];
        existing.push(page.url);
        titleMap.set(page.title, existing);
      }
    }

    for (const [title, urls] of titleMap.entries()) {
      if (urls.length > 1) {
        allIssues.push({
          category: "TITLE_TAGS",
          severity: "MEDIUM",
          title: `Duplicate title tag: "${title}"`,
          description: `${urls.length} pages share the same title`,
          recommendation: "Create unique, descriptive titles for each page",
          affectedUrls: urls,
        });
      }
    }

    // Check for duplicate meta descriptions
    const descMap: Map<string, string[]> = new Map();
    for (const page of pageAnalyses) {
      if (page.metaDescription) {
        const existing = descMap.get(page.metaDescription) || [];
        existing.push(page.url);
        descMap.set(page.metaDescription, existing);
      }
    }

    for (const [desc, urls] of descMap.entries()) {
      if (urls.length > 1) {
        allIssues.push({
          category: "META_DESCRIPTIONS",
          severity: "LOW",
          title: `Duplicate meta description`,
          description: `${urls.length} pages share the same meta description`,
          recommendation: "Create unique meta descriptions for each page",
          affectedUrls: urls,
        });
      }
    }
  }

  private detectBrokenLinks(pageAnalyses: PageAnalysis[], allIssues: AuditIssue[]): void {
    const allInternalLinks = new Set<string>();
    const allExternalLinks = new Set<string>();

    for (const page of pageAnalyses) {
      for (const link of page.internalLinks) {
        allInternalLinks.add(link);
      }
      for (const link of page.externalLinks) {
        allExternalLinks.add(link);
      }
    }

    // Check internal links that return 404
    const crawledUrls = new Set(pageAnalyses.map((p) => p.url));
    
    for (const link of allInternalLinks) {
      if (!crawledUrls.has(link)) {
        // This is a simplified check - in reality you'd verify each link
        const linkedPage = pageAnalyses.find((p) => p.url === link);
        if (linkedPage && linkedPage.httpStatus === 404) {
          allIssues.push({
            category: "BROKEN_LINKS",
            severity: "HIGH",
            title: "Broken internal link",
            description: `Internal link returns 404: ${link}`,
            recommendation: "Fix or remove the broken link",
            affectedUrls: [link],
          });
        }
      }
    }
  }

  private detectRedirectLoops(pageAnalyses: PageAnalysis[], allIssues: AuditIssue[]): void {
    for (const page of pageAnalyses) {
      if (page.redirectChain.length > 1) {
        const uniqueUrls = new Set(page.redirectChain);
        if (uniqueUrls.size < page.redirectChain.length) {
          allIssues.push({
            category: "REDIRECT_LOOPS",
            severity: "CRITICAL",
            title: "Redirect loop detected",
            description: `Redirect chain contains a loop: ${page.redirectChain.join(" -> ")}`,
            recommendation: "Fix the redirect configuration to remove the loop",
            affectedUrls: [page.url],
            evidence: {redirectChain: page.redirectChain},
          });
        }
      }
    }
  }

  private countSeverities(issues: AuditIssue[]): Record<string, number> {
    const counts: Record<string, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };

    for (const issue of issues) {
      counts[issue.severity]++;
    }

    return counts;
  }

  private calculateOverallScore(
    severityCounts: Record<string, number>,
    pagesAnalyzed: number
  ): number {
    if (pagesAnalyzed === 0) return 0;

    // Weighted scoring
    const weights = {
      CRITICAL: 20,
      HIGH: 10,
      MEDIUM: 5,
      LOW: 2,
      INFO: 1,
    };

    let penalty = 0;
    for (const [severity, count] of Object.entries(severityCounts)) {
      penalty += count * weights[severity as keyof typeof weights];
    }

    // Normalize by number of pages
    const normalizedPenalty = penalty / pagesAnalyzed;
    
    // Score from 0-100
    const score = Math.max(0, Math.min(100, 100 - normalizedPenalty));
    
    return Math.round(score);
  }

  async saveIssues(issues: AuditIssue[]): Promise<void> {
    if (issues.length === 0) return;

    const issueData = issues.map((issue) => ({
      crawlJobId: this.crawlJobId,
      propertyId: this.propertyId,
      workspaceId: this.workspaceId,
      url: issue.affectedUrls[0] || "",
      category: issue.category,
      severity: issue.severity,
      title: issue.title,
      description: issue.description,
      recommendation: issue.recommendation,
      evidence: issue.evidence as Prisma.InputJsonValue,
      affectedUrls: issue.affectedUrls,
    }));

    await db.sEOCrawlIssue.createMany({
      data: issueData,
      skipDuplicates: true,
    });
  }
}

export async function runScheduledAudit(
  propertyId: string,
  workspaceId: string,
  crawlJobId: string
): Promise<void> {
  const property = await db.sEOProperty.findUnique({
    where: {id: propertyId},
    select: {projectId: true, domain: true, preferredProtocol: true, crawlSettings: true},
  });

  if (!property) {
    throw new Error("Property not found");
  }

  const baseUrl = `${property.preferredProtocol}://${property.domain}`;
  const crawlSettings = property.crawlSettings as Record<string, unknown> || {};

  const crawlOptions: Partial<CrawlOptions> = {
    maxPages: (crawlSettings.maxPages as number) || 1000,
    maxDepth: (crawlSettings.maxDepth as number) || 10,
    respectRobotsTxt: (crawlSettings.respectRobotsTxt as boolean) ?? true,
    crawlDelayMs: (crawlSettings.crawlDelayMs as number) || 1000,
    userAgent: (crawlSettings.userAgent as string) || "GrowthManagerBot/1.0",
    allowSubdomains: (crawlSettings.allowSubdomains as boolean) || false,
    allowExternalLinks: (crawlSettings.allowExternalLinks as boolean) || false,
  };

  const auditConfig: Partial<AuditConfig> = {
    checkCoreWebVitals: false,
  };

  const engine = new SEOAuditEngine(
    propertyId,
    workspaceId,
    crawlJobId,
    baseUrl,
    crawlOptions,
    auditConfig
  );

  const sitemapUrls = (crawlSettings.sitemapUrls as string[]) || [`${baseUrl}/sitemap.xml`];
  const startUrls = [baseUrl];

  const result = await engine.run(sitemapUrls, startUrls);
  
  await engine.saveIssues(result.issues);

  // Update crawl job
  await db.sEOCrawlJob.update({
    where: {id: crawlJobId},
    data: {
      status: "COMPLETED",
      completedAt: new Date(),
      pagesCrawled: result.pagesAnalyzed,
      issuesFound: result.issues.length,
      criticalIssues: result.criticalCount,
      highIssues: result.highCount,
      mediumIssues: result.mediumCount,
      lowIssues: result.lowCount,
    },
  });

  // Create audit record
  await db.sEOAudit.create({
    data: {
      propertyId,
      projectId: property.projectId,
      workspaceId,
      crawlJobId,
      name: `Scheduled Audit - ${new Date().toISOString().split("T")[0]}`,
      status: "COMPLETED",
      overallScore: result.overallScore,
      criticalCount: result.criticalCount,
      highCount: result.highCount,
      mediumCount: result.mediumCount,
      lowCount: result.lowCount,
      infoCount: result.infoCount,
      pagesAnalyzed: result.pagesAnalyzed,
      startedAt: new Date(),
      completedAt: new Date(),
      reportData: {
        issues: result.issues as unknown as Prisma.InputJsonValue,
        pageCount: result.pagesAnalyzed,
        score: result.overallScore,
      },
    },
  });
}
