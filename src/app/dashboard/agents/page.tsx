import Link from "next/link";
import { Plus, Bot, Zap, BarChart3, Settings, Search, Filter, ChevronDown, MoreHorizontal, Trash2, Copy, Edit, Archive, Eye } from "lucide-react";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";

export default async function AgentsOverviewPage() {
  const { workspace, membership } = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const [
    agentsCount,
    activeAgentsCount,
    executionsCount,
    successfulExecutionsCount,
    failedExecutionsCount,
    pendingApprovalsCount,
    totalTokensUsed,
    totalCostUsd,
  ] = await Promise.all([
    db.aIAgent.count({ where: { workspaceId: workspace.id } }),
    db.aIAgent.count({ where: { workspaceId: workspace.id, status: "ACTIVE" } }),
    db.aIAgentExecution.count({ where: { workspaceId: workspace.id } }),
    db.aIAgentExecution.count({ where: { workspaceId: workspace.id, status: "SUCCEEDED" } }),
    db.aIAgentExecution.count({ where: { workspaceId: workspace.id, status: "FAILED" } }),
    db.aIAgentApproval.count({ where: { workspaceId: workspace.id, status: "PENDING" } }),
    db.aIAgentUsage.aggregate({
      where: { workspaceId: workspace.id },
      _sum: { totalTokens: true },
    }),
    db.aIAgentUsage.aggregate({
      where: { workspaceId: workspace.id },
      _sum: { actualCostUsd: true },
    }),
  ]);

  const agents = await db.aIAgent.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { updatedAt: "desc" },
    take: 10,
    include: {
      _count: { select: { executions: true, knowledgeSources: true } },
    },
  });

  const successRate = executionsCount > 0 ? Math.round((successfulExecutionsCount / executionsCount) * 100) : 0;

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">AI Agents</h1>
          <p className="mt-2 text-sm text-slate-500">Create and manage autonomous AI agents for growth automation.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href="/dashboard/agents/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20">
              <Plus size={17} strokeWidth={2.5} /> New Agent
            </Link>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="Total Agents" value={agentsCount} icon={Bot} color="indigo" />
        <MetricCard label="Active Agents" value={activeAgentsCount} icon={Zap} color="emerald" />
        <MetricCard label="Total Executions" value={executionsCount} icon={BarChart3} color="blue" />
        <MetricCard label="Success Rate" value={`${successRate}%`} icon={BarChart3} color="purple" trend={successRate >= 80 ? "positive" : successRate >= 50 ? undefined : "negative"} />
        <MetricCard label="Pending Approvals" value={pendingApprovalsCount} icon={Zap} color="amber" subLabel={pendingApprovalsCount > 0 ? "Action required" : undefined} />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Link href="/dashboard/agents/usage" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><BarChart3 size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Usage & Costs</h3>
              <p className="text-xs text-slate-400">Tokens: {totalTokensUsed._sum.totalTokens?.toLocaleString() || 0} • Cost: ${Number(totalCostUsd._sum.actualCostUsd || 0).toFixed(2)}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-indigo-600">View usage →</span>
          </div>
        </Link>

        <Link href="/dashboard/agents/approvals" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-amber-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600"><Zap size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Approvals</h3>
              <p className="text-xs text-slate-400">{pendingApprovalsCount} pending approval{pendingApprovalsCount !== 1 ? "s" : ""}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-amber-600">View approvals →</span>
          </div>
        </Link>

        <Link href="/dashboard/agents/tools" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Zap size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Tool Registry</h3>
              <p className="text-xs text-slate-400">Manage available tools</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-emerald-600">View tools →</span>
          </div>
        </Link>

        <Link href="/dashboard/agents/knowledge" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-purple-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-purple-50 text-purple-600"><BarChart3 size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Knowledge Sources</h3>
              <p className="text-xs text-slate-400">Manage agent knowledge</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-purple-600">View knowledge →</span>
          </div>
        </Link>

        <Link href="/dashboard/agents/settings" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-slate-50 text-slate-600"><Settings size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Settings</h3>
              <p className="text-xs text-slate-400">Configure agent platform</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Open settings →</span>
          </div>
        </Link>
      </div>

      {agents.length > 0 && (
        <div className="mt-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Recent Agents</h2>
            <Link href="/dashboard/agents" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">View all agents →</Link>
          </div>
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Agent</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden md:table-cell">Purpose</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Model</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden md:table-cell">Executions</th>
                  <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500 pr-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {agents.map((agent) => (
                  <tr key={agent.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-4">
                      <Link href={`/dashboard/agents/${agent.id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                        {agent.name}
                      </Link>
                      <p className="text-xs text-slate-400 truncate max-w-xs mt-0.5">{agent.description || "No description"}</p>
                    </td>
                    <td className="px-5 py-4 hidden md:table-cell">
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        {agent.purpose.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-5 py-4 hidden lg:table-cell text-sm text-slate-500">
                      {agent.modelProvider} / {agent.modelName}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        agent.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" :
                        agent.status === "ARCHIVED" ? "bg-slate-50 text-slate-700" :
                        "bg-amber-50 text-amber-700"
                      }`}>
                        {agent.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 hidden md:table-cell text-sm text-slate-500">
                      {agent._count.executions}
                    </td>
                    <td className="px-5 py-4 text-right pr-5">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/dashboard/agents/${agent.id}`} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition" title="View">
                          <Eye size={16} />
                        </Link>
                        {canManage && (
                          <>
                            <Link href={`/dashboard/agents/${agent.id}/edit`} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition" title="Edit">
                              <Edit size={16} />
                            </Link>
                            <Link href={`/dashboard/agents/${agent.id}/executions`} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition" title="Executions">
                              <BarChart3 size={16} />
                            </Link>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, color, trend, subLabel }: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  color: string;
  trend?: "positive" | "negative";
  subLabel?: string;
}) {
  const colorMap: Record<string, { bg: string; text: string; iconBg: string }> = {
    indigo: { bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100" },
    emerald: { bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100" },
    amber: { bg: "bg-amber-50", text: "text-amber-600", iconBg: "bg-amber-100" },
    blue: { bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100" },
    red: { bg: "bg-red-50", text: "text-red-600", iconBg: "bg-red-100" },
    purple: { bg: "bg-purple-50", text: "text-purple-600", iconBg: "bg-purple-100" },
    orange: { bg: "bg-orange-50", text: "text-orange-600", iconBg: "bg-orange-100" },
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
