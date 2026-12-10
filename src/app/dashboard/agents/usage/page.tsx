import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import UsageClient from "./UsageClient";

export const metadata: Metadata = {
  title: "Agent Usage & Costs",
};

export default async function UsagePage() {
  const { workspace, membership } = await requireWorkspaceContext();

  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  return <UsageClient workspaceId={workspace.id} canManage={canManage} />;
}
