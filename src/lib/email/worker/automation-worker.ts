import "server-only";
import {db} from "@/lib/db";
import type { Prisma } from "@prisma/client";
import {decryptIntegrationCredentials} from "@/lib/integration-crypto";
import {getEmailProvider, ResendProvider, SendEmailInput} from "@/lib/email/providers";
import {processEmailWebhook} from "@/lib/email/service";
import {nanoid} from "nanoid";

const BATCH_SIZE = 20;
const MAX_EXECUTION_STEPS = 100;

interface AutomationStep {
  type: string;
  config: Record<string, unknown>;
}

type SendEmailActionConfig = {templateId?: string; subject?: string; htmlContent?: string; textContent?: string; fromName?: string; fromEmail?: string; replyToEmail?: string};
type WebhookActionConfig = {url: string; method?: string; headers?: Record<string, string>; payload?: unknown};

interface AutomationContext {
  contactId: string;
  triggerData: Record<string, unknown>;
  variables: Record<string, unknown>;
}

async function evaluateCondition(
  condition: Record<string, unknown>,
  context: AutomationContext
): Promise<boolean> {
  // Simple condition evaluation - extend as needed
  const {field, operator, value} = condition as {field: string; operator: string; value: unknown};
  const contextValue = context.variables[field] ?? context.triggerData[field];

  switch (operator) {
    case "equals":
      return contextValue === value;
    case "not_equals":
      return contextValue !== value;
    case "contains":
      return String(contextValue).includes(String(value));
    case "not_contains":
      return !String(contextValue).includes(String(value));
    case "greater_than":
      return Number(contextValue) > Number(value);
    case "less_than":
      return Number(contextValue) < Number(value);
    case "exists":
      return contextValue !== undefined && contextValue !== null && contextValue !== "";
    default:
      return false;
  }
}

