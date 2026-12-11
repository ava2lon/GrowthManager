import "server-only";
import { toolRegistry, getToolRegistry } from "../tools";
import { registerCRMTools } from "./crm-tools";
import { registerEmailTools } from "./email-tools";
import { registerSocialTools } from "./social-tools";
import { registerAnalyticsTools } from "./analytics-tools";
import { registerSEOTools } from "./seo-tools";
import { registerN8nTools } from "./n8n-tools";
import { registerBillingTools } from "./billing-tools";
import { registerKnowledgeTools } from "./knowledge-tools";
import { registerMemoryTools } from "./memory-tools";
import { registerWebTools } from "./web-tools";

let initialized = false;

export function initializeTools(): void {
  if (initialized) return;
  
  registerCRMTools(toolRegistry);
  registerEmailTools(toolRegistry);
  registerSocialTools(toolRegistry);
  registerAnalyticsTools(toolRegistry);
  registerSEOTools(toolRegistry);
  registerN8nTools(toolRegistry);
  registerBillingTools(toolRegistry);
  registerKnowledgeTools(toolRegistry);
  registerMemoryTools(toolRegistry);
  registerWebTools(toolRegistry);
  
  initialized = true;
}

export function getToolDefinitions() {
  initializeTools();
  return toolRegistry.getDefinitions();
}

export function getTool(name: string) {
  initializeTools();
  return toolRegistry.get(name);
}

export function getEnabledTools(enabledToolNames: string[]) {
  initializeTools();
  return toolRegistry.getEnabledForAgent(enabledToolNames);
}

export { toolRegistry, getToolRegistry };
