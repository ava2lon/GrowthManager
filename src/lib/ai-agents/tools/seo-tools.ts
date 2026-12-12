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
              estimatedTrafficImpact: { type: "number" },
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

    type RecommendationIssue = { severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "WARNING"; category: string; title: string; description: string; url: string; selector: string | null; recommendation: string; type: string };
    const issues: RecommendationIssue[] = [];
    
    if (auditId) {
      const audit = await db.sEOAudit.findFirst({
        where: { id: auditId, workspaceId: context.workspaceId },
        
      });
      if (audit) {
        issues = [];
      }
    } else {
      const latestAudit = await db.sEOAudit.findFirst({
        where: { propertyId, workspaceId: context.workspaceId, status: "COMPLETED" },
        orderBy: { completedAt: "desc" },
        
      });
      if (latestAudit) {
        issues = [];
      }
    }

    const priorityOrder = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    const minPriority = priorityOrder[(priority as string).toUpperCase() as keyof typeof priorityOrder] || 2;

    const recommendations = issues
      .filter(issue => priorityOrder[(issue.severity as keyof typeof priorityOrder)] >= minPriority)
      .slice(0, limit)
      .map((issue, index) => ({
        id: `rec_${Date.now()}_${index}`,
        priority: issue.severity,
        category: issue.category,
        title: `Fix: ${issue.title}`,
        description: issue.description,
        impact: issue.severity === "CRITICAL" ? "High - Critical for SEO performance" : 
                issue.severity === "WARNING" ? "Medium - Improves visibility" : "Low - Minor optimization",
        effort: issue.severity === "CRITICAL" ? "HIGH" : issue.severity === "WARNING" ? "MEDIUM" : "LOW",
        steps: [
          `Identify affected pages: ${issue.url}`,
          `Locate the issue: ${issue.selector || "Page-level issue"}`,
          `Implement fix: ${issue.recommendation}`,
          "Test and validate the fix",
          "Monitor for improvements",
        ],
        relatedIssues: [issue.type],
        estimatedTrafficImpact: issue.severity === "CRITICAL" ? 15 : issue.severity === "WARNING" ? 5 : 1,
      }));

    return { recommendations, totalFound: issues.length };
  }
}

export function registerSEOTools(registry: ToolRegistry) {
  registry.register(new GetSEOAuditsTool());
  registry.register(new AnalyzeTechnicalSEOTool());
  registry.register(new GenerateSEORecommendationsTool());
}
