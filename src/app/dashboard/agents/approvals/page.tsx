import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import ApprovalsClient from "./ApprovalsClient";

export const metadata: Metadata = {
  title: "Agent Approvals",
};

export default async function ApprovalsPage() {
  const { workspace, membership } = await requireWorkspaceContext();

  if (!hasMinimumWorkspaceRole(membership.role, "MEMBER")) {
    return <ApprovalsClient workspaceId={workspace.id} userId={membership.userId} userRole={membership.role} canManage={false} />;
  }

  return <ApprovalsClient workspaceId={workspace.id} userId={membership.userId} userRole={membership.role} canManage={true} />;
}
