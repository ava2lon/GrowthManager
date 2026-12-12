import "server-only";
import { db } from "@/lib/db";
import { createProvider, BaseModelProvider, ProviderRequest, ProviderResponse, StreamChunk } from "../providers";
import type { ModelProvider, ProviderToolCall } from "../providers";
import { getTool, getToolDefinitions, ToolExecutionContext } from "../tools";
import { v4 as uuidv4 } from "uuid";

function isModelProvider(value: string): value is ModelProvider {
  return ["OPENAI", "ANTHROPIC", "GEMINI", "GROQ", "OPENROUTER", "CUSTOM"].includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProviderToolCall(value: unknown): value is ProviderToolCall {
  if (!isRecord(value) || value.type !== "function" || typeof value.id !== "string" || !isRecord(value.function)) return false;
  return typeof value.function.name === "string" && typeof value.function.arguments === "string";
}
export interface ExecutionContext {
  workspaceId: string;
  agentId: string;
  executionId: string;
  userId: string;
  agentVersion: number;
  modelProvider: string;
  modelName: string;
  modelSettings: Record<string, unknown>;
  input: Record<string, unknown>;
  maxSteps: number;
  maxDurationSeconds: number;
  maxTokensPerExecution: number;
  maxToolCallsPerExecution: number;
  requireApprovalFor: string[];
  canDelegate: boolean;
  maxDelegationDepth: number;
  delegationDepth: number;
}

export interface StepResult {
  stepNumber: number;
  type: "MODEL_CALL" | "TOOL_CALL" | "APPROVAL_GATE" | "CONDITION" | "DELEGATION" | "HUMAN_INPUT" | "WAIT";
  name: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "SKIPPED" | "CANCELLED";
  input: unknown;
  output?: unknown;
  error?: string;
  errorCode?: string;
  durationMs?: number;
  tokens?: { prompt: number; completion: number; total: number };
  cost?: number;
}

export interface ExecutionResult {
  success: boolean;
  output?: unknown;
  finalOutput?: unknown;
  steps: StepResult[];
  totalTokens: { prompt: number; completion: number; total: number };
  totalCost: number;
  durationMs: number;
  error?: string;
  errorCode?: string;
}

export class AgentExecutionEngine {
  private context: ExecutionContext;
  private provider: BaseModelProvider;
  private steps: StepResult[] = [];
  private totalTokens = { prompt: 0, completion: 0, total: 0 };
  private totalCost = 0;
  private startTime: number;
  private cancelled = false;
  private toolCallCount = 0;

  constructor(context: ExecutionContext) {
    this.context = context;
    this.startTime = Date.now();
    
    // Initialize the model provider
    const providerConfig = this.getProviderConfig();
    if (!isModelProvider(context.modelProvider)) throw new Error(`Unsupported model provider: ${context.modelProvider}`);
    this.provider = createProvider(
      context.modelProvider,
      providerConfig,
      context.modelName
    );
  }

  private getProviderConfig() {
    // In a real implementation, this would fetch from secure storage
    // For now, use environment variables
    const provider = this.context.modelProvider;
    const envKey = `${provider}_API_KEY`.toUpperCase();
    return {
      apiKey: process.env[envKey] || "",
      baseUrl: process.env[`${provider}_BASE_URL`],
      organizationId: process.env[`${provider}_ORG_ID`],
    };
  }

  async execute(): Promise<ExecutionResult> {
    try {
      // Build the initial messages
      const messages = this.buildInitialMessages();
      
      let currentStep = 0;
      let shouldContinue = true;

      while (shouldContinue && currentStep < this.context.maxSteps && !this.cancelled) {
        currentStep++;
        
        // Check time limit
        if (Date.now() - this.startTime > this.context.maxDurationSeconds * 1000) {
          throw new Error("Execution timeout exceeded");
        }

        // Check token limit
        if (this.totalTokens.total >= this.context.maxTokensPerExecution) {
          throw new Error("Token limit exceeded");
        }

        // Check tool call limit
        if (this.toolCallCount >= this.context.maxToolCallsPerExecution) {
          throw new Error("Tool call limit exceeded");
        }

        // Execute model call
        const modelStep = await this.executeModelCall(messages, currentStep);
        this.steps.push(modelStep);
        this.updateTokenUsage(modelStep);

        if (modelStep.status === "FAILED") {
          return this.buildResult(false, modelStep.error);
        }

        // Check if model wants to call tools
        const modelOutput = isRecord(modelStep.output) ? modelStep.output : undefined;
        const toolCalls = Array.isArray(modelOutput?.toolCalls) ? modelOutput.toolCalls.filter(isProviderToolCall) : [];
        if (toolCalls.length > 0) {
          for (const toolCall of toolCalls) {
            this.toolCallCount++;
            
            const toolStep = await this.executeToolCall(toolCall, currentStep);
            this.steps.push(toolStep);
            
            if (toolStep.status === "FAILED" && !toolStep.output) {
              // Add tool result to messages for model to handle error
              messages.push({
                role: "tool",
                content: JSON.stringify({ error: toolStep.error }),
                toolCallId: toolCall.id,
              });
            } else {
              messages.push({
                role: "tool",
                content: JSON.stringify(toolStep.output),
                toolCallId: toolCall.id,
              });
            }
          }
          continue;
        }

        // Check if model is done
        if (modelOutput?.finishReason === "stop") {
          shouldContinue = false;
        }
      }

      const finalOutput = this.steps[this.steps.length - 1]?.output;
      
      return this.buildResult(true, undefined, finalOutput);
    } catch (error) {
      return this.buildResult(false, error instanceof Error ? error.message : "Unknown error");
    }
  }

  private buildInitialMessages(): ProviderRequest["messages"] {
    const systemPrompt = this.buildSystemPrompt();
    const userPrompt = JSON.stringify(this.context.input);
    
    return [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];
  }

  private buildSystemPrompt(): string {
    const tools = getToolDefinitions()
      .filter(t => this.isToolEnabled(t.name))
      .map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      }));

    return `You are an AI agent executing tasks for GrowthManager. You have access to the following tools:

${JSON.stringify(tools, null, 2)}

When you need to use a tool, respond with a tool call. The available tools are listed above.
Always think step by step and use tools when necessary to complete the task.
If a tool requires approval, the system will handle the approval process automatically.
Your final response should be a JSON object with the result of the task.`;
  }

  private isToolEnabled(toolName: string): boolean {
    const enabledTools = this.context.input.enabledTools;
    return Array.isArray(enabledTools) && enabledTools.some((tool) => tool === toolName);
  }

  private async executeModelCall(messages: ProviderRequest["messages"], stepNumber: number): Promise<StepResult> {
    const startTime = Date.now();
    
    try {
      const request: ProviderRequest = {
        model: this.context.modelName,
        messages,
        tools: this.getAvailableTools(),
        toolChoice: "auto",
        temperature: typeof this.context.modelSettings.temperature === "number" ? this.context.modelSettings.temperature : 0.7,
        maxTokens: typeof this.context.modelSettings.maxTokens === "number" ? this.context.modelSettings.maxTokens : undefined,
        topP: typeof this.context.modelSettings.topP === "number" ? this.context.modelSettings.topP : undefined,
        responseFormat: this.context.modelSettings?.responseFormat ? { type: "json_object" } : undefined,
      };

      const response = await this.provider.execute(request);
      
      return {
        stepNumber,
        type: "MODEL_CALL",
        name: `Model Call (${this.context.modelProvider})`,
        status: "SUCCEEDED",
        input: { messagesCount: messages.length },
        output: {
          content: response.content,
          toolCalls: response.toolCalls,
          finishReason: response.finishReason,
        },
        durationMs: Date.now() - startTime,
        tokens: {
          prompt: response.usage.promptTokens,
          completion: response.usage.completionTokens,
          total: response.usage.totalTokens,
        },
        cost: this.provider.calculateCost(response.usage, this.provider.getModelCapabilities()),
      };
    } catch (error) {
      return {
        stepNumber,
        type: "MODEL_CALL",
        name: `Model Call (${this.context.modelProvider})`,
        status: "FAILED",
        input: { messagesCount: messages.length },
        error: error instanceof Error ? error.message : "Model call failed",
        errorCode: "MODEL_CALL_FAILED",
        durationMs: Date.now() - startTime,
      };
    }
  }

  private getAvailableTools(): ProviderRequest["tools"] {
    const configuredTools = this.context.input.enabledTools;
    const enabledTools = Array.isArray(configuredTools) ? configuredTools.filter((name): name is string => typeof name === "string") : [];
    return getToolDefinitions()
      .filter(t => enabledTools.includes(t.name))
      .map(t => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: { ...t.inputSchema },
        },
      }));
  }

  private async executeToolCall(toolCall: ProviderToolCall, stepNumber: number): Promise<StepResult> {
    const startTime = Date.now();
    const toolName = toolCall.function.name;
    
    try {
      const tool = getTool(toolName);
      if (!tool) {
        throw new Error(`Tool not found: ${toolName}`);
      }

      const toolDef = tool.definition;
      
      // Check if approval is required
      if (toolDef.requiresApproval || this.context.requireApprovalFor.includes(toolName)) {
        // In a real implementation, this would create an approval request
        // For now, we'll simulate approval
        return {
          stepNumber: stepNumber + 0.1,
          type: "APPROVAL_GATE",
          name: `Approval Required: ${toolDef.displayName}`,
          status: "PENDING",
          input: JSON.parse(toolCall.function.arguments) as unknown,
          output: { approvalRequired: true, toolName },
          durationMs: Date.now() - startTime,
        };
      }

      // Execute the tool
      const toolContext: ToolExecutionContext = {
        workspaceId: this.context.workspaceId,
        agentId: this.context.agentId,
        executionId: this.context.executionId,
        userId: this.context.userId,
        agentVersion: this.context.agentVersion,
        toolPermissions: isRecord(this.context.input.toolPermissions) ? this.context.input.toolPermissions : {},
      };

      const args: unknown = JSON.parse(toolCall.function.arguments);
      const result = await tool.execute(args, toolContext);

      return {
        stepNumber: stepNumber + 0.1,
        type: "TOOL_CALL",
        name: toolDef.displayName,
        status: result.success ? "SUCCEEDED" : "FAILED",
        input: args,
        output: result.output,
        error: result.error,
        errorCode: result.errorCode,
        durationMs: result.durationMs,
      };
    } catch (error) {
      return {
        stepNumber: stepNumber + 0.1,
        type: "TOOL_CALL",
        name: toolName,
        status: "FAILED",
        input: JSON.parse(toolCall.function.arguments),
        error: error instanceof Error ? error.message : "Tool execution failed",
        errorCode: "TOOL_EXECUTION_FAILED",
        durationMs: Date.now() - startTime,
      };
    }
  }

  private updateTokenUsage(step: StepResult): void {
    if (step.tokens) {
      this.totalTokens.prompt += step.tokens.prompt;
      this.totalTokens.completion += step.tokens.completion;
      this.totalTokens.total += step.tokens.total;
    }
    if (step.cost) {
      this.totalCost += step.cost;
    }
  }

  private buildResult(success: boolean, error?: string, finalOutput?: unknown): ExecutionResult {
    return {
      success,
      output: finalOutput,
      finalOutput,
      steps: this.steps,
      totalTokens: this.totalTokens,
      totalCost: this.totalCost,
      durationMs: Date.now() - this.startTime,
      error,
      errorCode: error ? "EXECUTION_FAILED" : undefined,
    };
  }

  cancel(): void {
    this.cancelled = true;
  }
}

export async function executeAgent(
  context: ExecutionContext
): Promise<ExecutionResult> {
  const engine = new AgentExecutionEngine(context);
  return engine.execute();
}
