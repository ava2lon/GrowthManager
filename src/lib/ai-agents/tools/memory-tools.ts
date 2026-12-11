import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";

const readMemoryInputSchema = {
  type: "object" as const,
  properties: {
    key: { type: "string" },
    type: { type: "string", enum: ["SHORT_TERM", "LONG_TERM", "APPROVED_FACT", "USER_PREFERENCE"] },
    agentId: { type: "string" },
  },
  required: ["key"],
  additionalProperties: false,
};

type ReadMemoryInput = {key: string; type?: "SHORT_TERM" | "LONG_TERM" | "APPROVED_FACT" | "USER_PREFERENCE"; agentId?: string};
type WriteMemoryInput = {key: string; value: Prisma.InputJsonValue; content?: string; type?: "SHORT_TERM" | "LONG_TERM" | "APPROVED_FACT" | "USER_PREFERENCE"; agentId?: string; expiresAt?: string; tags?: string[]; metadata?: Prisma.InputJsonValue; visibility?: "agent" | "workspace" | "private"};\ntype DeleteMemoryInput = {key: string; type?: "SHORT_TERM" | "LONG_TERM" | "APPROVED_FACT" | "USER_PREFERENCE"; agentId?: string};\ntype ListMemoryInput = {type?: "SHORT_TERM" | "LONG_TERM" | "APPROVED_FACT" | "USER_PREFERENCE"; agentId?: string; tags?: string[]; limit?: number; offset?: number};

export class ReadMemoryTool extends BaseTool {
  readonly definition = {
    name: "memory.read",
    displayName: "Read Agent Memory",
    description: "Read a value from the agent's memory",
    category: "MEMORY" as const,
    inputSchema: readMemoryInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        key: { type: "string" },
        value: { type: "object" },
        content: { type: "string" },
        type: { type: "string" },
        isApproved: { type: "boolean" },
        updatedAt: { type: "string" },
        accessCount: { type: "number" },
      },
    },
    timeoutSeconds: 5,
    maxRetries: 1,
    rateLimitPerMinute: 100,
    requiresApproval: false,
    requiredPermissions: ["memory.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "memory.read",
    handlerConfig: {},
    tags: ["memory", "read", "retrieve"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { key, type, agentId = context.agentId } = input as ReadMemoryInput;
    
    const where: Prisma.AIAgentMemoryWhereInput = { workspaceId: context.workspaceId, key };
    if (type) where.type = type;
    if (agentId) where.agentId = agentId;

    const memory = await db.aIAgentMemory.findFirst({
      where,
    });

    if (!memory) {
      return { key, value: null, content: null, type: null, isApproved: false, updatedAt: null, accessCount: 0 };
    }

    await db.aIAgentMemory.update({
      where: { id: memory.id },
      data: {
        accessCount: { increment: 1 },
        lastAccessedAt: new Date(),
      },
    });

    return {
      key: memory.key,
      value: memory.value,
      content: memory.content,
      type: memory.type,
      isApproved: memory.isApproved,
      updatedAt: memory.updatedAt.toISOString(),
      accessCount: memory.accessCount + 1,
    };
  }
}

const writeMemoryInputSchema = {
  type: "object" as const,
  properties: {
    key: { type: "string" },
    value: { type: "object" },
    content: { type: "string" },
    type: { type: "string", enum: ["SHORT_TERM", "LONG_TERM", "APPROVED_FACT", "USER_PREFERENCE"], default: "LONG_TERM" },
    agentId: { type: "string" },
    expiresAt: { type: "string", format: "date-time" },
    tags: { type: "array", items: { type: "string" } },
    metadata: { type: "object" },
    visibility: { type: "string", enum: ["agent", "workspace", "private"], default: "agent" },
  },
  required: ["key", "value"],
  additionalProperties: false,
};

export class WriteMemoryTool extends BaseTool {
  readonly definition = {
    name: "memory.write",
    displayName: "Write Agent Memory",
    description: "Write a value to the agent's memory",
    category: "MEMORY" as const,
    inputSchema: writeMemoryInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        key: { type: "string" },
        type: { type: "string" },
        createdAt: { type: "string" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 1,
    rateLimitPerMinute: 50,
    requiresApproval: false,
    requiredPermissions: ["memory.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "memory.write",
    handlerConfig: {},
    tags: ["memory", "write", "store"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { key, value, content, type = "LONG_TERM", agentId = context.agentId, expiresAt, tags, metadata, visibility = "agent" } = input as WriteMemoryInput;
    
    const existing = await db.aIAgentMemory.findFirst({
      where: { workspaceId: context.workspaceId, agentId, type, key },
    });

    let memory;
    if (existing) {
      memory = await db.aIAgentMemory.update({
        where: { id: existing.id },
        data: {
          value,
          content,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          tags: tags || [],
          metadata: metadata || {},
          visibility,
          updatedAt: new Date(),
        },
      });
    } else {
      memory = await db.aIAgentMemory.create({
        data: {
          workspaceId: context.workspaceId,
          agentId,
          type,
          key,
          value,
          content,
          source: "agent",
          sourceExecutionId: context.executionId,
          sourceUserId: context.userId,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          tags: tags || [],
          metadata: metadata || {},
          visibility,
        },
      });
    }

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: existing ? "memory.updated" : "memory.created",
        entityType: "AIAgentMemory",
        entityId: memory.id,
        metadata: { tool: "memory.write", agentId: context.agentId, key, type },
      },
    });

    return { id: memory.id, key: memory.key, type: memory.type, createdAt: memory.createdAt.toISOString() };
  }
}

