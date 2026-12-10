import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import AgentDetailClient from "./AgentDetailClient";

export const metadata: Metadata = {
  title: "AI Agent Details",
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AgentDetailPage({ params }: Props) {
  const { workspace, membership } = await requireWorkspaceContext();
  const { id } = await params;

  const agent = await db.aIAgent.findFirst({
    where: { id, workspaceId: workspace.id },
    include: {
      _count: { select: { executions: true, knowledgeSources: true, memories: true, schedules: true, triggers: true } },
      executions: { take: 5, orderBy: { createdAt: "desc" }, include: { _count: { select: { steps: true } } } },
    },
  });

  if (!agent) notFound();

  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  return <AgentDetailClient agent={agent} canManage={canManage} workspaceId={workspace.id} />;
}
