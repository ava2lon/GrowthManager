import {requireWorkspaceRole} from "@/lib/workspace";
import {db} from "@/lib/db";
import N8nSettingsForm from "./n8n-settings-form";

export default async function N8nSettingsPage() {
  const {workspace} = await requireWorkspaceRole("ADMIN");
  const n8n = await db.integration.findFirst({
    where: {workspaceId: workspace.id, provider: "n8n"},
    select: {
      syncEnabled: true,
      syncIntervalMinutes: true,
      retentionDays: true,
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">n8n Settings</h1>
        <p className="text-slate-600">Configure workspace n8n synchronization behavior.</p>
      </div>
      <N8nSettingsForm
        initialSettings={{
          syncEnabled: n8n?.syncEnabled ?? false,
          syncIntervalMinutes: n8n?.syncIntervalMinutes ?? 60,
          retentionDays: n8n?.retentionDays ?? 30,
        }}
      />
    </div>
  );
}
