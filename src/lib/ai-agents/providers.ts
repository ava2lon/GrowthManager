import "server-only";

export type ModelProvider = "OPENAI" | "ANTHROPIC" | "GEMINI" | "GROQ" | "OPENROUTER" | "CUSTOM";

export interface ModelCapabilities {
  maxContextTokens: number;
  maxOutputTokens: number;
  supportsTools: boolean;
  supportsStreaming: boolean;
  supportsStructuredOutput: boolean;
  supportsVision: boolean;
  inputCostPer1kTokens: number;
  outputCostPer1kTokens: number;
}

export interface ModelDefinition {
  id: string;
  name: string;
  provider: ModelProvider;
  capabilities: ModelCapabilities;
  aliases?: string[];
}

export interface ProviderConfig {
  apiKey: string;
  baseUrl?: string;
  organizationId?: string;
  projectId?: string;
  location?: string;
}

export interface ProviderToolCall {
  id: string;
  type: "function";
  function: {name: string; arguments: string};
}

export interface ProviderToolDefinition {
  type: "function";
  function: {name: string; description: string; parameters: Record<string, unknown>};
}

interface AnthropicTextBlock {type: "text"; text: string}
interface AnthropicToolUseBlock {type: "tool_use"; id: string; name: string; input: unknown}
type AnthropicContentBlock = AnthropicTextBlock | AnthropicToolUseBlock;
interface AnthropicMessageResponse {content: AnthropicContentBlock[]; usage: {input_tokens: number; output_tokens: number}; stop_reason: string; model: string}
interface AnthropicStreamEvent {type: string; delta?: {type?: string; text?: string; partial_json?: string}; content_block?: {type?: string; id?: string; name?: string}}

export interface ProviderRequest {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant" | "tool"; content: string; toolCalls?: ProviderToolCall[]; toolCallId?: string }>;
  tools?: ProviderToolDefinition[];
  toolChoice?: "auto" | "none" | "required" | { type: "function"; function: { name: string } };
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  responseFormat?: { type: "json_object" | "text" };
  stream?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ProviderResponse {
  content: string;
  toolCalls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason: "stop" | "length" | "tool_calls" | "content_filter" | "error";
  model: string;
  provider: ModelProvider;
}

export interface StreamChunk {
  content?: string;
  toolCalls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason?: "stop" | "length" | "tool_calls" | "content_filter" | "error";
}

export type ProviderStreamHandler = (chunk: StreamChunk) => void | Promise<void>;

export abstract class BaseModelProvider {
  protected config: ProviderConfig;
  protected model: string;

  constructor(config: ProviderConfig, model: string) {
    this.config = config;
    this.model = model;
  }

  abstract getProviderName(): ModelProvider;
  abstract getModelCapabilities(): ModelCapabilities;
  abstract execute(request: ProviderRequest): Promise<ProviderResponse>;
  abstract executeStream(request: ProviderRequest, onChunk: ProviderStreamHandler): Promise<void>;

  protected async fetchWithTimeout(
    url: string,
    options: RequestInit,
    timeoutMs: number = 60000
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  public calculateCost(usage: { promptTokens: number; completionTokens: number }, capabilities: ModelCapabilities): number {
    return (
      (usage.promptTokens / 1000) * capabilities.inputCostPer1kTokens +
      (usage.completionTokens / 1000) * capabilities.outputCostPer1kTokens
    );
  }
}

export class OpenAIProvider extends BaseModelProvider {
  getProviderName(): ModelProvider {
    return "OPENAI";
  }