async function executeAction(
  action: AutomationStep,
  context: AutomationContext,
  provider: ResendProvider,
  credentials: Record<string, unknown>,
  workspaceId: string
): Promise<{success: boolean; error?: string}> {
  switch (action.type) {
    case "SEND_EMAIL": {
      const {templateId, subject, htmlContent, textContent, fromName, fromEmail, replyToEmail} = action.config as SendEmailActionConfig;
      
      let finalSubject = subject;
      let finalHtml = htmlContent;
      let finalText = textContent;
      const finalFromName = fromName || (credentials.fromName as string);
      const finalFromEmail = fromEmail || (credentials.fromEmail as string);
      const finalReplyTo = replyToEmail;

      // If templateId provided, load template
      if (templateId) {
        const template = await db.emailTemplate.findUnique({
          where: {id: templateId, workspaceId},
          select: {subject: true, htmlContent: true, textContent: true},
        });
        if (template) {
          finalSubject = template.subject || finalSubject;
          finalHtml = template.htmlContent;
          finalText = template.textContent || finalText;
        }
      }

      // Simple variable interpolation
      const interpolate = (str: string) => {
        return str.replace(/\{\{(\w+)\}\}/g, (_, key) => {
          return String(context.variables[key] ?? context.triggerData[key] ?? "");
        });
      };

      try {
        await provider.sendEmail({
          to: context.variables.contactEmail as string,
          from: finalFromEmail,
          fromName: finalFromName,
          replyTo: finalReplyTo,
          subject: interpolate(finalSubject),
          html: interpolate(finalHtml),
          text: finalText ? interpolate(finalText) : undefined,
          metadata: {
            automationExecution: true,
            workspaceId,
            contactId: context.contactId,
          },
        }, credentials);
        return {success: true};
      } catch (error) {
        return {success: false, error: error instanceof Error ? error.message : "Send failed"};
      }
    }

    case "DELAY": {
      const {amount, unit} = action.config as {amount: number; unit: "minutes" | "hours" | "days"};
      const ms = unit === "minutes" ? amount * 60 * 1000 : unit === "hours" ? amount * 60 * 60 * 1000 : amount * 24 * 60 * 60 * 1000;
      await new Promise(resolve => setTimeout(resolve, Math.min(ms, 30000))); // Cap at 30s for worker
      return {success: true};
    }

    case "ADD_TAG": {
      const {tagName} = action.config as {tagName: string};
      const tag = await db.contactTag.findFirst({
        where: {workspaceId, name: tagName},
        select: {id: true},
      });
      if (tag) {
        await db.contactTagAssignment.upsert({
          where: {contactId_tagId: {contactId: context.contactId, tagId: tag.id}},
          create: {contactId: context.contactId, tagId: tag.id},
          update: {},
        });
      }
      return {success: true};
    }

    case "REMOVE_TAG": {
      const {tagName} = action.config as {tagName: string};
      const tag = await db.contactTag.findFirst({
        where: {workspaceId, name: tagName},
        select: {id: true},
      });
      if (tag) {
        await db.contactTagAssignment.deleteMany({
          where: {contactId: context.contactId, tagId: tag.id},
        });
      }
      return {success: true};
    }

    case "ADD_TO_LIST": {
      const {listId} = action.config as {listId: string};
      await db.emailListMembership.upsert({
        where: {workspaceId_listId_contactId: {workspaceId, listId, contactId: context.contactId}},
        create: {workspaceId, listId, contactId: context.contactId},
        update: {},
      });
      return {success: true};
    }

    case "REMOVE_FROM_LIST": {
      const {listId} = action.config as {listId: string};
      await db.emailListMembership.deleteMany({
        where: {workspaceId, listId, contactId: context.contactId},
      });
      return {success: true};
    }

    case "UPDATE_CONTACT": {
      const {fields} = action.config as {fields: Record<string, unknown>};
      await db.contact.update({
        where: {id: context.contactId, workspaceId},
        data: fields,
      });
      return {success: true};
    }

    case "WEBHOOK": {
      const {url, method = "POST", headers = {}, payload} = action.config as WebhookActionConfig;
      try {
        await fetch(url, {
          method,
          headers: {"Content-Type": "application/json", ...headers},
          body: JSON.stringify(payload),
        });
        return {success: true};
      } catch {
        return {success: false, error: "Webhook failed"};
      }
    }

    default:
      return {success: false, error: `Unknown action type: ${action.type}`};
  }
}

