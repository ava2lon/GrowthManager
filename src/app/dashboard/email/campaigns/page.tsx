import Link from "next/link";
import {Plus, Send, Clock, CheckCircle, XCircle, PauseCircle, FileText, Search, ChevronDown, MoreHorizontal} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

const STATUS_COLORS: Record<string, {bg: string; text: string; dot: string}> = {
  DRAFT: {bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400"},
  SCHEDULED: {bg: "bg-blue-100", text: "text-blue-700", dot: "bg-blue-500"},
  SENDING: {bg: "bg-amber-100", text: "text-amber-700", dot: "bg-amber-500"},
  SENT: {bg: "bg-emerald-100", text: "text-emerald-700", dot: "bg-emerald-500"},
  PAUSED: {bg: "bg-orange-100", text: "text-orange-700", dot: "bg-orange-500"},
  CANCELLED: {bg: "bg-red-100", text: "text-red-700", dot: "bg-red-500"},
  FAILED: {bg: "bg-red-100", text: "text-red-700", dot: "bg-red-500"},
};

export default async function CampaignsPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const campaigns = await db.emailCampaign.findMany({
    where: {workspaceId: workspace.id},
    orderBy: {updatedAt: "desc"},
    take: 50,
    select: {
      id: true,
      name: true,
      subject: true,
      status: true,
      listId: true,
      totalRecipients: true,
      sentCount: true,
      deliveredCount: true,
      openedCount: true,
      clickedCount: true,
      scheduledAt: true,
      sentAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const stats = await Promise.all([
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "DRAFT"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "SCHEDULED"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "SENDING"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "SENT"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "PAUSED"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "FAILED"}}),
  ]);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Campaigns</h1>
          <p className="mt-2 text-sm text-slate-500">Create, schedule, and track email campaigns.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href="/dashboard/email/campaigns/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20">
              <Plus size={17} strokeWidth={2.5} /> New Campaign
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <StatusFilterChip label="All" count={campaigns.length} active color="indigo" />
        <StatusFilterChip label="Draft" count={stats[0]} color="slate" />
        <StatusFilterChip label="Scheduled" count={stats[1]} color="blue" />
        <StatusFilterChip label="Sending" count={stats[2]} color="amber" />
        <StatusFilterChip label="Sent" count={stats[3]} color="emerald" />
        <StatusFilterChip label="Paused" count={stats[4]} color="orange" />
        <StatusFilterChip label="Failed" count={stats[5]} color="red" />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Campaign</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden md:table-cell">Status</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Recipients</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Performance</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden xl:table-cell">Schedule</th>
              <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {campaigns.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <FileText size={32} className="text-slate-300" />
                    <p>No campaigns yet</p>
                    {canManage && (
                      <Link href="/dashboard/email/campaigns/new" className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">
                        <Plus size={14} /> Create your first campaign
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              campaigns.map((campaign) => (
                <tr key={campaign.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <Link href={`/dashboard/email/campaigns/${campaign.id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                      {campaign.name}
                    </Link>
                    <p className="mt-1 text-sm text-slate-500 truncate max-w-xs">{campaign.subject}</p>
                  </td>
                  <td className="px-5 py-4 hidden md:table-cell">
                    <StatusBadge status={campaign.status} />
                  </td>
                  <td className="px-5 py-4 hidden lg:table-cell text-sm text-slate-500">
                    {campaign.totalRecipients > 0
                      ? `${campaign.sentCount} / ${campaign.totalRecipients}`
                      : "—"}
                  </td>
                  <td className="px-5 py-4 hidden lg:table-cell">
                    <div className="flex gap-4 text-xs text-slate-500">
                      <span>{campaign.openedCount} opens</span>
                      <span>{campaign.clickedCount} clicks</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 hidden xl:table-cell text-sm text-slate-500">
                    {campaign.status === "SCHEDULED" && campaign.scheduledAt ? (
                      <span className="text-amber-600">Scheduled</span>
                    ) : campaign.status === "SENT" && campaign.sentAt ? (
                      <span className="text-emerald-600">Sent</span>
                    ) : campaign.status === "DRAFT" ? (
                      <span>Draft</span>
                    ) : (
                      <span>—</span>
                    )}
                    {campaign.scheduledAt && (
                      <div className="text-xs text-slate-400">{new Date(campaign.scheduledAt).toLocaleDateString()}</div>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/dashboard/email/campaigns/${campaign.id}`}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                        title="View details"
                      >
                        <FileText size={16} />
                      </Link>
                      {canManage && campaign.status === "DRAFT" && (
                        <Link
                          href={`/dashboard/email/campaigns/${campaign.id}/edit`}
                          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                          title="Edit"
                        >
                          <MoreHorizontal size={16} />
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {campaigns.length === 50 && (
        <div className="mt-4 text-center">
          <p className="text-sm text-slate-500">Showing 50 most recent campaigns</p>
        </div>
      )}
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
    slate: {bg: "bg-slate-100", text: "text-slate-700", activeBg: "bg-slate-600", activeText: "text-white"},
    blue: {bg: "bg-blue-50", text: "text-blue-700", activeBg: "bg-blue-600", activeText: "text-white"},
    amber: {bg: "bg-amber-50", text: "text-amber-700", activeBg: "bg-amber-600", activeText: "text-white"},
    emerald: {bg: "bg-emerald-50", text: "text-emerald-700", activeBg: "bg-emerald-600", activeText: "text-white"},
    orange: {bg: "bg-orange-50", text: "text-orange-700", activeBg: "bg-orange-600", activeText: "text-white"},
    red: {bg: "bg-red-50", text: "text-red-700", activeBg: "bg-red-600", activeText: "text-white"},
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${active ? `${c.activeBg} ${c.activeText}` : `${c.bg} ${c.text}`}`}>
      {label}
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? "bg-white/20" : "bg-white"}`}>{count}</span>
    </span>
  );
}
