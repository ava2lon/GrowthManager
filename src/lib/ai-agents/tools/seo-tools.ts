import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { runScheduledAudit } from "@/lib/seo/audit";
import { BaseTool, InferJsonSchema, ToolExecutionContext, ToolExecutionResult, ToolRegistry } from "../tools";

const getSEOAuditsInputSchema = {
  type: "object" as const,
  properties: {
    projectId: { type: "string" },
    propertyId: { type: "string" },
    status: { type: "string", enum: ["PENDING", "RUNNING", "COMPLETED", "FAILED"] },
    limit: { type: "number", minimum: 1, maximum: 100, default: 20 },
    offset: { type: "number", minimum: 0, default: 0 },
  },
  required: [],
  additionalProperties: false,
} as const;

export class GetSEOAuditsTool extends BaseTool<InferJsonSchema<typeof getSEOAuditsInputSchema>> {
  readonly definition = {
    name: "seo.getAudits",
    displayName: "Get SEO Audits",
    description: "Retrieve SEO audits for projects and properties",
    category: "SEO" as const,
    inputSchema: getSEOAuditsInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        audits: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              projectId: { type: "string" },
              propertyId: { type: "string" },
              name: { type: "string" },
              type: { type: "string" },
              status: { type: "string" },
              score: { type: "number" },
              issuesCount: { type: "number" },
              criticalIssues: { type: "number" },
              warningIssues: { type: "number" },
              infoIssues: { type: "number" },
              startedAt: { type: "string" },
              completedAt: { type: "string" },
            },
          },
        },
        total: { type: "number" },
        hasMore: { type: "boolean" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["seo.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "seo.getAudits",
    handlerConfig: {},
    tags: ["seo", "audits", "retrieve"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof getSEOAuditsInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { projectId, propertyId, status, limit = 20, offset = 0 } = input;
    
    const where: Prisma.SEOAuditWhereInput = { workspaceId: context.workspaceId };
    
    if (projectId) where.projectId = projectId;
    if (propertyId) where.propertyId = propertyId;
    if (status) where.status = status;

    const [audits, total] = await Promise.all([
      db.sEOAudit.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          projectId: true,
          propertyId: true,
          name: true,
          status: true,
          overallScore: true,
          criticalCount: true,
          highCount: true,
          mediumCount: true,
          lowCount: true,
          infoCount: true,
          pagesAnalyzed: true,
          startedAt: true,
          completedAt: true,
        },
      }),
      db.sEOAudit.count({ where }),
    ]);

    return { audits, total, hasMore: offset + audits.length < total };
  }
}

const analyzeTechnicalSEOInputSchema = {
  type: "object" as const,
  properties: {
    propertyId: { type: "string" },
    auditType: { type: "string", enum: ["full", "technical", "content", "performance", "mobile", "security"], default: "full" },
    url: { type: "string", format: "uri" },
    config: { type: "object" },
  },
  required: ["propertyId"],
  additionalProperties: false,
} as const;