export async function processAutomationExecutions(): Promise<{
  processed: number;
  completed: number;
  failed: number;
}> {
  const now = new Date();
  let processed = 0;
  let completed = 0;
  let failed = 0;

  // Find pending automation executions
  const executions = await db.emailAutomationExecution.findMany({
    where: {
      status: {in: ["PENDING", "RUNNING"]},
      automation: {status: "ACTIVE"},
    },
    take: BATCH_SIZE,
    orderBy: {startedAt: "asc"},
    select: {
      id: true,
      workspaceId: true,
      automationId: true,
      contactId: true,
      status: true,
      currentStep: true,
      contextJson: true,
      automation: {
        select: {
          id: true,
          name: true,
          triggerType: true,
          actionsJson: true,
          frequencyCap: true,
          frequencyPeriod: true,
          campaignId: true,
        },
      },
      contact: {
        select: {id: true, email: true, firstName: true, lastName: true},
      },
    },
  });

  for (const execution of executions) {
    const workspaceId = execution.workspaceId;
    
    // Check frequency cap
    if (execution.automation.frequencyCap && execution.automation.frequencyPeriod) {
      const periodStart = new Date();
      if (execution.automation.frequencyPeriod === "day") {
        periodStart.setHours(0, 0, 0, 0);
      } else if (execution.automation.frequencyPeriod === "week") {
        periodStart.setDate(periodStart.getDate() - periodStart.getDay());
        periodStart.setHours(0, 0, 0, 0);
      } else if (execution.automation.frequencyPeriod === "month") {
        periodStart.setDate(1);
        periodStart.setHours(0, 0, 0, 0);
      }

      const recentExecutions = await db.emailAutomationExecution.count({
        where: {
          automationId: execution.automationId,
          contactId: execution.contactId,
          startedAt: {gte: periodStart},
          status: {in: ["COMPLETED", "RUNNING"]},
        },
      });

      if (recentExecutions >= execution.automation.frequencyCap) {
        await db.emailAutomationExecution.update({
          where: {id: execution.id, workspaceId},
          data: {status: "COMPLETED", completedAt: now},
        });
        completed++;
        continue;
      }
    }

    // Get Resend integration
    const integration = await db.integration.findFirst({
      where: {workspaceId, provider: "resend", status: "CONNECTED", credentialsEncrypted: {not: null}},
      select: {id: true, credentialsEncrypted: true},
    });

    if (!integration?.credentialsEncrypted) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "FAILED", errorMessage: "No email provider", completedAt: now},
      });
      failed++;
      continue;
    }

    const credentials = decryptIntegrationCredentials(integration.credentialsEncrypted, workspaceId, integration.id);
    const provider = getEmailProvider("resend");
    if (!provider) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "FAILED", errorMessage: "Provider not found", completedAt: now},
      });
      failed++;
      continue;
    }

    // Update status to RUNNING
    await db.emailAutomationExecution.update({
      where: {id: execution.id, workspaceId},
      data: {status: "RUNNING"},
    });

    const actions = execution.automation.actionsJson as AutomationStep[];
    const context: AutomationContext = {
      contactId: execution.contactId,
      triggerData: (execution.contextJson as Record<string, unknown>) || {},
      variables: {
        contactEmail: execution.contact.email,
        contactFirstName: execution.contact.firstName || "",
        contactLastName: execution.contact.lastName || "",
        ...((execution.contextJson as Record<string, unknown>) || {}),
      },
    };

    let step = execution.currentStep;
    let hasError = false;

    while (step < actions.length && step < MAX_EXECUTION_STEPS) {
      const action = actions[step];
      
      if (action.type === "CONDITION") {
        const condition = action.config as Record<string, unknown>;
        const result = await evaluateCondition(condition, context);
        if (!result) {
          // Skip to next action or exit based on config
          const {elseAction} = condition as {elseAction?: number};
          if (elseAction !== undefined) {
            step = elseAction;
            continue;
          } else {
            break; // Exit automation
          }
        }
      } else {
        const result = await executeAction(action, context, provider, credentials, workspaceId);
        if (!result.success) {
          hasError = true;
          break;
        }
      }

      step++;

      // Update progress
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {currentStep: step},
      });
    }

    if (hasError) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "FAILED", errorMessage: "Action failed", completedAt: now},
      });
      failed++;
    } else if (step >= actions.length) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "COMPLETED", completedAt: now},
      });
      await db.emailAutomation.update({
        where: {id: execution.automationId, workspaceId},
        data: {executionCount: {increment: 1}, lastExecutedAt: now},
      });
      completed++;
    } else {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "RUNNING", currentStep: step},
      });
    }

    processed++;
  }

  return {processed, completed, failed};
}

export async function triggerAutomation(
  workspaceId: string,
  triggerType: string,
  contactId: string,
  triggerData: Record<string, unknown>
): Promise<number> {
  const automations = await db.emailAutomation.findMany({
    where: {
      workspaceId,
      triggerType: triggerType as Prisma.EmailAutomationCreateInput["triggerType"],
      status: "ACTIVE",
    },
    select: {id: true},
  });

  let triggered = 0;
  for (const automation of automations) {
    // Check entry criteria if defined
    // For now, trigger all matching automations
    
    await db.emailAutomationExecution.create({
      data: {
        workspaceId,
        automationId: automation.id,
        contactId,
        status: "PENDING",
        currentStep: 0,
        contextJson: triggerData as Prisma.InputJsonValue,
      },
    });
    triggered++;
  }

  return triggered;
}
