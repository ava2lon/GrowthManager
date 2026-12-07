import Link from "next/link";
import {Plus,Search,Target,DollarSign,Tag,Users,FileText,Settings,Mail,Shield} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function CrmSettingsPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const [leadSourcesCount, tagsCount, pipelinesCount] = await Promise.all([
    db.leadSource.count({where: {workspaceId: workspace.id}}),
    db.contactTag.count({where: {workspaceId: workspace.id}}),
    db.pipeline.count({where: {workspaceId: workspace.id, isActive: true}}),
  ]);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Settings</h1>
          <p className="mt-2 text-sm text-slate-500">Configure CRM settings for {workspace.name}.</p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Target size={20} className="text-indigo-600" /> Lead Sources</h2>
          <p className="mt-2 text-sm text-slate-500">Manage lead sources and attribution.</p>
          <p className="mt-4 text-3xl font-bold text-slate-950">{leadSourcesCount}</p>
          {canManage && (
            <Link href="/dashboard/crm/lead-sources" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage lead sources →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Tag size={20} className="text-indigo-600" /> Contact Tags</h2>
          <p className="mt-2 text-sm text-slate-500">Organize contacts with custom tags.</p>
          <p className="mt-4 text-3xl font-bold text-slate-950">{tagsCount}</p>
          {canManage && (
            <Link href="/dashboard/crm/tags" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage tags →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><DollarSign size={20} className="text-indigo-600" /> Pipelines</h2>
          <p className="mt-2 text-sm text-slate-500">Configure sales pipelines and stages.</p>
          <p className="mt-4 text-3xl font-bold text-slate-950">{pipelinesCount}</p>
          {canManage && (
            <Link href="/dashboard/crm/pipelines" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage pipelines →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Users size={20} className="text-indigo-600" /> Team Access</h2>
          <p className="mt-2 text-sm text-slate-500">Control who can access CRM features.</p>
          {canManage && (
            <Link href="/dashboard/team" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage team →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><FileText size={20} className="text-indigo-600" /> Forms</h2>
          <p className="mt-2 text-sm text-slate-500">Manage lead capture forms.</p>
          {canManage && (
            <Link href="/dashboard/crm/forms" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage forms →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Shield size={20} className="text-indigo-600" /> Permissions</h2>
          <p className="mt-2 text-sm text-slate-500">Configure role-based CRM permissions.</p>
          {canManage && (
            <Link href="/dashboard/settings" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Configure permissions →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Mail size={20} className="text-indigo-600" /> Notifications</h2>
          <p className="mt-2 text-sm text-slate-500">Configure CRM notification preferences.</p>
          {canManage && (
            <Link href="/dashboard/notifications" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Configure notifications →</Link>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Settings size={20} className="text-indigo-600" /> Integrations</h2>
          <p className="mt-2 text-sm text-slate-500">Connect external CRM tools.</p>
          {canManage && (
            <Link href="/dashboard/integrations" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage integrations →</Link>
          )}
        </section>
      </div>
    </div>
  );
}