export class AnalyzeTechnicalSEOTool extends BaseTool<InferJsonSchema<typeof analyzeTechnicalSEOInputSchema>> {
  readonly definition = {
    name: "seo.analyzeTechnical",
    displayName: "Analyze Technical SEO",
    description: "Run a technical SEO analysis on a property or specific URL",
    category: "SEO" as const,
    inputSchema: analyzeTechnicalSEOInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        auditId: { type: "string" },
        status: { type: "string" },
        issues: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              type: { type: "string" },
              severity: { type: "string", enum: ["CRITICAL", "WARNING", "INFO"] },
              category: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              url: { type: "string" },
              selector: { type: "string" },
              recommendation: { type: "string" },
            },
          },
        },
        score: { type: "number" },
        summary: {
          type: "object" as const,
          properties: {
            critical: { type: "number" },
            warning: { type: "number" },
            info: { type: "number" },
            passed: { type: "number" },
          },
        },
      },
    },
    timeoutSeconds: 120,
    maxRetries: 1,
    rateLimitPerMinute: 5,
    requiresApproval: false,
    requiredPermissions: ["seo.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "seo.analyzeTechnical",
    handlerConfig: {},
    tags: ["seo", "analyze", "technical"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof analyzeTechnicalSEOInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { propertyId, auditType = "full", url, config } = input;
    
    const property = await db.sEOProperty.findFirst({
      where: { id: propertyId, workspaceId: context.workspaceId },
    });
    
    if (!property) {
      throw new Error(`SEO property not found: ${propertyId}`);
    }

    const baseUrl = `${property.preferredProtocol}://${property.domain}`;
    const crawlUrl = typeof url === "string" && url.length > 0 ? url : baseUrl;
    const crawlJob = await db.sEOCrawlJob.create({
      data: {
        workspaceId: context.workspaceId,
        propertyId,
        trigger: "MANUAL",
        startUrls: [crawlUrl],
        sitemapUrls: [`${baseUrl}/sitemap.xml`],
        ...(typeof config?.maxPages === "number" ? { maxPages: Math.max(1, Math.min(1000, Math.floor(config.maxPages))) } : {}),
        ...(typeof config?.maxDepth === "number" ? { maxDepth: Math.max(0, Math.min(10, Math.floor(config.maxDepth))) } : {}),
      },
      select: { id: true },
    });

    await runScheduledAudit(propertyId, context.workspaceId, crawlJob.id);
    const audit = await db.sEOAudit.findFirst({
      where: { workspaceId: context.workspaceId, propertyId, crawlJobId: crawlJob.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, overallScore: true, criticalCount: true, highCount: true, mediumCount: true, lowCount: true, infoCount: true, pagesAnalyzed: true, reportData: true },
    });
    if (!audit) throw new Error("SEO audit completed without producing an audit record");

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "seo.audit_completed",
        entityType: "SEOAudit",
        entityId: audit.id,
        metadata: { tool: "seo.analyzeTechnical", agentId: context.agentId, auditType, score: audit.overallScore },
      },
    });

    const report = typeof audit.reportData === "object" && audit.reportData !== null && !Array.isArray(audit.reportData)
      ? audit.reportData
      : {};
    return {
      auditId: audit.id,
      status: audit.status,
      issues: "issues" in report ? report.issues : [],
      score: audit.overallScore ?? 0,
      summary: {
        critical: audit.criticalCount,
        warning: audit.highCount + audit.mediumCount + audit.lowCount,
        info: audit.infoCount,
        passed: Math.max(0, 100 - (audit.overallScore ?? 0)),
      },
    };
  }
}

const generateRecommendationsInputSchema = {
  type: "object" as const,
  properties: {
    propertyId: { type: "string" },
    auditId: { type: "string" },
    focusAreas: { type: "array", items: { type: "string", enum: ["technical", "content", "keywords", "backlinks", "competitors", "performance"] } },
    priority: { type: "string", enum: ["critical", "high", "medium", "low", "all"], default: "high" },
    limit: { type: "number", minimum: 1, maximum: 50, default: 10 },
  },
  required: ["propertyId"],
  additionalProperties: false,
} as const;

