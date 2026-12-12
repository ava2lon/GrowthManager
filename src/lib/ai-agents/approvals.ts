import "server-only";
import { db } from "@/lib/db";
import type { AIAgentApproval, Prisma } from "@prisma/client";
import crypto from "crypto";

function toPrismaJsonObject(value: Record<string, unknown>): Prisma.InputJsonObject {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return {};
  const parsed: unknown = JSON.parse(serialized);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Approval payload must serialize to a JSON object.");
  }
  return parsed as Prisma.InputJsonObject;
}
export interface ApprovalRequest {
  workspaceId: string;
  agentId: string;
  executionId: string;
  stepId?: string;
  title: string;
  description: string;
  actionType: string;
  actionPayload: Record<string, unknown>;
  assignedTo?: string[];
  assignedRoles?: string[];
  expiresAt?: Date;
  metadata?: Record<string, unknown>;
}

export interface ApprovalDecision {
  approvalId: string;
  decision: "APPROVED" | "REJECTED";
  resolvedBy: string;
  resolution?: string;
}

export class ApprovalService {
  static async createApproval(request: ApprovalRequest): Promise<string> {
    const actionPayloadHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(request.actionPayload))
      .digest("hex");

    const approval = await db.aIAgentApproval.create({
      data: {
        workspaceId: request.workspaceId,
        agentId: request.agentId,
        executionId: request.executionId,
        stepId: request.stepId,
        title: request.title,
        description: request.description,
        actionType: request.actionType,
        actionPayload: toPrismaJsonObject(request.actionPayload),
        actionPayloadHash,
        assignedTo: request.assignedTo || [],
        assignedRoles: request.assignedRoles || ["ADMIN", "OWNER"],
        expiresAt: request.expiresAt,
        metadata: request.metadata ? toPrismaJsonObject(request.metadata) : {},
      },
    });

    // Create activity log
    await db.activityLog.create({
      data: {
        workspaceId: request.workspaceId,
        userId: typeof request.metadata?.requestedBy === "string" ? request.metadata.requestedBy : "system",
        action: "approval.requested",
        entityType: "AIAgentApproval",
        entityId: approval.id,
        metadata: {
          actionType: request.actionType,
          executionId: request.executionId,
          agentId: request.agentId,
        },
      },
    });

    return approval.id;
  }

  static async getApproval(approvalId: string) {
    return db.aIAgentApproval.findUnique({
      where: { id: approvalId },
      include: {
        execution: true,
        step: true,
        agent: true,
      },
    });
  }

  static async getPendingApprovals(workspaceId: string, userId?: string, roles?: string[]) {
    const where: Prisma.AIAgentApprovalWhereInput = {
      workspaceId,
      status: "PENDING",
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: new Date() } },
      ],
    };

    if (userId) {
      where.OR = [
        { assignedTo: { has: userId } },
        { assignedRoles: { hasSome: roles || [] } },
      ];
    }

    return db.aIAgentApproval.findMany({
      where,
      orderBy: { createdAt: "asc" },
      include: {
        agent: { select: { id: true, name: true } },
        execution: { select: { id: true, input: true } },
      },
    });
  }

  static async decideApproval(decision: ApprovalDecision): Promise<boolean> {
    const approval = await db.aIAgentApproval.findUnique({
      where: { id: decision.approvalId },
    });

    if (!approval) {
      throw new Error("Approval not found");
    }

    if (approval.status !== "PENDING") {
      throw new Error(`Approval already ${approval.status.toLowerCase()}`);
    }

    if (approval.expiresAt && approval.expiresAt < new Date()) {
      throw new Error("Approval has expired");
    }

    // Verify the payload hasn't changed
    const currentHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(approval.actionPayload))
      .digest("hex");

    if (currentHash !== approval.actionPayloadHash) {
      throw new Error("Action payload has been modified since approval was requested");
    }

    const newStatus = decision.decision === "APPROVED" ? "APPROVED" : "REJECTED";

    await db.aIAgentApproval.update({
      where: { id: decision.approvalId },
      data: {
        status: newStatus,
        resolvedBy: decision.resolvedBy,
        resolvedAt: new Date(),
        resolution: decision.resolution,
      },
    });

    // Create activity log
    await db.activityLog.create({
      data: {
        workspaceId: approval.workspaceId,
        userId: decision.resolvedBy,
        action: `approval.${newStatus.toLowerCase()}`,
        entityType: "AIAgentApproval",
        entityId: approval.id,
        metadata: {
          actionType: approval.actionType,
          executionId: approval.executionId,
          agentId: approval.agentId,
          resolution: decision.resolution,
        },
      },
    });

    // If approved, resume execution
    if (newStatus === "APPROVED") {
      await this.resumeExecutionAfterApproval(approval);
    }

    return true;
  }

  private static async resumeExecutionAfterApproval(approval: AIAgentApproval): Promise<void> {
    // Update the execution step to continue
    if (approval.stepId) {
      await db.aIAgentExecutionStep.update({
        where: { id: approval.stepId },
        data: { status: "RUNNING" },
      });
    }

    // Update execution status
    await db.aIAgentExecution.update({
      where: { id: approval.executionId },
      data: { status: "RUNNING" },
    });
  }

  static async cancelApproval(approvalId: string, userId: string): Promise<boolean> {
    const approval = await db.aIAgentApproval.findUnique({
      where: { id: approvalId },
    });

    if (!approval) {
      throw new Error("Approval not found");
    }

    if (approval.status !== "PENDING") {
      throw new Error(`Cannot cancel approval with status: ${approval.status}`);
    }

    await db.aIAgentApproval.update({
      where: { id: approvalId },
      data: { status: "CANCELLED" },
    });

    await db.activityLog.create({
      data: {
        workspaceId: approval.workspaceId,
        userId,
        action: "approval.cancelled",
        entityType: "AIAgentApproval",
        entityId: approvalId,
        metadata: { actionType: approval.actionType },
      },
    });

    return true;
  }

  static async cleanupExpiredApprovals(): Promise<number> {
    const result = await db.aIAgentApproval.updateMany({
      where: {
        status: "PENDING",
        expiresAt: { lt: new Date() },
      },
      data: { status: "EXPIRED" },
    });

    return result.count;
  }

  static async validateApprovalPayload(approvalId: string, payload: Record<string, unknown>): Promise<boolean> {
    const approval = await db.aIAgentApproval.findUnique({
      where: { id: approvalId },
    });

    if (!approval) return false;

    const currentHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(payload))
      .digest("hex");

    return currentHash === approval.actionPayloadHash;
  }
}

export function createApprovalRequest(
  workspaceId: string,
  agentId: string,
  executionId: string,
  toolName: string,
  toolInput: Record<string, unknown>,
  toolDescription: string,
  requiresApproval: boolean,
  assignedRoles: string[] = ["ADMIN", "OWNER"]
): ApprovalRequest | null {
  if (!requiresApproval) return null;

  return {
    workspaceId,
    agentId,
    executionId,
    title: `Approval Required: ${toolName}`,
    description: `The agent is requesting approval to execute: ${toolDescription}`,
    actionType: toolName,
    actionPayload: toolInput,
    assignedRoles,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    metadata: { toolName, timestamp: new Date().toISOString() },
  };
}