const deleteMemoryInputSchema = {
  type: "object" as const,
  properties: {
    key: { type: "string" },
    type: { type: "string", enum: ["SHORT_TERM", "LONG_TERM", "APPROVED_FACT", "USER_PREFERENCE"] },
    agentId: { type: "string" },
  },
  required: ["key"],
  additionalProperties: false,
};

export class DeleteMemoryTool extends BaseTool {
  readonly definition = {
    name: "memory.delete",
    displayName: "Delete Agent Memory",
    description: "Delete a value from the agent's memory",
    category: "MEMORY" as const,
    inputSchema: deleteMemoryInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        deleted: { type: "boolean" },
        key: { type: "string" },
      },
    },
    timeoutSeconds: 5,
    maxRetries: 1,
    rateLimitPerMinute: 50,
    requiresApproval: false,
    requiredPermissions: ["memory.write"],
    sensitiveAction: false,
    idempotent: true,
    handler: "memory.delete",
    handlerConfig: {},
    tags: ["memory", "delete", "remove"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { key, type, agentId = context.agentId } = input as DeleteMemoryInput;
    
    const where: Prisma.AIAgentMemoryWhereInput = { workspaceId: context.workspaceId, key };
    if (type) where.type = type;
    if (agentId) where.agentId = agentId;

    const deleted = await db.aIAgentMemory.deleteMany({ where });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "memory.deleted",
        entityType: "AIAgentMemory",
        entityId: key,
        metadata: { tool: "memory.delete", agentId: context.agentId, key, type, count: deleted.count },
      },
    });

    return { deleted: deleted.count > 0, key };
  }
}

const listMemoryInputSchema = {
  type: "object" as const,
  properties: {
    type: { type: "string", enum: ["SHORT_TERM", "LONG_TERM", "APPROVED_FACT", "USER_PREFERENCE"] },
    agentId: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    limit: { type: "number", minimum: 1, maximum: 100, default: 50 },
    offset: { type: "number", minimum: 0, default: 0 },
  },
  required: [],
  additionalProperties: false,
};

export class ListMemoryTool extends BaseTool {
  readonly definition = {
    name: "memory.list",
    displayName: "List Agent Memory",
    description: "List all memory entries for an agent",
    category: "MEMORY" as const,
    inputSchema: listMemoryInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        memories: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              key: { type: "string" },
              type: { type: "string" },
              content: { type: "string" },
              isApproved: { type: "boolean" },
              visibility: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
              createdAt: { type: "string" },
              updatedAt: { type: "string" },
              accessCount: { type: "number" },
            },
          },
        },
        total: { type: "number" },
        hasMore: { type: "boolean" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 2,
    rateLimitPerMinute: 50,
    requiresApproval: false,
    requiredPermissions: ["memory.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "memory.list",
    handlerConfig: {},
    tags: ["memory", "list", "browse"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { type, agentId = context.agentId, tags, limit = 50, offset = 0 } = input as ListMemoryInput;
    
    const where: Prisma.AIAgentMemoryWhereInput = { workspaceId: context.workspaceId };
    if (type) where.type = type;
    if (agentId) where.agentId = agentId;
    if (tags && tags.length > 0) where.tags = { hasSome: tags };

    const [memories, total] = await Promise.all([
      db.aIAgentMemory.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          key: true,
          type: true,
          content: true,
          isApproved: true,
          visibility: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
          accessCount: true,
        },
      }),
      db.aIAgentMemory.count({ where }),
    ]);

    return { memories, total, hasMore: offset + memories.length < total };
  }
}

export function registerMemoryTools(registry: ToolRegistry) {
  registry.register(new ReadMemoryTool());
  registry.register(new WriteMemoryTool());
  registry.register(new DeleteMemoryTool());
  registry.register(new ListMemoryTool());
}
