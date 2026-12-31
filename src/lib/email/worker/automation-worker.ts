import "server-only";
import { EmailAutomationTriggerType, Prisma } from "@prisma/client";
import { z } from "zod";
import {db} from "@/lib/db";
import {decryptIntegrationCredentials} from "@/lib/integration-crypto";
import {getEmailProvider, ResendProvider, SendEmailInput} from "@/lib/email/providers";
import type { EmailProviderCredentials } from "@/lib/email/providers";
import {processEmailWebhook} from "@/lib/email/service";
import {nanoid} from "nanoid";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseEmailProviderCredentials(value: unknown): EmailProviderCredentials {
  if (!isRecord(value) || typeof value.apiKey !== "string" || value.apiKey.trim().length === 0) {
    throw new Error("The connected email provider credentials are invalid or missing an API key.");
  }
  return value as EmailProviderCredentials;
}

function toPrismaJsonObject(value: Record<string, unknown>): Prisma.InputJsonObject {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return {};
  const parsed: unknown = JSON.parse(serialized);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Automation context must serialize to a JSON object.");
  }
  return parsed as Prisma.InputJsonObject;
}

const BATCH_SIZE = 20;
const MAX_EXECUTION_STEPS = 100;

interface AutomationStep {
  type: string;
  config: Record<string, unknown>;
}

