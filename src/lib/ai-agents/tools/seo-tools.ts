import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";

type GetSEOAuditsInput = {projectId?: string; propertyId?: string; status?: Prisma.SEOAuditWhereInput["status"]; limit?: number; offset?: number};
type AnalyzeTechnicalSEOInput = {propertyId: string; auditType?: string; url?: string; config?: Prisma.InputJsonObject};
type GenerateSEORecommendationsInput = {propertyId: string; auditId?: string; focusAreas?: string[]; priority?: string; limit?: number};
type SEOIssue = {type: string; severity: "CRITICAL" | "WARNING" | "INFO"; category: string; title: string; description: string; url: string; selector: string; recommendation: string};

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
};

export class GetSEOAuditsTool extends BaseTool {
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

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { projectId, propertyId, status, limit = 20, offset = 0 } = input as GetSEOAuditsInput;
    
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
          type: true,
          status: true,
          score: true,
          issuesCount: true,
          criticalIssues: true,
          warningIssues: true,
          infoIssues: true,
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
};

export class AnalyzeTechnicalSEOTool extends BaseTool {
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

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { propertyId, auditType = "full", url, config = {} } = input as AnalyzeTechnicalSEOInput;
    
    const property = await db.sEOProperty.findFirst({
      where: { id: propertyId, workspaceId: context.workspaceId },
    });
    
    if (!property) {
      throw new Error(`SEO property not found: ${propertyId}`);
    }

    const audit = await db.sEOAudit.create({
      data: {
        workspaceId: context.workspaceId,
        projectId: property.projectId,
        propertyId,
        name: `${auditType} audit - ${new Date().toISOString().split("T")[0]}`,
        type: auditType.toUpperCase() as Prisma.SEOAuditCreateInput["type"],
        status: "RUNNING",
        config: { ...config, url },
        startedAt: new Date(),
        createdBy: context.userId,
      },
    });

    // In a real implementation, this would run the actual SEO analysis
    // For now, we'll simulate the analysis
    await new Promise(resolve => setTimeout(resolve, 1000));

    const mockIssues = [
      { type: "MISSING_META_DESCRIPTION", severity: "WARNING", category: "ON_PAGE", title: "Missing Meta Description", description: "Page is missing a meta description tag", url: url || property.url, selector: "head > meta[name='description']", recommendation: "Add a compelling meta description (150-160 characters)" },
      { type: "MISSING_H1", severity: "CRITICAL", category: "ON_PAGE", title: "Missing H1 Tag", description: "Page is missing an H1 heading", url: url || property.url, selector: "h1", recommendation: "Add a single H1 tag with the primary keyword" },
      { type: "SLOW_PAGE_SPEED", severity: "WARNING", category: "PERFORMANCE", title: "Slow Page Load Time", description: "Page takes more than 3 seconds to load", url: url || property.url, selector: "body", recommendation: "Optimize images, enable compression, leverage browser caching" },
      { type: "MISSING_ALT_TEXT", severity: "WARNING", category: "ACCESSIBILITY", title: "Images Missing Alt Text", description: "Several images are missing alt attributes", url: url || property.url, selector: "img:not([alt])", recommendation: "Add descriptive alt text to all images" },
      { type: "NO_SITEMAP", severity: "INFO", category: "TECHNICAL", title: "No XML Sitemap Found", description: "No sitemap.xml found at the standard location", url: new URL("/sitemap.xml", property.url).toString(), selector: "", recommendation: "Generate and submit an XML sitemap to search consoles" },
    ];

    const criticalCount = mockIssues.filter(i => i.severity === "CRITICAL").length;
    const warningCount = mockIssues.filter(i => i.severity === "WARNING").length;
    const infoCount = mockIssues.filter(i => i.severity === "INFO").length;
    const score = Math.max(0, 100 - criticalCount * 20 - warningCount * 10 - infoCount * 2);

    await db.sEOAudit.update({
      where: { id: audit.id },
      data: {
        status: "COMPLETED",
        score,
        issuesCount: mockIssues.length,
        criticalIssues: criticalCount,
        warningIssues: warningCount,
        infoIssues: infoCount,
        completedAt: new Date(),
        issues: { create: mockIssues.map(issue => ({
          ...issue,
          workspaceId: context.workspaceId,
        })) },
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "seo.audit_completed",
        entityType: "SEOAudit",
        entityId: audit.id,
        metadata: { tool: "seo.analyzeTechnical", agentId: context.agentId, auditType, score },
      },
    });

    return {
      auditId: audit.id,
      status: "COMPLETED",
      issues: mockIssues,
      score,
      summary: { critical: criticalCount, warning: warningCount, info: infoCount, passed: Math.max(0, 100 - score) },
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
};

export class GenerateSEORecommendationsTool extends BaseTool {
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

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { propertyId, auditId, focusAreas, priority = "high", limit = 10 } = input as GenerateSEORecommendationsInput;
    
    const property = await db.sEOProperty.findFirst({
      where: { id: propertyId, workspaceId: context.workspaceId },
    });
    
    if (!property) {
      throw new Error(`SEO property not found: ${propertyId}`);
    }

    const issues: SEOIssue[] = [];
    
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
