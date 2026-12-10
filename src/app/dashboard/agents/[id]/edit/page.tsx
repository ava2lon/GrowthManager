import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import AgentEditClient from "./AgentEditClient";

export const metadata: Metadata = {
  title: "Edit AI Agent",
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AgentEditPage({ params }: Props) {
  const { workspace, membership } = await requireWorkspaceContext();
  
  if (!hasMinimumWorkspaceRole(membership.role, "MEMBER")) {
    redirect("/dashboard/agents");
  }

  const { id } = await params;

  const agent = await db.aIAgent.findFirst({
    where: { id, workspaceId: workspace.id },
  });

  if (!agent) notFound();

  return <AgentEditClient agent={agent} workspaceId={workspace.id} />;
}
