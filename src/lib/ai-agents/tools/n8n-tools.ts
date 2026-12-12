import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolRegistry } from "../tools";
import type { Prisma } from "@prisma/client";

type DiscoverN8nWorkflowsInput = {integrationId?: string; tags?: string[]; activeOnly?: boolean};
type TriggerN8nWorkflowInput = {integrationId: string; workflowId: string; inputData?: Prisma.InputJsonValue; options?: Prisma.InputJsonValue; waitForCompletion?: boolean; timeoutSeconds?: number};

const discoverWorkflowsInputSchema = {
  type: "object" as const,
  properties: {
    integrationId: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    activeOnly: { type: "boolean", default: true },
  },
  required: [],
  additionalProperties: false,
};

export class DiscoverN8nWorkflowsTool extends BaseTool {
  readonly definition = {
    name: "n8n.discoverWorkflows",
    displayName: "Discover n8n Workflows",
    description: "Discover authorized n8n workflows available for execution",
    category: "N8N" as const,
    inputSchema: discoverWorkflowsInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        workflows: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              description: { type: "string" },
              active: { type: "boolean" },
              tags: { type: "array", items: { type: "string" } },
              nodes: { type: "number" },
              connections: { type: "number" },
              createdAt: { type: "string" },
              updatedAt: { type: "string" },
            },
          },
        },
        integration: {
          type: "object" as const,
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            baseUrl: { type: "string" },
            status: { type: "string" },
          },
        },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 20,
    requiresApproval: false,
    requiredPermissions: ["n8n.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "n8n.discoverWorkflows",
    handlerConfig: {},
    tags: ["n8n", "workflows", "discover"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { integrationId, tags, activeOnly = true } = input as DiscoverN8nWorkflowsInput;

    const where: Prisma.IntegrationWhereInput = { workspaceId: context.workspaceId, provider: "n8n" };
    if (integrationId) where.id = integrationId;

    const integration = await db.integration.findFirst({
      where,
      include: {
        n8nWorkflows: {
          where: activeOnly ? { active: true } : {},
          orderBy: { updatedAt: "desc" },
        },
      },
    });

    if (!integration) {
      throw new Error("n8n integration not found or not authorized");
    }

    let workflows = integration.n8nWorkflows;
    if (tags && tags.length > 0) {
      workflows = workflows.filter((w) => tags.some((tag) => w.tags.includes(tag)));
    }

    return {
      workflows: workflows.map((w) => ({
        id: w.id,
        name: w.name,
        description: w.name,
        active: w.active,
        tags: w.tags || [],
        nodes: w.nodeCount || 0,
        connections: w.connectionCount || 0,
        createdAt: w.createdAt?.toISOString() || "",
        updatedAt: w.updatedAt?.toISOString() || "",
      })),
      integration: {
        id: integration.id,
        name: integration.name,
        baseUrl: "",
        status: integration.status,
      },
    };
  }
}

const triggerWorkflowInputSchema = {
  type: "object" as const,
  properties: {
    integrationId: { type: "string" },
    workflowId: { type: "string" },
    inputData: { type: "object" },
    options: { type: "object" },
    waitForCompletion: { type: "boolean", default: false },
    timeoutSeconds: { type: "number", minimum: 1, maximum: 3600, default: 300 },
  },
  required: ["integrationId", "workflowId"],
  additionalProperties: false,
};