export class GenerateSEORecommendationsTool extends BaseTool<InferJsonSchema<typeof generateRecommendationsInputSchema>> {
  readonly definition = {
    name: "seo.generateRecommendations",
    displayName: "Generate SEO Recommendations",
    description: "Generate prioritized SEO recommendations based on audits and analysis",
    category: "SEO" as const,
    inputSchema: generateRecommendationsInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        recommendations: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              priority: { type: "string", enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"] },
              category: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              impact: { type: "string" },
              effort: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
              steps: { type: "array", items: { type: "string" } },
              relatedIssues: { type: "array", items: { type: "string" } },
            },
          },
        },
        totalFound: { type: "number" },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 20,
    requiresApproval: false,
    requiredPermissions: ["seo.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "seo.generateRecommendations",
    handlerConfig: {},
    tags: ["seo", "recommendations", "strategy"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof generateRecommendationsInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { propertyId, auditId, focusAreas, priority = "high", limit = 10 } = input;
    
    const property = await db.sEOProperty.findFirst({
      where: { id: propertyId, workspaceId: context.workspaceId },
    });
    
    if (!property) {
      throw new Error(`SEO property not found: ${propertyId}`);
    }

    type RecommendationIssue = {
      id: string;
      severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
      category: string;
      title: string;
      description: string;
      url: string;
      recommendation: string | null;
    };

    const audit = auditId
      ? await db.sEOAudit.findFirst({
          where: { id: auditId, propertyId, workspaceId: context.workspaceId },
          select: { id: true, crawlJobId: true, status: true },
        })
      : await db.sEOAudit.findFirst({
          where: { propertyId, workspaceId: context.workspaceId, status: "COMPLETED" },
          orderBy: { completedAt: "desc" },
          select: { id: true, crawlJobId: true, status: true },
        });

    if (!audit) {
      throw new Error(auditId ? "SEO audit not found for this property and workspace" : "No completed SEO audit exists for this property");
    }
    if (audit.status !== "COMPLETED") {
      throw new Error("SEO recommendations require a completed audit");
    }
    if (!audit.crawlJobId) {
      throw new Error("The selected SEO audit is not linked to a crawl job");
    }

    const issues: RecommendationIssue[] = await db.sEOCrawlIssue.findMany({
      where: { workspaceId: context.workspaceId, propertyId, crawlJobId: audit.crawlJobId, isResolved: false },
      orderBy: [{ severity: "asc" }, { lastDetectedAt: "desc" }],
      take: 500,
      select: { id: true, severity: true, category: true, title: true, description: true, url: true, recommendation: true },
    });

    const categoryByFocus: Record<string, string[]> = {
      technical: ["HTTP_STATUS", "BROKEN_LINKS", "CANONICAL_URLS", "ROBOTS_DIRECTIVES", "SITEMAP", "ROBOTS_TXT", "REDIRECT_CHAINS", "REDIRECT_LOOPS", "INDEXABILITY", "CRAWL_BUDGET"],
      content: ["TITLE_TAGS", "META_DESCRIPTIONS", "DUPLICATE_CONTENT", "MISSING_ALT_TEXT", "HEADING_HIERARCHY", "STRUCTURED_DATA"],
      performance: ["CORE_WEB_VITALS", "MOBILE_USABILITY"],
      keywords: [],
      backlinks: [],
      competitors: [],
    };
    const selectedCategories = focusAreas?.flatMap((area) => categoryByFocus[area] ?? []);
    const focusedIssues = selectedCategories && selectedCategories.length > 0
      ? issues.filter((issue) => selectedCategories.includes(issue.category))
      : focusAreas && focusAreas.length > 0 ? [] : issues;
    const priorityOrder = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 1 };
    const minPriority = priority === "all" ? 1 : priorityOrder[priority.toUpperCase() as keyof typeof priorityOrder] ?? 3;

    const recommendations = focusedIssues
      .filter((issue) => priorityOrder[issue.severity] >= minPriority)
      .slice(0, limit)
      .map((issue) => ({
        id: issue.id,
        priority: issue.severity === "INFO" ? "LOW" : issue.severity,
        category: issue.category,
        title: issue.title,
        description: issue.description,
        impact: issue.severity === "CRITICAL" || issue.severity === "HIGH"
          ? "High priority: address to reduce significant technical or content risk"
          : issue.severity === "MEDIUM" ? "Moderate priority: address to improve site quality" : "Lower priority: review and resolve when practical",
        effort: issue.severity === "CRITICAL" || issue.severity === "HIGH" ? "HIGH" : issue.severity === "MEDIUM" ? "MEDIUM" : "LOW",
        steps: [
          "Review affected URL: " + issue.url,
          issue.recommendation ?? ("Investigate the " + issue.category.toLowerCase().replace(/_/g, " ") + " issue and determine the appropriate correction."),
          "Apply the correction and recrawl the affected URL to verify resolution",
        ],
        relatedIssues: [issue.category],
      }));

    return { recommendations, totalFound: focusedIssues.length };
  }
}

export function registerSEOTools(registry: ToolRegistry) {
  registry.register(new GetSEOAuditsTool());
  registry.register(new AnalyzeTechnicalSEOTool());
  registry.register(new GenerateSEORecommendationsTool());
}
