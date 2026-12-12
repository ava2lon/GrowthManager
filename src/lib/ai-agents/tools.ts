import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

export type InferJsonSchema<S> =
  S extends { enum: readonly (infer E)[] } ? E :
  S extends { type: "string" } ? string :
  S extends { type: "number" | "integer" } ? number :
  S extends { type: "boolean" } ? boolean :
  S extends { type: "array"; items: infer I } ? InferJsonSchema<I>[] :
  S extends { type: "object"; properties: infer P; required: readonly (infer R)[] }
    ? { [K in keyof P as K extends R ? K : never]: InferJsonSchema<P[K]> } &
      { [K in keyof P as K extends R ? never : K]?: InferJsonSchema<P[K]> } :
  S extends { type: "object"; properties: infer P }
    ? { [K in keyof P]?: InferJsonSchema<P[K]> } :
  S extends { type: "object" } ? Record<string, unknown> : unknown;


export function toPrismaJsonObject(value: Record<string, unknown>): Prisma.InputJsonObject {
  const normalize = (entry: unknown): Prisma.InputJsonValue | null => {
    if (entry === null) return null;
    if (typeof entry === "string" || typeof entry === "boolean") return entry;
    if (typeof entry === "number") {
      if (!Number.isFinite(entry)) throw new TypeError("JSON numbers must be finite");
      return entry;
    }
    if (Array.isArray(entry)) {
      return entry.map((item) => {
        if (item === undefined) throw new TypeError("JSON arrays cannot contain undefined values");
        return normalize(item);
      }) as Prisma.InputJsonArray;
    }
    if (typeof entry === "object") {
      const prototype = Object.getPrototypeOf(entry);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new TypeError("Only plain objects can be stored as JSON");
      }
      const result: Record<string, Prisma.InputJsonValue | null> = {};
      for (const [key, item] of Object.entries(entry as Record<string, unknown>)) {
        if (item !== undefined) result[key] = normalize(item);
      }
      return result as Prisma.InputJsonObject;
    }
    throw new TypeError("Value contains a non-JSON data type");
  };

  const normalized = normalize(value);
  if (normalized === null || Array.isArray(normalized) || typeof normalized !== "object") {
    throw new TypeError("Expected a JSON object");
  }
  return normalized as Prisma.InputJsonObject;
}

export interface ToolSchema {
  type: "object";
  properties: Readonly<Record<string, unknown>>;
  required?: readonly string[];
  additionalProperties?: boolean;
}

export interface ToolDefinition {
  name: string;
  displayName: string;
  description: string;
  category: "CRM" | "EMAIL" | "SOCIAL" | "ANALYTICS" | "SEO" | "N8N" | "BILLING" | "KNOWLEDGE" | "MEMORY" | "WEB" | "CUSTOM";
  inputSchema: ToolSchema;
  outputSchema: ToolSchema;
  timeoutSeconds: number;
  maxRetries: number;
  rateLimitPerMinute?: number;
  requiresApproval: boolean;
  approvalRule?: unknown;
  requiredPermissions: string[];
  sensitiveAction: boolean;
  idempotent: boolean;
  handler: string;
  handlerConfig: Record<string, unknown>;
  tags: string[];
  version: number;
  isEnabled?: boolean;
  availableForAgents?: boolean;
}

export interface ToolExecutionContext {
  workspaceId: string;
  agentId: string;
  executionId: string;
  stepId?: string;
  userId: string;
  agentVersion: number;
  toolPermissions: Record<string, unknown>;
}

export interface ToolExecutionResult {
  success: boolean;
  output?: unknown;
  error?: string;
  errorCode?: string;
  durationMs: number;
  idempotencyKey?: string;
}

export abstract class BaseTool<TInput = unknown> {
  abstract readonly definition: ToolDefinition;

  async execute(input: unknown, context: ToolExecutionContext): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    try {
      const validatedInput = this.validateInput(input);
      const output = await this.run(validatedInput, context);
      const validatedOutput = this.validateOutput(output);
      return {
        success: true,
        output: validatedOutput,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        errorCode: "TOOL_EXECUTION_FAILED",
        durationMs: Date.now() - startTime,
      };
    }
  }

  protected validateInput(input: unknown): TInput {
    return input as TInput;
  }

  protected validateOutput(output: unknown): unknown {
    return output;
  }

  protected abstract run(input: TInput, context: ToolExecutionContext): Promise<unknown>;

  protected async checkPermission(context: ToolExecutionContext, permission: string): Promise<boolean> {
    const membership = await db.workspaceMembership.findUnique({
      where: {
        userId_workspaceId: { workspaceId: context.workspaceId, userId: context.userId },
      },
      select: { role: true },
    });
    if (!membership) return false;
    
    const roleHierarchy = { OWNER: 4, ADMIN: 3, MEMBER: 2, VIEWER: 1 };
    const requiredRole = this.definition.requiredPermissions.includes(permission) ? "MEMBER" : "VIEWER";
    return (roleHierarchy[membership.role as keyof typeof roleHierarchy] || 0) >= (roleHierarchy[requiredRole as keyof typeof roleHierarchy] || 0);
  }

  protected async generateIdempotencyKey(context: ToolExecutionContext, input: unknown): Promise<string> {
    const crypto = await import("crypto");
    const hash = crypto.createHash("sha256");
    hash.update(`${context.workspaceId}:${context.agentId}:${this.definition.name}:${JSON.stringify(input)}`);
    return hash.digest("hex");
  }
}

export interface RegisteredTool {
  readonly definition: ToolDefinition;
  execute(input: unknown, context: ToolExecutionContext): Promise<ToolExecutionResult>;
}

export class ToolRegistry {
  private tools: Map<string, RegisteredTool> = new Map();
  private categories: Map<string, Set<string>> = new Map();

  register(tool: RegisteredTool): void {
    const name = tool.definition.name;
    if (this.tools.has(name)) {
      throw new Error(`Tool already registered: ${name}`);
    }
    this.tools.set(name, tool);
    
    const category = tool.definition.category;
    if (!this.categories.has(category)) {
      this.categories.set(category, new Set());
    }
    this.categories.get(category)!.add(name);
  }

  unregister(name: string): void {
    const tool = this.tools.get(name);
    if (tool) {
      this.categories.get(tool.definition.category)?.delete(name);
      this.tools.delete(name);
    }
  }

  get(name: string): RegisteredTool | undefined {
    return this.tools.get(name);
  }

  getAll(): RegisteredTool[] {
    return Array.from(this.tools.values());
  }

  getByCategory(category: string): RegisteredTool[] {
    const names = this.categories.get(category) || new Set();
    return Array.from(names).map(n => this.tools.get(n)!).filter(Boolean);
  }

  getEnabledForAgent(enabledToolNames: string[]): RegisteredTool[] {
    return enabledToolNames
      .map(name => this.tools.get(name))
      .filter((t): t is RegisteredTool => t !== undefined && t.definition.isEnabled !== false && t.definition.availableForAgents !== false);
  }

  getDefinitions(): ToolDefinition[] {
    return Array.from(this.tools.values()).map(t => t.definition);
  }
}

export const toolRegistry = new ToolRegistry();

export function getToolRegistry(): ToolRegistry {
  return toolRegistry;
}


export function getTool(name: string): RegisteredTool | undefined {
  return toolRegistry.get(name);
}

export function getToolDefinitions(): ToolDefinition[] {
  return toolRegistry.getDefinitions();
}

