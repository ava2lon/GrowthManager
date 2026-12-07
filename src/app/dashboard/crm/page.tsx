import Link from "next/link";
import {Plus,Users,Target,TrendingUp,DollarSign,Clock,ArrowUpRight,ArrowDownRight} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function CrmOverviewPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const [
    contactsCount,
    leadsCount,
    dealsCount,
    openDealsCount,
    wonDealsCount,
    lostDealsCount,
    totalPipelineValue,
    tasksDueCount,
    overdueTasksCount,
  ] = await Promise.all([
    db.contact.count({where: {workspaceId: workspace.id, isDeleted: false}}),
    db.lead.count({where: {workspaceId: workspace.id, isDeleted: false}}),
    db.deal.count({where: {workspaceId: workspace.id, isDeleted: false}}),
    db.deal.count({where: {workspaceId: workspace.id, isDeleted: false, status: "OPEN"}}),
    db.deal.count({where: {workspaceId: workspace.id, isDeleted: false, status: "WON"}}),
    db.deal.count({where: {workspaceId: workspace.id, isDeleted: false, status: "LOST"}}),
    db.deal.aggregate({where: {workspaceId: workspace.id, isDeleted: false, status: "OPEN"}, _sum: {value: true}}),
    db.cRMTask.count({where: {workspaceId: workspace.id, status: {in: ["PENDING", "IN_PROGRESS"]}, dueAt: {not: null}}}),
    db.cRMTask.count({where: {workspaceId: workspace.id, status: {in: ["PENDING", "IN_PROGRESS"]}, dueAt: {lt: new Date()}}}),
  ]);

  const winRate = dealsCount > 0 ? Math.round((wonDealsCount / dealsCount) * 100) : 0;

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">CRM</h1>
          <p className="mt-2 text-sm text-slate-500">Manage contacts, leads, deals, and pipelines in {workspace.name}.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href="/dashboard/crm/contacts/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20">
              <Plus size={17} strokeWidth={2.5} /> Add contact
            </Link>
          )}
          {canManage && (
            <Link href="/dashboard/crm/leads/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/20">
              <Plus size={17} strokeWidth={2.5} /> Add lead
            </Link>
          )}
          {canManage && (
            <Link href="/dashboard/crm/deals/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 focus:outline-none focus:ring-4 focus:ring-amber-500/20">
              <Plus size={17} strokeWidth={2.5} /> Add deal
            </Link>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Contacts" value={contactsCount} icon={Users} color="indigo" />
        <MetricCard label="Leads" value={leadsCount} icon={Target} color="emerald" />
        <MetricCard label="Open Deals" value={openDealsCount} icon={DollarSign} color="amber" />
        <MetricCard label="Pipeline Value" value={`$${(totalPipelineValue._sum.value || 0).toLocaleString()}`} icon={TrendingUp} color="blue" />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Won Deals" value={wonDealsCount} icon={ArrowUpRight} color="emerald" trend="positive" />
        <MetricCard label="Lost Deals" value={lostDealsCount} icon={ArrowDownRight} color="red" trend="negative" />
        <MetricCard label="Win Rate" value={`${winRate}%`} icon={TrendingUp} color="purple" />
        <MetricCard label="Tasks Due" value={tasksDueCount} icon={Clock} color="orange" subLabel={overdueTasksCount > 0 ? `${overdueTasksCount} overdue` : undefined} />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Link href="/dashboard/crm/leads" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Target size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Recent Leads</h3>
              <p className="text-xs text-slate-400">View and manage leads</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-indigo-600">View all leads →</span>
          </div>
        </Link>

        <Link href="/dashboard/crm/deals" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-amber-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600"><DollarSign size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Deals Pipeline</h3>
              <p className="text-xs text-slate-400">Manage deals and stages</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-amber-600">View pipeline →</span>
          </div>
        </Link>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Link href="/dashboard/crm/contacts" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Users size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Contacts</h3>
              <p className="text-xs text-slate-400">Manage all contacts</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-indigo-600">View contacts →</span>
          </div>
        </Link>

        <Link href="/dashboard/crm/tasks" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-orange-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-orange-50 text-orange-600"><Clock size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Tasks & Activities</h3>
              <p className="text-xs text-slate-400">Track tasks and follow-ups</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-orange-600">View tasks →</span>
          </div>
        </Link>
      </div>
    </div>
  );
}

function MetricCard({label, value, icon: Icon, color, trend, subLabel}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{size?: number; strokeWidth?: number; className?: string}>;
  color: string;
  trend?: "positive" | "negative";
  subLabel?: string;
}) {
  const colorMap: Record<string, {bg: string; text: string; iconBg: string}> = {
    indigo: {bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100"},
    emerald: {bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100"},
    amber: {bg: "bg-amber-50", text: "text-amber-600", iconBg: "bg-amber-100"},
    blue: {bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100"},
    red: {bg: "bg-red-50", text: "text-red-600", iconBg: "bg-red-100"},
    purple: {bg: "bg-purple-50", text: "text-purple-600", iconBg: "bg-purple-100"},
    orange: {bg: "bg-orange-50", text: "text-orange-600", iconBg: "bg-orange-100"},
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <div className={`rounded-2xl border border-slate-200 ${c.bg} p-5 shadow-sm`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase {c.text}">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
          {subLabel && <p className="mt-1 text-xs text-slate-500">{subLabel}</p>}
        </div>
        <span className={`grid size-12 place-items-center rounded-xl ${c.iconBg}`}>
          <Icon size={20} className={c.text} />
        </span>
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1 text-xs font-medium">
          <span className={trend === "positive" ? "text-emerald-600" : "text-red-600"}>
            {trend === "positive" ? "↑" : "↓"} {trend === "positive" ? "Positive" : "Negative"}
          </span>
        </div>
      )}
    </div>
  );
}
