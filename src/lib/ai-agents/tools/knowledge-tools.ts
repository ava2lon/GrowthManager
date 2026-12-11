import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";

const searchKnowledgeInputSchema = {
  type: "object" as const,
  properties: {
    query: { type: "string" },
    sourceIds: { type: "array", items: { type: "string" } },
    topK: { type: "number", minimum: 1, maximum: 50, default: 5 },
    similarityThreshold: { type: "number", minimum: 0, maximum: 1, default: 0.7 },
    filters: { type: "object" },
  },
  required: ["query"],
  additionalProperties: false,
};

type SearchKnowledgeInput = {query: string; sourceIds?: string[]; topK?: number; similarityThreshold?: number; filters?: Record<string, unknown>};
type IngestDocumentInput = {sourceId: string; title: string; content: string; metadata?: Prisma.InputJsonValue; mimeType?: string; externalId?: string};

export class SearchKnowledgeTool extends BaseTool {
  readonly definition = {
    name: "knowledge.search",
    displayName: "Search Knowledge Base",
    description: "Search the agent's knowledge base for relevant information",
    category: "KNOWLEDGE" as const,
    inputSchema: searchKnowledgeInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        results: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              sourceId: { type: "string" },
              sourceName: { type: "string" },
              content: { type: "string" },
              score: { type: "number" },
              metadata: { type: "object" },
              documentTitle: { type: "string" },
              chunkIndex: { type: "number" },
            },
          },
        },
        query: { type: "string" },
        totalResults: { type: "number" },
      },
    },
    timeoutSeconds: 15,
    maxRetries: 2,
    rateLimitPerMinute: 60,
    requiresApproval: false,
    requiredPermissions: ["knowledge.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "knowledge.search",
    handlerConfig: {},
    tags: ["knowledge", "search", "retrieve"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { query, sourceIds, topK = 5, similarityThreshold = 0.7, filters } = input as SearchKnowledgeInput;
    
    const agent = await db.aIAgent.findFirst({
      where: { id: context.agentId, workspaceId: context.workspaceId },
      select: { knowledgeSourceIds: true, knowledgeSettings: true },
    });

    if (!agent) {
      throw new Error("Agent not found");
    }

    const allowedSourceIds = sourceIds && sourceIds.length > 0 
      ? sourceIds.filter((id) => agent.knowledgeSourceIds.includes(id))
      : agent.knowledgeSourceIds;

    if (allowedSourceIds.length === 0) {
      return { results: [], query, totalResults: 0 };
    }

    const sources = await db.aIAgentKnowledgeSource.findMany({
      where: {
        id: { in: allowedSourceIds },
        workspaceId: context.workspaceId,
        status: "INDEXED",
      },
      select: { id: true, name: true, topK: true, similarityThreshold: true },
    });

    // In a real implementation, this would query a vector database
    // For now, we'll simulate the search using text matching
    const documents = await db.aIAgentKnowledgeDocument.findMany({
      where: {
        sourceId: { in: sources.map(s => s.id) },
        workspaceId: context.workspaceId,
        status: "INDEXED",
      },
      include: {
        chunks: {
          where: {
            content: { contains: query, mode: "insensitive" },
          },
          take: topK,
          select: {
            id: true,
            content: true,
            chunkIndex: true,
            metadata: true,
            document: { select: { id: true, title: true, sourceId: true } },
          },
        },
        source: { select: { id: true, name: true } },
      },
      take: 20,
    });

    const results = [];
    for (const doc of documents) {
      for (const chunk of doc.chunks) {
        // Simple text similarity scoring
        const queryTerms = query.toLowerCase().split(/\s+/);
        const contentLower = chunk.content.toLowerCase();
        let matches = 0;
        for (const term of queryTerms) {
          if (contentLower.includes(term)) matches++;
        }
        const score = matches / queryTerms.length;
        
        if (score >= similarityThreshold) {
          results.push({
            id: chunk.id,
            sourceId: doc.source.id,
            sourceName: doc.source.name,
            content: chunk.content.substring(0, 1000),
            score,
            metadata: chunk.metadata,
            documentTitle: doc.title,
            chunkIndex: chunk.chunkIndex,
          });
        }
      }
    }

    results.sort((a, b) => b.score - a.score);
    const limitedResults = results.slice(0, topK);

    return {
      results: limitedResults,
      query,
      totalResults: results.length,
    };
  }
}