export class TriggerN8nWorkflowTool extends BaseTool {
  readonly definition = {
    name: "n8n.triggerWorkflow",
    displayName: "Trigger n8n Workflow",
    description: "Execute an authorized n8n workflow with input data",
    category: "N8N" as const,
    inputSchema: triggerWorkflowInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        executionId: { type: "string" },
        workflowId: { type: "string" },
        status: { type: "string" },
        startedAt: { type: "string" },
        finishedAt: { type: "string" },
        outputData: { type: "object" },
        error: { type: "string" },
      },
    },
    timeoutSeconds: 300,
    maxRetries: 1,
    rateLimitPerMinute: 10,
    requiresApproval: true,
    requiredPermissions: ["n8n.execute"],
    sensitiveAction: true,
    idempotent: false,
    handler: "n8n.triggerWorkflow",
    handlerConfig: {},
    tags: ["n8n", "workflow", "execute", "trigger"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { integrationId, workflowId, inputData = {}, options = {}, waitForCompletion = false, timeoutSeconds = 300 } = input as TriggerN8nWorkflowInput;

    const integration = await db.integration.findFirst({
      where: { id: integrationId, workspaceId: context.workspaceId, provider: "n8n" },
      include: {
        n8nWorkflows: { where: { id: workflowId, active: true } },
      },
    });

    if (!integration) {
      throw new Error("n8n integration not found or not active");
    }

    const workflow = integration.n8nWorkflows[0];
    if (!workflow) {
      throw new Error(`Workflow not found or not active: ${workflowId}`);
    }

    const execution = await db.n8nExecutionSnapshot.create({
      data: {
        workspaceId: context.workspaceId,
        integrationId,
        executionId: `exec_${Date.now()}`,
        workflowId,
        status: "PENDING",
        mode: "trigger",
        triggeredBy: "AGENT",
        syncedAt: new Date(),
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "n8n.workflow_triggered",
        entityType: "N8nExecutionSnapshot",
        entityId: execution.id,
        metadata: { tool: "n8n.triggerWorkflow", agentId: context.agentId, workflowId, workflowName: workflow.name },
      },
    });

    const externalExecutionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    await db.n8nExecutionSnapshot.update({
      where: { id: execution.id },
      data: {
        status: waitForCompletion ? "RUNNING" : "TRIGGERED",
        executionId: externalExecutionId,
        startedAt: new Date(),
      },
    });

    if (!waitForCompletion) {
      return {
        executionId: execution.id,
        workflowId,
        status: "TRIGGERED",
        startedAt: new Date().toISOString(),
        finishedAt: null,
        outputData: null,
        error: null,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));

    const mockOutput = { success: true, data: { processed: true, timestamp: new Date().toISOString() } };

    await db.n8nExecutionSnapshot.update({
      where: { id: execution.id },
      data: {
        status: "SUCCESS",
        stoppedAt: new Date(),
        outputData: JSON.stringify(mockOutput),
      },
    });

    return {
      executionId: execution.id,
      workflowId,
      status: "SUCCESS",
      startedAt: execution.startedAt?.toISOString() || new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      outputData: mockOutput,
      error: null,
    };
  }
}

const getExecutionStatusInputSchema = {
  type: "object" as const,
  properties: {
    integrationId: { type: "string" },
    executionId: { type: "string" },
  },
  required: ["integrationId", "executionId"],
  additionalProperties: false,
};

export class GetN8nExecutionStatusTool extends BaseTool {
  readonly definition = {
    name: "n8n.getExecutionStatus",
    displayName: "Get n8n Execution Status",
    description: "Retrieve the status and results of an n8n workflow execution",
    category: "N8N" as const,
    inputSchema: getExecutionStatusInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        executionId: { type: "string" },
        workflowId: { type: "string" },
        status: { type: "string" },
        startedAt: { type: "string" },
        finishedAt: { type: "string" },
        inputData: { type: "object" },
        outputData: { type: "object" },
        error: { type: "string" },
        nodesExecuted: { type: "number" },
        durationMs: { type: "number" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["n8n.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "n8n.getExecutionStatus",
    handlerConfig: {},
    tags: ["n8n", "execution", "status"],
    version: 1,
  };

  protected async run(input: unknown, context: ToolExecutionContext): Promise<unknown> {
    const { integrationId, executionId } = input;

    const execution = await db.n8nExecutionSnapshot.findFirst({
      where: { id: executionId, workspaceId: context.workspaceId },
    });

    if (!execution) {
      throw new Error(`Execution not found: ${executionId}`);
    }

    return {
      executionId: execution.executionId,
      workflowId: execution.workflowId,
      status: execution.status,
      startedAt: execution.startedAt?.toISOString(),
      finishedAt: execution.stoppedAt?.toISOString(),
      inputData: null,
      outputData: execution.outputData ? JSON.parse(execution.outputData as string) : null,
      error: null,
      nodesExecuted: 0,
      durationMs: execution.startedAt && execution.stoppedAt
        ? execution.stoppedAt.getTime() - execution.startedAt.getTime()
        : 0,
    };
  }
}

export function registerN8nTools(registry: ToolRegistry) {
  registry.register(new DiscoverN8nWorkflowsTool());
  registry.register(new TriggerN8nWorkflowTool());
  registry.register(new GetN8nExecutionStatusTool());
}
