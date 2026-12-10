import { Metadata } from "next";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import SettingsClient from "./SettingsClient";

export const metadata: Metadata = {
  title: "Agent Settings",
};

export default async function SettingsPage() {
  const { workspace, membership } = await requireWorkspaceContext();

  if (!hasMinimumWorkspaceRole(membership.role, "ADMIN")) {
    return <SettingsClient workspaceId={workspace.id} canManage={false} />;
  }

  return <SettingsClient workspaceId={workspace.id} canManage={true} />;
}
