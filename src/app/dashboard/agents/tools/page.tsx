import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import ToolsClient from "./ToolsClient";

export const metadata: Metadata = {
  title: "Agent Tools",
};

export default async function ToolsPage() {
  const { workspace, membership } = await requireWorkspaceContext();

  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  return <ToolsClient workspaceId={workspace.id} canManage={canManage} />;
}
