import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { BaseTool, InferJsonSchema, ToolExecutionContext, ToolExecutionResult, ToolRegistry } from "../tools";
import { z } from "zod";

const searchContactsInputSchema = {
  type: "object" as const,
  properties: {
    query: { type: "string", description: "Search query (name, email, company)" },
    limit: { type: "number", minimum: 1, maximum: 100, default: 20 },
    offset: { type: "number", minimum: 0, default: 0 },
    tags: { type: "array", items: { type: "string" } },
    status: { type: "string", enum: ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"] },
  },
  required: [],
  additionalProperties: false,
} as const;

const searchContactsOutputSchema = {
  type: "object" as const,
  properties: {
    contacts: {
      type: "array",
      items: {
        type: "object" as const,
        properties: {
          id: { type: "string" },
          type: { type: "string" },
          firstName: { type: "string" },
          lastName: { type: "string" },
          email: { type: "string" },
          phone: { type: "string" },
          company: { type: "string" },
          title: { type: "string" },
          status: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
          createdAt: { type: "string" },
          updatedAt: { type: "string" },
        },
      },
    },
    total: { type: "number" },
    hasMore: { type: "boolean" },
  },
};

export class SearchContactsTool extends BaseTool<InferJsonSchema<typeof searchContactsInputSchema>> {
  readonly definition = {
    name: "crm.searchContacts",
    displayName: "Search CRM Contacts",
    description: "Search for contacts in the CRM by name, email, company, or tags",
    category: "CRM" as const,
    inputSchema: searchContactsInputSchema,
    outputSchema: searchContactsOutputSchema,
    timeoutSeconds: 10,
    maxRetries: 2,
    rateLimitPerMinute: 60,
    requiresApproval: false,
    requiredPermissions: ["crm.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "crm.searchContacts",
    handlerConfig: {},
    tags: ["crm", "search", "contacts"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof searchContactsInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { query, limit = 20, offset = 0, tags, status } = input;
    
    const where: Prisma.ContactWhereInput = { workspaceId: context.workspaceId, isDeleted: false };
    
    if (query) {
      where.OR = [
        { firstName: { contains: query, mode: "insensitive" } },
        { lastName: { contains: query, mode: "insensitive" } },
        { email: { contains: query, mode: "insensitive" } },
        { companyName: { contains: query, mode: "insensitive" } },
      ];
    }
    
    if (tags && tags.length > 0) {
      where.tags = { some: { tag: { name: { in: tags } } } };
    }
    
    if (status) {
      where.leads = { some: { status: status as Prisma.EnumLeadStatusFilter["equals"] } };
    }

    const [contacts, total] = await Promise.all([
      db.contact.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          type: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          companyName: true,
          jobTitle: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      db.contact.count({ where }),
    ]);

    return {
      contacts,
      total,
      hasMore: offset + contacts.length < total,
    };
  }
}

const createContactInputSchema = {
  type: "object" as const,
  properties: {
    type: { type: "string", enum: ["PERSON", "COMPANY"], default: "PERSON" },
    firstName: { type: "string" },
    lastName: { type: "string" },
    email: { type: "string", format: "email" },
    phone: { type: "string" },
    company: { type: "string" },
    title: { type: "string" },
    status: { type: "string", enum: ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"], default: "NEW" },
    tags: { type: "array", items: { type: "string" } },
    customFields: { type: "object" },
  },
  required: ["firstName", "email"],
  additionalProperties: false,
} as const;

const createContactOutputSchema = {
  type: "object" as const,
  properties: {
    id: { type: "string" },
    type: { type: "string" },
    firstName: { type: "string" },
    lastName: { type: "string" },
    email: { type: "string" },
    phone: { type: "string" },
    company: { type: "string" },
    title: { type: "string" },
    status: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    createdAt: { type: "string" },
  },
};

export class CreateContactTool extends BaseTool<InferJsonSchema<typeof createContactInputSchema>> {
  readonly definition = {
    name: "crm.createContact",
    displayName: "Create CRM Contact",
    description: "Create a new contact in the CRM",
    category: "CRM" as const,
    inputSchema: createContactInputSchema,
    outputSchema: createContactOutputSchema,
    timeoutSeconds: 15,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["crm.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "crm.createContact",
    handlerConfig: {},
    tags: ["crm", "create", "contact"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof createContactInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const existing = await db.contact.findFirst({
      where: { workspaceId: context.workspaceId, email: input.email },
    });
    
    if (existing) {
      throw new Error(`Contact with email ${input.email} already exists`);
    }

    const contact = await db.contact.create({
      data: {
        workspaceId: context.workspaceId,
        type: input.type || "PERSON",
        firstName: input.firstName,
        lastName: input.lastName || "",
        email: input.email,
        phone: input.phone,
        companyName: input.company,
        jobTitle: input.title,
        createdById: context.userId,
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "contact.created",
        entityType: "Contact",
        entityId: contact.id,
        metadata: { tool: "crm.createContact", agentId: context.agentId },
      },
    });

    return contact;
  }
}

const updateContactInputSchema = {
  type: "object" as const,
  properties: {
    contactId: { type: "string" },
    firstName: { type: "string" },
    lastName: { type: "string" },
    email: { type: "string", format: "email" },
    phone: { type: "string" },
    company: { type: "string" },
    title: { type: "string" },
    status: { type: "string", enum: ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"] },
    tags: { type: "array", items: { type: "string" } },
    customFields: { type: "object" },
  },
  required: ["contactId"],
  additionalProperties: false,
} as const;

export class UpdateContactTool extends BaseTool<InferJsonSchema<typeof updateContactInputSchema>> {
  readonly definition = {
    name: "crm.updateContact",
    displayName: "Update CRM Contact",
    description: "Update an existing contact in the CRM",
    category: "CRM" as const,
    inputSchema: updateContactInputSchema,
    outputSchema: createContactOutputSchema,
    timeoutSeconds: 15,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["crm.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "crm.updateContact",
    handlerConfig: {},
    tags: ["crm", "update", "contact"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof updateContactInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { contactId, ...updates } = input;
    
    const contact = await db.contact.findFirst({
      where: { id: contactId, workspaceId: context.workspaceId },
    });
    
    if (!contact) {
      throw new Error(`Contact not found: ${contactId}`);
    }

    if (updates.email && updates.email !== contact.email) {
      const existing = await db.contact.findFirst({
        where: { workspaceId: context.workspaceId, email: updates.email, NOT: { id: contactId } },
      });
      if (existing) {
        throw new Error(`Contact with email ${updates.email} already exists`);
      }
    }

    const updated = await db.contact.update({
      where: { id: contactId },
      data: {
        ...(updates.firstName !== undefined ? { firstName: updates.firstName } : {}),
        ...(updates.lastName !== undefined ? { lastName: updates.lastName } : {}),
        ...(updates.email !== undefined ? { email: updates.email } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.company !== undefined ? { companyName: updates.company } : {}),
        ...(updates.title !== undefined ? { jobTitle: updates.title } : {}),
        ...(updates.status !== undefined ? { status: updates.status } : {}),
        ...(updates.tags !== undefined
          ? {
              tags: {
                deleteMany: {},
                create: updates.tags.map((name) => ({
                  tag: {
                    connectOrCreate: {
                      where: {
                        workspaceId_name: {
                          workspaceId: context.workspaceId,
                          name,
                        },
                      },
                      create: {
                        workspaceId: context.workspaceId,
                        name,
                      },
                    },
                  },
                })),
              },
            }
          : {}),
        ...(updates.customFields !== undefined ? { customFields: updates.customFields } : {}),
        updatedBy: { connect: { id: context.userId } },
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "contact.updated",
        entityType: "Contact",
        entityId: contactId,
        metadata: { tool: "crm.updateContact", agentId: context.agentId, changes: Object.keys(updates) },
      },
    });

    return updated;
  }
}

const getLeadsInputSchema = {
  type: "object" as const,
  properties: {
    status: { type: "string", enum: ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"] },
    sourceId: { type: "string" },
    assignedTo: { type: "string" },
    limit: { type: "number", minimum: 1, maximum: 100, default: 20 },
    offset: { type: "number", minimum: 0, default: 0 },
  },
  required: [],
  additionalProperties: false,
} as const;

const getLeadsOutputSchema = {
  type: "object" as const,
  properties: {
    leads: {
      type: "array",
      items: {
        type: "object" as const,
        properties: {
          id: { type: "string" },
          contactId: { type: "string" },
          status: { type: "string" },
          source: { type: "string" },
          value: { type: "number" },
          assignedTo: { type: "string" },
          createdAt: { type: "string" },
          updatedAt: { type: "string" },
          contact: {
            type: "object" as const,
            properties: {
              firstName: { type: "string" },
              lastName: { type: "string" },
              email: { type: "string" },
              company: { type: "string" },
            },
          },
        },
      },
    },
    total: { type: "number" },
    hasMore: { type: "boolean" },
  },
};

export class GetLeadsTool extends BaseTool<InferJsonSchema<typeof getLeadsInputSchema>> {
  readonly definition = {
    name: "crm.getLeads",
    displayName: "Get CRM Leads",
    description: "Retrieve leads from the CRM with filtering options",
    category: "CRM" as const,
    inputSchema: getLeadsInputSchema,
    outputSchema: getLeadsOutputSchema,
    timeoutSeconds: 10,
    maxRetries: 2,
    rateLimitPerMinute: 60,
    requiresApproval: false,
    requiredPermissions: ["crm.read"],
    sensitiveAction: false,
    idempotent: true,
    handler: "crm.getLeads",
    handlerConfig: {},
    tags: ["crm", "leads", "search"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof getLeadsInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { status, sourceId, assignedTo, limit = 20, offset = 0 } = input;
    
    const where: Prisma.LeadWhereInput = { workspaceId: context.workspaceId, isDeleted: false };
    
    if (status) where.leads = { some: { status: status as Prisma.EnumLeadStatusFilter["equals"] } };
    if (sourceId) where.sourceId = sourceId;
    if (assignedTo) where.assignedToId = assignedTo;

    const [leads, total] = await Promise.all([
      db.lead.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { createdAt: "desc" },
        include: {
          contact: {
            select: { firstName: true, lastName: true, email: true, companyName: true },
          },
        },
      }),
      db.lead.count({ where }),
    ]);

    return {
      leads,
      total,
      hasMore: offset + leads.length < total,
    };
  }
}

const updateLeadStatusInputSchema = {
  type: "object" as const,
  properties: {
    leadId: { type: "string" },
    status: { type: "string", enum: ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"] },
    notes: { type: "string" },
  },
  required: ["leadId", "status"],
  additionalProperties: false,
} as const;

export class UpdateLeadStatusTool extends BaseTool<InferJsonSchema<typeof updateLeadStatusInputSchema>> {
  readonly definition = {
    name: "crm.updateLeadStatus",
    displayName: "Update Lead Status",
    description: "Update the status of a lead in the CRM",
    category: "CRM" as const,
    inputSchema: updateLeadStatusInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        status: { type: "string" },
        updatedAt: { type: "string" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["crm.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "crm.updateLeadStatus",
    handlerConfig: {},
    tags: ["crm", "leads", "status"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof updateLeadStatusInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { leadId, status, notes } = input;
    
    const lead = await db.lead.findFirst({
      where: { id: leadId, workspaceId: context.workspaceId },
    });
    
    if (!lead) {
      throw new Error(`Lead not found: ${leadId}`);
    }

    const updated = await db.lead.update({
      where: { id: leadId },
      data: {
        status,
        updatedById: context.userId,
      },
    });

    if (notes) {
      await db.leadActivity.create({
        data: {
          workspaceId: context.workspaceId,
          leadId,
          userId: context.userId,
          type: "NOTE",
          title: "Status Update",
          description: notes,
          metadata: { previousStatus: lead.status, newStatus: status, agentId: context.agentId },
        },
      });
    }

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "lead.status_updated",
        entityType: "Lead",
        entityId: leadId,
        metadata: { tool: "crm.updateLeadStatus", agentId: context.agentId, previousStatus: lead.status, newStatus: status },
      },
    });

    return updated;
  }
}

const createTaskInputSchema = {
  type: "object" as const,
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"], default: "MEDIUM" },
    dueDate: { type: "string", format: "date-time" },
    contactId: { type: "string" },
    leadId: { type: "string" },
    dealId: { type: "string" },
    assignedTo: { type: "string" },
  },
  required: ["title"],
  additionalProperties: false,
} as const;

export class CreateTaskTool extends BaseTool<InferJsonSchema<typeof createTaskInputSchema>> {
  readonly definition = {
    name: "crm.createTask",
    displayName: "Create CRM Task",
    description: "Create a new task in the CRM",
    category: "CRM" as const,
    inputSchema: createTaskInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        priority: { type: "string" },
        dueDate: { type: "string" },
        status: { type: "string" },
        createdAt: { type: "string" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 1,
    rateLimitPerMinute: 30,
    requiresApproval: false,
    requiredPermissions: ["crm.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "crm.createTask",
    handlerConfig: {},
    tags: ["crm", "task", "create"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof createTaskInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { title, description, priority = "MEDIUM", dueDate, contactId, leadId, dealId, assignedTo } = input;
    
    const task = await db.cRMTask.create({
      data: {
        workspaceId: context.workspaceId,
        title,
        description,
        priority,
        dueAt: dueDate ? new Date(dueDate) : null,
        contactId,
        leadId,
        dealId,
        assignedToId: assignedTo || context.userId,
        createdById: context.userId,
        status: "PENDING",
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "task.created",
        entityType: "CRMTask",
        entityId: task.id,
        metadata: { tool: "crm.createTask", agentId: context.agentId },
      },
    });

    return task;
  }
}

const recordActivityInputSchema = {
  type: "object" as const,
  properties: {
    type: { type: "string", enum: ["NOTE", "TASK", "CALL", "MEETING", "EMAIL", "FOLLOW_UP", "DEMO", "PROPOSAL_SENT", "CONTRACT_SENT"] },
    subject: { type: "string" },
    body: { type: "string" },
    contactId: { type: "string" },
    leadId: { type: "string" },
    dealId: { type: "string" },
    status: { type: "string", enum: ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"], default: "COMPLETED" },
    dueDate: { type: "string", format: "date-time" },
  },
  required: ["type", "subject", "body", "leadId"],
  additionalProperties: false,
} as const;

export class RecordActivityTool extends BaseTool<InferJsonSchema<typeof recordActivityInputSchema>> {
  readonly definition = {
    name: "crm.recordActivity",
    displayName: "Record CRM Activity",
    description: "Record an activity (note, call, meeting, email, etc.) in the CRM",
    category: "CRM" as const,
    inputSchema: recordActivityInputSchema,
    outputSchema: {
      type: "object" as const,
      properties: {
        id: { type: "string" },
        type: { type: "string" },
        subject: { type: "string" },
        status: { type: "string" },
        createdAt: { type: "string" },
      },
    },
    timeoutSeconds: 10,
    maxRetries: 1,
    rateLimitPerMinute: 60,
    requiresApproval: false,
    requiredPermissions: ["crm.write"],
    sensitiveAction: false,
    idempotent: false,
    handler: "crm.recordActivity",
    handlerConfig: {},
    tags: ["crm", "activity", "record"],
    version: 1,
  };

  protected async run(input: InferJsonSchema<typeof recordActivityInputSchema>, context: ToolExecutionContext): Promise<unknown> {
    const { type, subject, body, leadId } = input;

    const lead = await db.lead.findFirst({ where: { id: leadId, workspaceId: context.workspaceId }, select: { id: true } });
    if (!lead) throw new Error(`Lead not found: ${leadId}`);

    const activity = await db.leadActivity.create({
      data: {
        workspaceId: context.workspaceId,
        type,
        title: subject,
        description: body,
        leadId,
        userId: context.userId,
        metadata: { agentId: context.agentId },
      },
    });

    await db.activityLog.create({
      data: {
        workspaceId: context.workspaceId,
        userId: context.userId,
        action: "activity.recorded",
        entityType: "LeadActivity",
        entityId: activity.id,
        metadata: { tool: "crm.recordActivity", agentId: context.agentId, activityType: type },
      },
    });

    return activity;
  }
}

export function registerCRMTools(registry: ToolRegistry) {
  registry.register(new SearchContactsTool());
  registry.register(new CreateContactTool());
  registry.register(new UpdateContactTool());
  registry.register(new GetLeadsTool());
  registry.register(new UpdateLeadStatusTool());
  registry.register(new CreateTaskTool());
  registry.register(new RecordActivityTool());
}
