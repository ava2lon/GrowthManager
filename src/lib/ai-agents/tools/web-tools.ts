import "server-only";
import { BaseTool, InferJsonSchema, ToolExecutionContext, ToolRegistry } from "../tools";
import { z } from "zod";

const fetchUrlInputSchema = {
  type: "object" as const,
  properties: {
    url: { type: "string", format: "uri" },
    method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"], default: "GET" },
    headers: { type: "object" },
    body: { type: "object" },
    timeout: { type: "number", minimum: 1000, maximum: 60000, default: 30000 },
    followRedirects: { type: "boolean", default: true },
  },
  required: ["url"],
  additionalProperties: false,
} as const;

const fetchUrlRuntimeSchema = z.object({url: z.string().url(), method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"), headers: z.record(z.string(), z.string()).default({}), body: z.unknown().optional(), timeout: z.number().int().min(1000).max(60000).default(30000), followRedirects: z.boolean().default(true)}).strict();

export class FetchUrlTool extends BaseTool<InferJsonSchema<typeof fetchUrlInputSchema>> {
  readonly definition = {
    name: "web.fetch",
    displayName: "Fetch URL",
    description: "Fetch content from a URL with optional headers and body",
    category: "WEB" as const,
    inputSchema: fetchUrlInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        status: { type: "number" },
        statusText: { type: "string" },
        headers: { type: "object" },
        body: { type: "string" },
        url: { type: "string" },
        redirected: { type: "boolean" },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["web.fetch"],
    sensitiveAction: false,
    idempotent: true,
    handler: "web.fetch",
    handlerConfig: {},
    tags: ["web", "fetch", "http"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof fetchUrlInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { url, method = "GET", headers = {}, body, timeout = 30000, followRedirects = true } = input;
    
    // SSRF protection - block private IPs and localhost
    const parsedUrl = new URL(url);
    const hostname = parsedUrl.hostname;
    
    const blockedHosts = ["localhost", "127.0.0.1", "0.0.0.0", "::1"];
    const blockedPatterns = [
      /^10\./,           // 10.0.0.0/8
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./,  // 172.16.0.0/12
      /^192\.168\./,     // 192.168.0.0/16
      /^169\.254\./,     // 169.254.0.0/16 (link-local)
      /^::1$/,           // IPv6 localhost
      /^fe80::/,         // IPv6 link-local
      /^fc00::/,         // IPv6 unique local
    ];
    
    if (blockedHosts.includes(hostname) || blockedPatterns.some(p => p.test(hostname))) {
      throw new Error(`Access to ${hostname} is blocked for security reasons`);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          "User-Agent": "GrowthManager-Agent/1.0",
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: followRedirects ? "follow" : "manual",
        signal: controller.signal,
      });

      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      const responseBody = await response.text();

      return {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        body: responseBody,
        url: response.url,
        redirected: response.redirected,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

const searchWebInputSchema = {
  type: "object" as const,
  properties: {
    query: { type: "string" },
    engine: { type: "string", enum: ["google", "bing", "duckduckgo"], default: "google" },
    maxResults: { type: "number", minimum: 1, maximum: 50, default: 10 },
    safeSearch: { type: "boolean", default: true },
  },
  required: ["query"],
  additionalProperties: false,
} as const;

const searchWebRuntimeSchema = z.object({query: z.string().min(1), engine: z.enum(["google", "bing", "duckduckgo"]).default("google"), maxResults: z.number().int().min(1).max(50).default(10), safeSearch: z.boolean().default(true)}).strict();

export class SearchWebTool extends BaseTool<InferJsonSchema<typeof searchWebInputSchema>> {
  readonly definition = {
    name: "web.search",
    displayName: "Search Web",
    description: "Search the web for information",
    category: "WEB" as const,
    inputSchema: searchWebInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        results: {
          type: "array",
          items: {
            type: "object" as const,
            properties: {
              title: { type: "string" },
              url: { type: "string" },
              snippet: { type: "string" },
              source: { type: "string" },
            },
          },
        },
        query: { type: "string" },
        totalResults: { type: "number" },
      },
    },
    timeoutSeconds: 30,
    maxRetries: 2,
    rateLimitPerMinute: 20,
    requiresApproval: false,
    requiredPermissions: ["web.search"],
    sensitiveAction: false,
    idempotent: true,
    handler: "web.search",
    handlerConfig: {},
    tags: ["web", "search", "query"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof searchWebInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { query, engine = "google", maxResults = 10, safeSearch = true } = input;
    
    // In a real implementation, this would use a search API
    // For now, we'll return a placeholder response
    return {
      results: [
        {
          title: `Search results for: ${query}`,
          url: `https://www.${engine}.com/search?q=${encodeURIComponent(query)}`,
          snippet: `This is a placeholder for search results from ${engine}. In production, this would return actual search results.`,
          source: engine,
        },
      ],
      query,
      totalResults: 1,
    };
  }
}

export function registerWebTools(registry: ToolRegistry) {
  registry.register(new FetchUrlTool());
  registry.register(new SearchWebTool());
}
