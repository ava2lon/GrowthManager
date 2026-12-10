import {db} from "@/lib/db";
import {getWorkspaceContext, WorkspaceContext} from "@/lib/workspace-access";
import {WorkspaceRole} from "@prisma/client";

export interface SEOWorkspaceContext extends WorkspaceContext {
  seoProjectId?: string;
  seoPropertyId?: string;
}

export async function getSEOProjectWorkspaceContext(
  projectId: string
): Promise<SEOWorkspaceContext | null> {
  const context = await getWorkspaceContext();
  if (!context) return null;

  const project = await db.sEOProject.findUnique({
    where: {id: projectId},
    select: {workspaceId: true},
  });

  if (!project || project.workspaceId !== context.workspace.id) {
    return null;
  }

  return {...context, seoProjectId: projectId};
}

export async function getSEOPropertyWorkspaceContext(
  propertyId: string
): Promise<SEOWorkspaceContext | null> {
  const context = await getWorkspaceContext();
  if (!context) return null;

  const property = await db.sEOProperty.findUnique({
    where: {id: propertyId},
    select: {workspaceId: true, projectId: true},
  });

  if (!property || property.workspaceId !== context.workspace.id) {
    return null;
  }

  return {
    ...context,
    seoProjectId: property.projectId,
    seoPropertyId: propertyId,
  };
}

export async function getSEOKeywordWorkspaceContext(
  keywordId: string
): Promise<SEOWorkspaceContext | null> {
  const context = await getWorkspaceContext();
  if (!context) return null;

  const keyword = await db.sEOKeyword.findUnique({
    where: {id: keywordId},
    select: {workspaceId: true, projectId: true, propertyId: true},
  });

  if (!keyword || keyword.workspaceId !== context.workspace.id) {
    return null;
  }

  return {
    ...context,
    seoProjectId: keyword.projectId,
    seoPropertyId: keyword.propertyId ?? undefined,
  };
}

export function seoRoleCanManage(role: WorkspaceRole): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function seoRoleCanView(role: WorkspaceRole): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "MEMBER" || role === "VIEWER";
}

export function seoRoleCanExecute(role: WorkspaceRole): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "MEMBER";
}

export async function verifySEOProjectAccess(
  projectId: string,
  minimumRole: WorkspaceRole = "MEMBER"
): Promise<SEOWorkspaceContext | null> {
  const context = await getSEOProjectWorkspaceContext(projectId);
  if (!context) return null;

  if (!hasMinimumWorkspaceRole(context.membership.role, minimumRole)) {
    return null;
  }

  return context;
}

export async function verifySEOPropertyAccess(
  propertyId: string,
  minimumRole: WorkspaceRole = "MEMBER"
): Promise<SEOWorkspaceContext | null> {
  const context = await getSEOPropertyWorkspaceContext(propertyId);
  if (!context) return null;

  if (!hasMinimumWorkspaceRole(context.membership.role, minimumRole)) {
    return null;
  }

  return context;
}

function hasMinimumWorkspaceRole(
  actualRole: WorkspaceRole,
  minimumRole: WorkspaceRole
): boolean {
  const roleRank: Record<WorkspaceRole, number> = {
    OWNER: 4,
    ADMIN: 3,
    MEMBER: 2,
    VIEWER: 1,
  };
  return roleRank[actualRole] >= roleRank[minimumRole];
}
