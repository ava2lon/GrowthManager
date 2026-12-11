import type { WorkspaceRole } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";

const roleRank: Record<WorkspaceRole, number> = {
  OWNER: 4,
  ADMIN: 3,
  MEMBER: 2,
  VIEWER: 1,
};

export function hasMinimumWorkspaceRole(
  actualRole: WorkspaceRole,
  minimumRole: WorkspaceRole,
): boolean {
  return roleRank[actualRole] >= roleRank[minimumRole];
}

export interface WorkspaceContext {
  workspace: {
    id: string;
    name: string;
    slug: string;
  };
  membership: {
    id: string;
    role: WorkspaceRole;
    userId: string;
  };
  userId: string;
}

export async function getWorkspaceContext(): Promise<WorkspaceContext | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const membership = await db.workspaceMembership.findFirst({
    where: {
      userId: session.user.id,
    },
    include: {
      workspace: {
        select: { id: true, name: true, slug: true },
      },
    },
    orderBy: { role: "desc" },
  });

  if (!membership) return null;

  return {
    workspace: membership.workspace,
    membership: {
      id: membership.id,
      role: membership.role,
      userId: membership.userId,
    },
    userId: session.user.id,
  };
}

export async function getWorkspaceContextWithWorkspaceId(
  workspaceId: string,
): Promise<WorkspaceContext | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const membership = await db.workspaceMembership.findFirst({
    where: {
      userId: session.user.id,
      workspaceId,
    },
    include: {
      workspace: {
        select: { id: true, name: true, slug: true },
      },
    },
  });

  if (!membership) return null;

  return {
    workspace: membership.workspace,
    membership: {
      id: membership.id,
      role: membership.role,
      userId: membership.userId,
    },
    userId: session.user.id,
  };
}
