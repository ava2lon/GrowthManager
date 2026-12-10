import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import KnowledgeClient from "./KnowledgeClient";

export const metadata: Metadata = {
  title: "Agent Knowledge",
};

export default async function KnowledgePage() {
  const { workspace, membership } = await requireWorkspaceContext();

  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  return <KnowledgeClient workspaceId={workspace.id} canManage={canManage} />;
}