  getModelCapabilities(): ModelCapabilities {
    const modelCaps: Record<string, ModelCapabilities> = {
      "gpt-4o": { maxContextTokens: 128000, maxOutputTokens: 16384, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: true, inputCostPer1kTokens: 0.005, outputCostPer1kTokens: 0.015 },
      "gpt-4o-mini": { maxContextTokens: 128000, maxOutputTokens: 16384, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: true, inputCostPer1kTokens: 0.00015, outputCostPer1kTokens: 0.0006 },
      "gpt-4-turbo": { maxContextTokens: 128000, maxOutputTokens: 4096, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: true, inputCostPer1kTokens: 0.01, outputCostPer1kTokens: 0.03 },
      "gpt-3.5-turbo": { maxContextTokens: 16385, maxOutputTokens: 4096, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: false, inputCostPer1kTokens: 0.0005, outputCostPer1kTokens: 0.0015 },
      "o1-preview": { maxContextTokens: 128000, maxOutputTokens: 32768, supportsTools: false, supportsStreaming: false, supportsStructuredOutput: false, supportsVision: false, inputCostPer1kTokens: 0.015, outputCostPer1kTokens: 0.06 },
      "o1-mini": { maxContextTokens: 128000, maxOutputTokens: 65536, supportsTools: false, supportsStreaming: false, supportsStructuredOutput: false, supportsVision: false, inputCostPer1kTokens: 0.003, outputCostPer1kTokens: 0.012 },
    };
    return modelCaps[this.model] || modelCaps["gpt-4o-mini"];
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const baseUrl = this.config.baseUrl || "https://api.openai.com/v1";
    const response = await this.fetchWithTimeout(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
        ...(this.config.organizationId ? { "OpenAI-Organization": this.config.organizationId } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        tools: request.tools,
        tool_choice: request.toolChoice,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        response_format: request.responseFormat,
        stream: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`OpenAI API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const choice = data.choices[0];
    const usage = data.usage;

    return {
      content: choice.message.content || "",
      toolCalls: choice.message.tool_calls,
      usage: {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      },
      finishReason: choice.finish_reason,
      model: data.model,
      provider: "OPENAI",
    };
  }

  async executeStream(request: ProviderRequest, onChunk: ProviderStreamHandler): Promise<void> {
    const baseUrl = this.config.baseUrl || "https://api.openai.com/v1";
    const response = await this.fetchWithTimeout(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
        ...(this.config.organizationId ? { "OpenAI-Organization": this.config.organizationId } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        tools: request.tools,
        tool_choice: request.toolChoice,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        response_format: request.responseFormat,
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`OpenAI API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6).trim();
          if (data === "[DONE]") return;
          try {
            const parsed = JSON.parse(data) as AnthropicStreamEvent;
            const delta = parsed.choices[0]?.delta;
            if (delta?.content) {
              await onChunk({ content: delta.content });
            }
            if (delta?.tool_calls) {
              await onChunk({ toolCalls: delta.tool_calls });
            }
            if (parsed.choices[0]?.finish_reason) {
              await onChunk({ finishReason: parsed.choices[0].finish_reason });
            }
            if (parsed.usage) {
              await onChunk({
                usage: {
                  promptTokens: parsed.usage.prompt_tokens,
                  completionTokens: parsed.usage.completion_tokens,
                  totalTokens: parsed.usage.total_tokens,
                },
              });
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  }
}

export class AnthropicProvider extends BaseModelProvider {
  getProviderName(): ModelProvider {
    return "ANTHROPIC";
  }

  getModelCapabilities(): ModelCapabilities {
    const modelCaps: Record<string, ModelCapabilities> = {
      "claude-3-5-sonnet-20241022": { maxContextTokens: 200000, maxOutputTokens: 8192, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: false, supportsVision: true, inputCostPer1kTokens: 0.003, outputCostPer1kTokens: 0.015 },
      "claude-3-5-haiku-20241022": { maxContextTokens: 200000, maxOutputTokens: 8192, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: false, supportsVision: true, inputCostPer1kTokens: 0.0008, outputCostPer1kTokens: 0.004 },
      "claude-3-opus-20240229": { maxContextTokens: 200000, maxOutputTokens: 4096, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: false, supportsVision: true, inputCostPer1kTokens: 0.015, outputCostPer1kTokens: 0.075 },
      "claude-3-sonnet-20240229": { maxContextTokens: 200000, maxOutputTokens: 4096, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: false, supportsVision: true, inputCostPer1kTokens: 0.003, outputCostPer1kTokens: 0.015 },
      "claude-3-haiku-20240307": { maxContextTokens: 200000, maxOutputTokens: 4096, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: false, supportsVision: true, inputCostPer1kTokens: 0.00025, outputCostPer1kTokens: 0.00125 },
    };
    return modelCaps[this.model] || modelCaps["claude-3-5-haiku-20241022"];
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const systemMessage = request.messages.find(m => m.role === "system")?.content || "";
    const messages = request.messages.filter(m => m.role !== "system");

    const response = await this.fetchWithTimeout("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.config.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        system: systemMessage,
        messages: messages,
        tools: request.tools,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens || 4096,
        top_p: request.topP,
        stream: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Anthropic API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const data = await response.json() as AnthropicMessageResponse;
    const content = data.content.filter((block): block is AnthropicTextBlock => block.type === "text").map((block) => block.text).join("");
    const toolCalls: NonNullable<ProviderResponse["toolCalls"]> = data.content.filter((block): block is AnthropicToolUseBlock => block.type === "tool_use").map((block) => ({
      id: block.id,
      type: "function" as const,
      function: { name: block.name, arguments: JSON.stringify(block.input) },
    }));

    return {
      content,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage: {
        promptTokens: data.usage.input_tokens,
        completionTokens: data.usage.output_tokens,
        totalTokens: data.usage.input_tokens + data.usage.output_tokens,
      },
      finishReason: data.stop_reason === "end_turn" ? "stop" : data.stop_reason === "max_tokens" ? "length" : "tool_calls",
      model: data.model,
      provider: "ANTHROPIC",
    };
  }

  async executeStream(request: ProviderRequest, onChunk: ProviderStreamHandler): Promise<void> {
    const systemMessage = request.messages.find(m => m.role === "system")?.content || "";
    const messages = request.messages.filter(m => m.role !== "system");

    const response = await this.fetchWithTimeout("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.config.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        system: systemMessage,
        messages: messages,
        tools: request.tools,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens || 4096,
        top_p: request.topP,
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Anthropic API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let buffer = "";
    let accumulatedContent = "";
    const toolCalls: NonNullable<ProviderResponse["toolCalls"]> = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("event: ")) continue;
        if (line.startsWith("data: ")) {
          const data = line.slice(6).trim();
          if (!data) continue;
          try {
            const parsed = JSON.parse(data);
            if (parsed.type === "content_block_delta" && parsed.delta.type === "text_delta") {
              accumulatedContent += parsed.delta.text;
              await onChunk({ content: parsed.delta.text });
            } else if (parsed.type === "content_block_start" && parsed.content_block.type === "tool_use") {
              toolCalls.push({
                id: parsed.content_block.id,
                type: "function",
                function: { name: parsed.content_block.name, arguments: "" },
              });
            } else if (parsed.type === "content_block_delta" && parsed.delta.type === "input_json_delta") {
              if (toolCalls.length > 0) {
                toolCalls[toolCalls.length - 1].function.arguments += parsed.delta.partial_json;
              }
            } else if (parsed.type === "message_delta" && parsed.delta.stop_reason) {
              await onChunk({
                finishReason: parsed.delta.stop_reason === "end_turn" ? "stop" :
                             parsed.delta.stop_reason === "max_tokens" ? "length" : "tool_calls",
              });
            } else if (parsed.type === "message_delta" && parsed.usage) {
              await onChunk({
                usage: {
                  promptTokens: parsed.usage.input_tokens,
                  completionTokens: parsed.usage.output_tokens,
                  totalTokens: parsed.usage.input_tokens + parsed.usage.output_tokens,
                },
              });
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }

    if (toolCalls.length > 0) {
      await onChunk({ toolCalls });
    }
  }
}

export class GroqProvider extends BaseModelProvider {
  getProviderName(): ModelProvider {
    return "GROQ";
  }

  getModelCapabilities(): ModelCapabilities {
    const modelCaps: Record<string, ModelCapabilities> = {
      "llama-3.3-70b-versatile": { maxContextTokens: 131072, maxOutputTokens: 8192, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: false, inputCostPer1kTokens: 0.00059, outputCostPer1kTokens: 0.00079 },
      "llama-3.1-8b-instant": { maxContextTokens: 131072, maxOutputTokens: 8192, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: false, inputCostPer1kTokens: 0.00005, outputCostPer1kTokens: 0.00008 },
      "mixtral-8x7b-32768": { maxContextTokens: 32768, maxOutputTokens: 8192, supportsTools: true, supportsStreaming: true, supportsStructuredOutput: true, supportsVision: false, inputCostPer1kTokens: 0.00024, outputCostPer1kTokens: 0.00024 },
      "gemma2-9b-it": { maxContextTokens: 8192, maxOutputTokens: 8192, supportsTools: false, supportsStreaming: true, supportsStructuredOutput: false, supportsVision: false, inputCostPer1kTokens: 0.0002, outputCostPer1kTokens: 0.0002 },
    };
    return modelCaps[this.model] || modelCaps["llama-3.3-70b-versatile"];
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const response = await this.fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        tools: request.tools,
        tool_choice: request.toolChoice,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        response_format: request.responseFormat,
        stream: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Groq API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const choice = data.choices[0];
    const usage = data.usage;

    return {
      content: choice.message.content || "",
      toolCalls: choice.message.tool_calls,
      usage: {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      },
      finishReason: choice.finish_reason,
      model: data.model,
      provider: "GROQ",
    };
  }

  async executeStream(request: ProviderRequest, onChunk: ProviderStreamHandler): Promise<void> {
    const response = await this.fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        tools: request.tools,
        tool_choice: request.toolChoice,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        response_format: request.responseFormat,
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Groq API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6).trim();
          if (data === "[DONE]") return;
          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices[0]?.delta;
            if (delta?.content) {
              await onChunk({ content: delta.content });
            }
            if (delta?.tool_calls) {
              await onChunk({ toolCalls: delta.tool_calls });
            }
            if (parsed.choices[0]?.finish_reason) {
              await onChunk({ finishReason: parsed.choices[0].finish_reason });
            }
            if (parsed.usage) {
              await onChunk({
                usage: {
                  promptTokens: parsed.usage.prompt_tokens,
                  completionTokens: parsed.usage.completion_tokens,
                  totalTokens: parsed.usage.total_tokens,
                },
              });
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  }
}

export class OpenRouterProvider extends BaseModelProvider {
  getProviderName(): ModelProvider {
    return "OPENROUTER";
  }

  getModelCapabilities(): ModelCapabilities {
    return {
      maxContextTokens: 128000,
      maxOutputTokens: 4096,
      supportsTools: true,
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsVision: true,
      inputCostPer1kTokens: 0.001,
      outputCostPer1kTokens: 0.003,
    };
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    const response = await this.fetchWithTimeout("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://growthmanager.app",
        "X-Title": "GrowthManager",
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        tools: request.tools,
        tool_choice: request.toolChoice,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        response_format: request.responseFormat,
        stream: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`OpenRouter API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const choice = data.choices[0];
    const usage = data.usage;

    return {
      content: choice.message.content || "",
      toolCalls: choice.message.tool_calls,
      usage: {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      },
      finishReason: choice.finish_reason,
      model: data.model,
      provider: "OPENROUTER",
    };
  }

  async executeStream(request: ProviderRequest, onChunk: ProviderStreamHandler): Promise<void> {
    const response = await this.fetchWithTimeout("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://growthmanager.app",
        "X-Title": "GrowthManager",
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        tools: request.tools,
        tool_choice: request.toolChoice,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        response_format: request.responseFormat,
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`OpenRouter API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6).trim();
          if (data === "[DONE]") return;
          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices[0]?.delta;
            if (delta?.content) {
              await onChunk({ content: delta.content });
            }
            if (delta?.tool_calls) {
              await onChunk({ toolCalls: delta.tool_calls });
            }
            if (parsed.choices[0]?.finish_reason) {
              await onChunk({ finishReason: parsed.choices[0].finish_reason });
            }
            if (parsed.usage) {
              await onChunk({
                usage: {
                  promptTokens: parsed.usage.prompt_tokens,
                  completionTokens: parsed.usage.completion_tokens,
                  totalTokens: parsed.usage.total_tokens,
                },
              });
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  }
}

export class CustomProvider extends BaseModelProvider {
  getProviderName(): ModelProvider {
    return "CUSTOM";
  }

  getModelCapabilities(): ModelCapabilities {
    return {
      maxContextTokens: 32768,
      maxOutputTokens: 4096,
      supportsTools: false,
      supportsStreaming: false,
      supportsStructuredOutput: false,
      supportsVision: false,
      inputCostPer1kTokens: 0,
      outputCostPer1kTokens: 0,
    };
  }

  async execute(request: ProviderRequest): Promise<ProviderResponse> {
    if (!this.config.baseUrl) throw new Error("Custom provider requires baseUrl");
    const response = await this.fetchWithTimeout(`${this.config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: request.messages,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
        top_p: request.topP,
        stream: false,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Custom provider API error: ${response.status} ${JSON.stringify(error)}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];
    const usage = data.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

    return {
      content: choice?.message?.content || "",
      usage: {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      },
      finishReason: choice?.finish_reason || "stop",
      model: this.model,
      provider: "CUSTOM",
    };
  }

  async executeStream(request: ProviderRequest, onChunk: ProviderStreamHandler): Promise<void> {
    throw new Error("Streaming not supported for custom provider");
  }
}

export function createProvider(provider: ModelProvider, config: ProviderConfig, model: string): BaseModelProvider {
  switch (provider) {
    case "OPENAI":
      return new OpenAIProvider(config, model);
    case "ANTHROPIC":
      return new AnthropicProvider(config, model);
    case "GROQ":
      return new GroqProvider(config, model);
    case "OPENROUTER":
      return new OpenRouterProvider(config, model);
    case "CUSTOM":
      return new CustomProvider(config, model);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}

export const MODEL_REGISTRY: ModelDefinition[] = [
  { id: "gpt-4o", name: "GPT-4o", provider: "OPENAI", capabilities: new OpenAIProvider({ apiKey: "" }, "gpt-4o").getModelCapabilities() },
  { id: "gpt-4o-mini", name: "GPT-4o Mini", provider: "OPENAI", capabilities: new OpenAIProvider({ apiKey: "" }, "gpt-4o-mini").getModelCapabilities() },
  { id: "gpt-4-turbo", name: "GPT-4 Turbo", provider: "OPENAI", capabilities: new OpenAIProvider({ apiKey: "" }, "gpt-4-turbo").getModelCapabilities() },
  { id: "gpt-3.5-turbo", name: "GPT-3.5 Turbo", provider: "OPENAI", capabilities: new OpenAIProvider({ apiKey: "" }, "gpt-3.5-turbo").getModelCapabilities() },
  { id: "o1-preview", name: "o1 Preview", provider: "OPENAI", capabilities: new OpenAIProvider({ apiKey: "" }, "o1-preview").getModelCapabilities() },
  { id: "o1-mini", name: "o1 Mini", provider: "OPENAI", capabilities: new OpenAIProvider({ apiKey: "" }, "o1-mini").getModelCapabilities() },
  { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", provider: "ANTHROPIC", capabilities: new AnthropicProvider({ apiKey: "" }, "claude-3-5-sonnet-20241022").getModelCapabilities() },
  { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", provider: "ANTHROPIC", capabilities: new AnthropicProvider({ apiKey: "" }, "claude-3-5-haiku-20241022").getModelCapabilities() },
  { id: "claude-3-opus-20240229", name: "Claude 3 Opus", provider: "ANTHROPIC", capabilities: new AnthropicProvider({ apiKey: "" }, "claude-3-opus-20240229").getModelCapabilities() },
  { id: "claude-3-sonnet-20240229", name: "Claude 3 Sonnet", provider: "ANTHROPIC", capabilities: new AnthropicProvider({ apiKey: "" }, "claude-3-sonnet-20240229").getModelCapabilities() },
  { id: "claude-3-haiku-20240307", name: "Claude 3 Haiku", provider: "ANTHROPIC", capabilities: new AnthropicProvider({ apiKey: "" }, "claude-3-haiku-20240307").getModelCapabilities() },
  { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B", provider: "GROQ", capabilities: new GroqProvider({ apiKey: "" }, "llama-3.3-70b-versatile").getModelCapabilities() },
  { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B Instant", provider: "GROQ", capabilities: new GroqProvider({ apiKey: "" }, "llama-3.1-8b-instant").getModelCapabilities() },
  { id: "mixtral-8x7b-32768", name: "Mixtral 8x7B", provider: "GROQ", capabilities: new GroqProvider({ apiKey: "" }, "mixtral-8x7b-32768").getModelCapabilities() },
  { id: "gemma2-9b-it", name: "Gemma 2 9B", provider: "GROQ", capabilities: new GroqProvider({ apiKey: "" }, "gemma2-9b-it").getModelCapabilities() },
];

export function getModelDefinition(modelId: string): ModelDefinition | undefined {
  return MODEL_REGISTRY.find(m => m.id === modelId || m.aliases?.includes(modelId));
}

export function getModelsByProvider(provider: ModelProvider): ModelDefinition[] {
  return MODEL_REGISTRY.filter(m => m.provider === provider);
}