const ingestDocumentInputSchema = {
  type: "object" as const,
  properties: {
    sourceId: { type: "string" },
    title: { type: "string" },
    content: { type: "string" },
    metadata: { type: "object" },
    mimeType: { type: "string" },
    externalId: { type: "string" },
  },
  required: ["sourceId", "title", "content"],
  additionalProperties: false,
};

export class IngestDocumentTool extends BaseTool {
  readonly definition = {
    name: "knowledge.ingestDocument",
    displayName: "Ingest Document",
    description: "Add a document to a knowledge source for indexing",
    category: "KNOWLEDGE" as const,
    inputSchema: ingestDocumentInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        documentId: { type: "string" },
        sourceId: { type: "string" },
        status: { type: "string" },
        chunkCount: { type: "number" },
      },
    },
    timeoutSeconds: 60,
    maxRetries: 1,
    rateLimitPerMinute: 10,
    requiresApproval: false,
    requiredPermissions: ["knowledge.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "knowledge.ingestDocument",
    handlerConfig: {},
    tags: ["knowledge", "ingest", "document"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { sourceId, title, content, metadata, mimeType, externalId } = input as IngestDocumentInput;
    
    const source = await db.aIAgentKnowledgeSource.findFirst({
      where: { id: sourceId, workspaceId: context.workspaceId },
    });
    
    if (!source) {
      throw new Error(`Knowledge source not found: ${sourceId}`);
    }

    if (!source.isShared && !source.allowedAgentIds.includes(context.agentId)) {
      throw new Error("Agent not authorized to ingest documents to this source");
    }

    const crypto = await import("crypto");
    const contentHash = crypto.createHash("sha256").update(content).digest("hex");
    
    const existing = await db.aIAgentKnowledgeDocument.findFirst({
      where: { sourceId, contentHash },
    });
    
    if (existing) {
      throw new Error("Document with this content already exists in this source");
    }

    const chunkSize = source.chunkSize || 1000;
    const chunkOverlap = source.chunkOverlap || 200;
    const chunks: string[] = [];
    
    for (let i = 0; i < content.length; i += chunkSize - chunkOverlap) {
      chunks.push(content.slice(i, i + chunkSize));
    }

    const document = await db.aIAgentKnowledgeDocument.create({
      data: {
        workspaceId: context.workspaceId,
        sourceId,
        externalId,
        title,
        content,
        contentHash,
        metadata: metadata || {},
        mimeType,
        sizeBytes: Buffer.byteLength(content, "utf8"),
        chunkCount: chunks.length,
        status: "INDEXED",
        indexedAt: new Date(),
        chunks: {
          create: chunks.map((chunkContent, index) => ({
            workspaceId: context.workspaceId,
            sourceId,
            content: chunkContent,
            contentHash: crypto.createHash("sha256").update(chunkContent).digest("hex"),
            chunkIndex: index,
            metadata: { sourceDocumentId: "", chunkIndex: index },
          })),
        },
      },
    });

    await db.aIAgentKnowledgeSource.update({
      where: { id: sourceId },
      data: {
        documentCount: { increment: 1 },
        chunkCount: { increment: chunks.length },
        lastIndexedAt: new Date(),
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "knowledge.document_ingested",
        entityType: "AIAgentKnowledgeDocument",
        entityId: document.id,
        metadata: { tool: "knowledge.ingestDocument", agentId: context.agentId, sourceId, chunkCount: chunks.length },
      },
    });

    return { documentId: document.id, sourceId, status: "INDEXED", chunkCount: chunks.length };
  }
}

export function registerKnowledgeTools(registry: ToolRegistry) {
  registry.register(new SearchKnowledgeTool());
  registry.register(new IngestDocumentTool());
}
