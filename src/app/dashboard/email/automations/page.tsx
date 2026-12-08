import Link from "next/link";
import {Plus, Zap, Play, Pause, Search, MoreHorizontal, Edit2, Trash2, Settings} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

const STATUS_COLORS: Record<string, {bg: string; text: string; dot: string}> = {
  ACTIVE: {bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500"},
  PAUSED: {bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500"},
  DRAFT: {bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400"},
  ARCHIVED: {bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400"},
};

const TRIGGER_LABELS: Record<string, string> = {
  CONTACT_SUBSCRIBED: "Contact Subscribed",
  CONTACT_ADDED_TO_LIST: "Added to List",
  CONTACT_TAG_ADDED: "Tag Added",
  FORM_SUBMITTED: "Form Submitted",
  WEBSITE_VISIT: "Website Visit",
  CAMPAIGN_OPENED: "Campaign Opened",
  CAMPAIGN_CLICKED: "Campaign Clicked",
  DEAL_STAGE_CHANGED: "Deal Stage Changed",
  CUSTOM_EVENT: "Custom Event",
};

export default async function AutomationsPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const automations = await db.emailAutomation.findMany({
    where: {workspaceId: workspace.id},
    orderBy: {updatedAt: "desc"},
    take: 50,
    select: {
      id: true,
      name: true,
      description: true,
      triggerType: true,
      status: true,
      executionCount: true,
      lastExecutedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const stats = await Promise.all([
    db.emailAutomation.count({where: {workspaceId: workspace.id, status: "ACTIVE"}}),
    db.emailAutomation.count({where: {workspaceId: workspace.id, status: "PAUSED"}}),
    db.emailAutomation.count({where: {workspaceId: workspace.id, status: "DRAFT"}}),
  ]);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-pink-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Automations</h1>
          <p className="mt-2 text-sm text-slate-500">Build automated email workflows triggered by contact actions.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href="/dashboard/email/automations/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-pink-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-pink-700 focus:outline-none focus:ring-4 focus:ring-pink-500/20">
              <Plus size={17} strokeWidth={2.5} /> New Automation
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <StatusFilterChip label="All" count={automations.length} active color="indigo" />
        <StatusFilterChip label="Active" count={stats[0]} color="emerald" />
        <StatusFilterChip label="Paused" count={stats[1]} color="amber" />
        <StatusFilterChip label="Draft" count={stats[2]} color="slate" />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Automation</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden md:table-cell">Trigger</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Executions</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Last Run</th>
              <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {automations.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <Zap size={32} className="text-slate-300" />
                    <p>No automations yet</p>
                    {canManage && (
                      <Link href="/dashboard/email/automations/new" className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-pink-600 hover:text-pink-700">
                        <Plus size={14} /> Create your first automation
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              automations.map((automation) => (
                <tr key={automation.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <Link href={`/dashboard/email/automations/${automation.id}`} className="font-medium text-slate-900 hover:text-pink-600">
                      {automation.name}
                    </Link>
                    {automation.description && (
                      <p className="mt-1 text-sm text-slate-500 truncate max-w-xs">{automation.description}</p>
                    )}
                  </td>
                  <td className="px-5 py-4 hidden md:table-cell text-sm text-slate-500">
                    {TRIGGER_LABELS[automation.triggerType] || automation.triggerType}
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={automation.status} />
                  </td>
                  <td className="px-5 py-4 hidden lg:table-cell text-sm text-slate-500">
                    {automation.executionCount.toLocaleString()}
                  </td>
                  <td className="px-5 py-4 hidden lg:table-cell text-sm text-slate-500">
                    {automation.lastExecutedAt
                      ? new Date(automation.lastExecutedAt).toLocaleDateString()
                      : "Never"}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/dashboard/email/automations/${automation.id}`}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                        title="View"
                      >
                        <Settings size={16} />
                      </Link>
                      {canManage && (
                        <>
                          <Link
                            href={`/dashboard/email/automations/${automation.id}/edit`}
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                            title="Edit"
                          >
                            <Edit2 size={16} />
                          </Link>
                          {automation.status === "ACTIVE" && (
                            <button className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition" title="Pause">
                              <Pause size={16} />
                            </button>
                          )}
                          {automation.status === "PAUSED" && (
                            <button className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition" title="Activate">
                              <Play size={16} />
                            </button>
                          )}
                          <Link
                            href={`/dashboard/email/automations/${automation.id}/delete`}
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-red-600 transition"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </Link>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusBadge({status}: {status: string}) {
  const colors = STATUS_COLORS[status] || STATUS_COLORS.DRAFT;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${colors.bg} ${colors.text}`}>
      <span className={`size-1.5 rounded-full ${colors.dot}`} />
      {status}
    </span>
  );
}

function StatusFilterChip({label, count, active, color}: {label: string; count: number; active?: boolean; color: string}) {
  const colorMap: Record<string, {bg: string; text: string; activeBg: string; activeText: string}> = {
    indigo: {bg: "bg-indigo-50", text: "text-indigo-700", activeBg: "bg-indigo-600", activeText: "text-white"},
    emerald: {bg: "bg-emerald-50", text: "text-emerald-700", activeBg: "bg-emerald-600", activeText: "text-white"},
    amber: {bg: "bg-amber-50", text: "text-amber-700", activeBg: "bg-amber-600", activeText: "text-white"},
    slate: {bg: "bg-slate-100", text: "text-slate-700", activeBg: "bg-slate-600", activeText: "text-white"},
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${active ? `${c.activeBg} ${c.activeText}` : `${c.bg} ${c.text}`}`}>
      {label}
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? "bg-white/20" : "bg-white"}`}>{count}</span>
    </span>
  );
}