function isAutomationStep(value: unknown): value is AutomationStep {
  return isRecord(value) && typeof value.type === "string" && isRecord(value.config);
}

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
  credentials: EmailProviderCredentials,
  workspaceId: string
): Promise<{success: boolean; error?: string}> {
  switch (action.type) {
    case "SEND_EMAIL": {
      const templateId = typeof action.config.templateId === "string" ? action.config.templateId : undefined;
      const subject = typeof action.config.subject === "string" ? action.config.subject : "";
      const htmlContent = typeof action.config.htmlContent === "string" ? action.config.htmlContent : "";
      const textContent = typeof action.config.textContent === "string" ? action.config.textContent : undefined;
      const fromName = typeof action.config.fromName === "string" ? action.config.fromName : undefined;
      const fromEmail = typeof action.config.fromEmail === "string" ? action.config.fromEmail : undefined;
      const replyToEmail = typeof action.config.replyToEmail === "string" ? action.config.replyToEmail : undefined;
      
      let finalSubject = subject;
      let finalHtml = htmlContent;
      let finalText = textContent;
      const finalFromName = fromName ?? (typeof credentials.fromName === "string" ? credentials.fromName : undefined);
      const finalFromEmail = fromEmail ?? (typeof credentials.fromEmail === "string" ? credentials.fromEmail : "");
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
      return {success: false, error: "Delay actions must be scheduled by the automation worker."};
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
      const fields = action.config.fields;
      if (!isRecord(fields)) return {success: false, error: "Contact update fields must be an object."};

      // Automation payloads are workspace-authored JSON. Never pass them directly to
      // Prisma: that would allow immutable ownership/audit fields to be overwritten.
      const allowedFields = new Set([
        "firstName", "lastName", "companyName", "jobTitle", "email", "phone",
        "secondaryEmail", "secondaryPhone", "address", "city", "state",
        "postalCode", "country", "website", "linkedinUrl", "twitterHandle",
        "notes", "timezone", "language", "avatarUrl",
      ]);
      const entries = Object.entries(fields);
      if (entries.length === 0 || entries.some(([key, value]) =>
        !allowedFields.has(key) || (typeof value !== "string" && value !== null)
      )) {
        return {success: false, error: "Contact update contains unsupported fields or values."};
      }

      const safeFields = Object.fromEntries(entries) as Prisma.ContactUpdateManyMutationInput;
      const updated = await db.contact.updateMany({
        where: {id: context.contactId, workspaceId, isDeleted: false},
        data: safeFields,
      });
      if (updated.count !== 1) return {success: false, error: "Contact was not found in this workspace."};
      return {success: true};
    }

    case "WEBHOOK": {
      // Arbitrary tenant-configured destinations create an SSRF boundary. A
      // protocol check alone does not prevent access to loopback, private,
      // link-local, metadata, or DNS-rebinding targets. Keep this action
      // fail-closed until outbound requests use a reviewed destination policy
      // with DNS/IP pinning and redirect validation.
      return {
        success: false,
        error: "Webhook actions are temporarily disabled until secure outbound destination controls are available.",
      };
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

  // A crashed worker can leave executions RUNNING indefinitely. There is no
  // lease/heartbeat column yet, so expire old claims to FAILED (never replay
  // side-effecting actions automatically). A future lease-based retry design
  // must add an idempotency key per action before retrying these executions.
  const staleExecutionCutoff = new Date(now.getTime() - 30 * 60 * 1000);
  const expiredClaims = await db.emailAutomationExecution.updateMany({
    where: {
      status: "RUNNING",
      startedAt: {lt: staleExecutionCutoff},
    },
    data: {
      status: "FAILED",
      errorMessage: "Execution claim expired after worker interruption; automatic replay was prevented to avoid duplicate side effects.",
      completedAt: now,
    },
  });
  failed += expiredClaims.count;

  // Find pending automation executions
  const executions = await db.emailAutomationExecution.findMany({
    where: {
      status: "PENDING",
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
    const storedContext = isRecord(execution.contextJson) ? execution.contextJson : {};
    const resumeAtValue = storedContext.__growthManagerResumeAt;
    if (typeof resumeAtValue === "string") {
      const resumeAt = Date.parse(resumeAtValue);
      if (Number.isFinite(resumeAt) && resumeAt > now.getTime()) continue;
    }

    // Claim each due queued execution exactly once. Check the persisted delay
    // before claiming so future executions remain PENDING for the next poll.
    const claim = await db.emailAutomationExecution.updateMany({
      where: {id: execution.id, workspaceId, status: "PENDING"},
      data: {status: "RUNNING"},
    });
    if (claim.count !== 1) continue;

    const triggerContext = Object.fromEntries(
      Object.entries(storedContext).filter(([key]) => key !== "__growthManagerResumeAt")
    );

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
          id: {not: execution.id},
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

    const credentials = parseEmailProviderCredentials(decryptIntegrationCredentials(integration.credentialsEncrypted, workspaceId, integration.id));
    const provider = getEmailProvider("resend");
    if (!provider) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "FAILED", errorMessage: "Provider not found", completedAt: now},
      });
      failed++;
      continue;
    }

    const rawActions: unknown = execution.automation.actionsJson;
    if (!Array.isArray(rawActions) || rawActions.length > MAX_EXECUTION_STEPS || !rawActions.every(isAutomationStep)) {
      await db.emailAutomationExecution.update({
        where: { id: execution.id, workspaceId },
        data: { status: "FAILED", errorMessage: "Automation actions have an invalid schema.", completedAt: now },
      });
      failed++;
      continue;
    }
    const actions: AutomationStep[] = rawActions.filter(isAutomationStep);
    const context: AutomationContext = {
      contactId: execution.contactId,
      triggerData: triggerContext,
      variables: {
        contactEmail: execution.contact.email,
        contactFirstName: execution.contact.firstName || "",
        contactLastName: execution.contact.lastName || "",
        ...triggerContext,
      },
    };

    let step = execution.currentStep;
    let hasError = false;
    let deferred = false;
    let failureMessage = "Action failed";
    let stepsExecuted = 0;

    while (step < actions.length && stepsExecuted < MAX_EXECUTION_STEPS) {
      stepsExecuted++;
      const action = actions[step];

      if (action.type === "DELAY") {
        const amount = action.config.amount;
        const unit = action.config.unit;
        const unitMilliseconds: Record<string, number> = {
          minutes: 60 * 1000,
          hours: 60 * 60 * 1000,
          days: 24 * 60 * 60 * 1000,
        };
        if (
          typeof amount !== "number" ||
          !Number.isSafeInteger(amount) ||
          amount < 1 ||
          amount > 365 ||
          typeof unit !== "string" ||
          !Object.hasOwn(unitMilliseconds, unit)
        ) {
          hasError = true;
          failureMessage = "Delay action requires an integer amount from 1 to 365 and a supported time unit.";
          break;
        }

        const resumeAt = new Date(now.getTime() + amount * unitMilliseconds[unit]);
        await db.emailAutomationExecution.update({
          where: {id: execution.id, workspaceId},
          data: {
            status: "PENDING",
            currentStep: step + 1,
            contextJson: toPrismaJsonObject({
              ...triggerContext,
              __growthManagerResumeAt: resumeAt.toISOString(),
            }),
          },
        });
        deferred = true;
        break;
      }

      if (action.type === "CONDITION") {
        const condition = action.config as Record<string, unknown>;
        const result = await evaluateCondition(condition, context);
        if (!result) {
          // Skip to next action or exit based on config
          const {elseAction} = condition as {elseAction?: number};
          if (elseAction !== undefined) {
            if (!Number.isInteger(elseAction) || elseAction < 0 || elseAction > actions.length) {
              hasError = true;
              failureMessage = "Condition action has an invalid elseAction step index.";
              break;
            }
            step = elseAction;
            continue;
          }
          step = actions.length;
          break; // A false condition without an else branch ends the automation.
        }
      } else {
        const result = await executeAction(action, context, provider, credentials, workspaceId);
        if (!result.success) {
          hasError = true;
          failureMessage = result.error ?? "Action failed";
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

    if (deferred) {
      processed++;
      continue;
    }
    if (!hasError && step < actions.length && stepsExecuted >= MAX_EXECUTION_STEPS) {
      hasError = true;
      failureMessage = "Automation exceeded its maximum execution step count.";
    }

    if (hasError) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "FAILED", errorMessage: failureMessage, completedAt: now},
      });
      failed++;
    } else if (step >= actions.length) {
      await db.emailAutomationExecution.update({
        where: {id: execution.id, workspaceId},
        data: {status: "COMPLETED", completedAt: now},
      });
      await db.emailAutomation.update({
        where: {id: execution.automationId, workspaceId},
        data: {lastExecutedAt: now},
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

const entryCriteriaSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    z.object({
      field: z.string().min(1).max(128),
      operator: z.enum(["equals", "not_equals", "contains", "not_contains", "greater_than", "less_than", "exists"]),
      value: z.unknown().optional(),
    }).strict(),
    z.object({
      logic: z.enum(["AND", "OR"]).default("AND"),
      conditions: z.array(entryCriteriaSchema).min(1).max(25),
    }).strict(),
  ])
);

async function matchesEntryCriteria(value: unknown, context: AutomationContext): Promise<boolean> {
  if (value === null || value === undefined) return true;
  const parsed = entryCriteriaSchema.safeParse(value);
  if (!parsed.success) return false;
  if (isRecord(parsed.data) && Array.isArray(parsed.data.conditions)) {
    const results = await Promise.all(parsed.data.conditions.map((condition) =>
      matchesEntryCriteria(condition, context)
    ));
    return parsed.data.logic === "OR" ? results.some(Boolean) : results.every(Boolean);
  }
  return evaluateCondition(parsed.data as Record<string, unknown>, context);
}

export async function triggerAutomation(
  workspaceId: string,
  triggerType: string,
  contactId: string,
  triggerData: Record<string, unknown>
): Promise<number> {
  const parsedTriggerType = z.nativeEnum(EmailAutomationTriggerType).safeParse(triggerType);
  if (!parsedTriggerType.success) return 0;

  const contact = await db.contact.findFirst({
    where: {id: contactId, workspaceId, isDeleted: false},
    select: {id: true, email: true, firstName: true, lastName: true},
  });
  if (!contact) return 0;

  const automations = await db.emailAutomation.findMany({
    where: {workspaceId, triggerType: parsedTriggerType.data, status: "ACTIVE"},
    select: {id: true, entryCriteriaJson: true, maxExecutions: true},
  });

  const context: AutomationContext = {
    contactId,
    triggerData,
    variables: {
      contactEmail: contact.email,
      contactFirstName: contact.firstName || "",
      contactLastName: contact.lastName || "",
      ...triggerData,
    },
  };

  let triggered = 0;
  for (const automation of automations) {
    if (!await matchesEntryCriteria(automation.entryCriteriaJson, context)) continue;

    // Reserve the execution slot and enqueue atomically. The conditional
    // increment prevents concurrent trigger events exceeding maxExecutions.
    const created = await db.$transaction(async (tx) => {
      const reservation = await tx.emailAutomation.updateMany({
        where: {
          id: automation.id,
          workspaceId,
          status: "ACTIVE",
          OR: [
            {maxExecutions: null},
            {maxExecutions: {gt: tx.emailAutomation.fields.executionCount}},
          ],
        },
        data: {executionCount: {increment: 1}},
      });
      if (reservation.count !== 1) return false;

      await tx.emailAutomationExecution.create({
        data: {
          workspaceId,
          automationId: automation.id,
          contactId,
          status: "PENDING",
          currentStep: 0,
          contextJson: toPrismaJsonObject(triggerData),
        },
      });
      return true;
    });
    if (created) triggered++;
  }

  return triggered;
}
