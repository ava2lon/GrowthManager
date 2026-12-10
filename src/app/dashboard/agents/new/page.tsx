import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { redirect } from "next/navigation";
import AgentsNewPageClient from "./AgentsNewPageClient";

export const metadata: Metadata = {
  title: "New AI Agent",
};

export default async function AgentsNewPage() {
  const { workspace, membership } = await requireWorkspaceContext();
  
  if (!hasMinimumWorkspaceRole(membership.role, "MEMBER")) {
    redirect("/dashboard/agents");
  }

  return <AgentsNewPageClient workspaceId={workspace.id} />;
}
