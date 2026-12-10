import "server-only";
import { db } from "@/lib/db";
import { BaseTool, ToolExecutionContext, ToolExecutionResult } from "../tools";

const discoverWorkflowsInputSchema = {
  type: "object",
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
      type: "object",
      properties: {
        workflows: {
          type: "array",
          items: {
            type: "object",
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
          type: "object",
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

  protected async run(input: any, context: ToolExecutionContext): Promise<any> {
    const { integrationId, tags, activeOnly = true } = input;
    
    const where: any = { workspaceId: context.workspaceId, type: "N8N" };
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
      workflows = workflows.filter(w => tags.some((t: string) => w.tags?.includes(t)));
    }

    return {
      workflows: workflows.map(w => ({
        id: w.id,
        name: w.name,
        description: w.description,
        active: w.active,
        tags: w.tags || [],
        nodes: w.nodes?.length || 0,
        connections: w.connections?.length || 0,
        createdAt: w.createdAt.toISOString(),
        updatedAt: w.updatedAt.toISOString(),
      })),
      integration: {
        id: integration.id,
        name: integration.name,
        baseUrl: integration.config?.baseUrl,
        status: integration.status,
      },
    };
  }
}

const triggerWorkflowInputSchema = {
  type: "object",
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
      type: "object",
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

  protected async run(input: any, context: ToolExecutionContext): Promise<any> {
    const { integrationId, workflowId, inputData = {}, options = {}, waitForCompletion = false, timeoutSeconds = 300 } = input;
    
    const integration = await db.integration.findFirst({
      where: { id: integrationId, workspaceId: context.workspaceId, type: "N8N", status: "ACTIVE" },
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

    const execution = await db.n8nExecution.create({
      data: {
        workspaceId: context.workspaceId,
        integrationId,
        workflowId,
        status: "PENDING",
        inputData,
        options,
        triggeredBy: "AGENT",
        triggeredById: context.agentId,
        metadata: { agentId: context.agentId, agentExecutionId: context.executionId },
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "n8n.workflow_triggered",
        entityType: "N8nExecution",
        entityId: execution.id,
        metadata: { tool: "n8n.triggerWorkflow", agentId: context.agentId, workflowId, workflowName: workflow.name },
      },
    });

    // In a real implementation, this would call the n8n API to trigger the workflow
    // For now, we'll simulate the trigger
    const externalExecutionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    await db.n8nExecution.update({
      where: { id: execution.id },
      data: {
        status: waitForCompletion ? "RUNNING" : "TRIGGERED",
        externalExecutionId,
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

    // Simulate waiting for completion
    await new Promise(resolve => setTimeout(resolve, 2000));

    const mockOutput = { success: true, data: { processed: true, timestamp: new Date().toISOString() } };

    await db.n8nExecution.update({
      where: { id: execution.id },
      data: {
        status: "SUCCESS",
        finishedAt: new Date(),
        outputData: mockOutput,
      },
    });

    return {
      executionId: execution.id,
      workflowId,
      status: "SUCCESS",
      startedAt: execution.startedAt?.toISOString(),
      finishedAt: new Date().toISOString(),
      outputData: mockOutput,
      error: null,
    };
  }
}

const getExecutionStatusInputSchema = {
  type: "object",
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
      type: "object",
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

  protected async run(input: any, context: ToolExecutionContext): Promise<any> {
    const { integrationId, executionId } = input;
    
    const execution = await db.n8nExecution.findFirst({
      where: { id: executionId, integrationId, workspaceId: context.workspaceId },
      include: { workflow: true },
    });

    if (!execution) {
      throw new Error(`Execution not found: ${executionId}`);
    }

    return {
      executionId: execution.id,
      workflowId: execution.workflowId,
      status: execution.status,
      startedAt: execution.startedAt?.toISOString(),
      finishedAt: execution.finishedAt?.toISOString(),
      inputData: execution.inputData,
      outputData: execution.outputData,
      error: execution.error,
      nodesExecuted: execution.nodesExecuted || 0,
      durationMs: execution.finishedAt && execution.startedAt 
        ? execution.finishedAt.getTime() - execution.startedAt.getTime() 
        : 0,
    };
  }
}

export function registerN8nTools(registry: any) {
  registry.register(new DiscoverN8nWorkflowsTool());
  registry.register(new TriggerN8nWorkflowTool());
  registry.register(new GetN8nExecutionStatusTool());
}
