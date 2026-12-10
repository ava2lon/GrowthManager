import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import AgentExecutionsClient from "./AgentExecutionsClient";

export const metadata: Metadata = {
  title: "Agent Executions",
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AgentExecutionsPage({ params }: Props) {
  const { workspace, membership } = await requireWorkspaceContext();
  const { id } = await params;

  const agent = await db.aIAgent.findFirst({
    where: { id, workspaceId: workspace.id },
  });

  if (!agent) notFound();

  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  return <AgentExecutionsClient agent={agent} canManage={canManage} workspaceId={workspace.id} />;
}
