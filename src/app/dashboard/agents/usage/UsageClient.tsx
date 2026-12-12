"use client";

import { useState, useEffect } from "react";
import { ArrowLeft, BarChart3, DollarSign, TrendingUp, TrendingDown, RefreshCw, Filter, ChevronDown, Calendar } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

const numericValueSchema = z.union([z.number(), z.string()]);
const usageDataSchema = z.object({
  usage: z.array(z.object({
    id: z.string(),
    periodStart: z.string(),
    periodEnd: z.string(),
    executionCount: z.number(),
    successCount: z.number(),
    failureCount: z.number(),
    totalTokens: z.number().nullable(),
    actualCostUsd: numericValueSchema,
    toolCallCount: z.number(),
    agent: z.object({ id: z.string(), name: z.string(), purpose: z.string() }).nullable(),
  })),
  budgets: z.array(z.object({
    id: z.string(),
    tokenLimit: z.number().nullable(),
    tokensUsed: z.number(),
    costLimitUsd: numericValueSchema.nullable(),
    costUsedUsd: numericValueSchema,
    periodType: z.string(),
    periodStart: z.string(),
    agent: z.object({ id: z.string(), name: z.string() }).nullable(),
  })),
  totals: z.object({
    totalTokens: z.number(),
    totalCost: z.number(),
    totalExecutions: z.number(),
    successCount: z.number(),
    failureCount: z.number(),
  }),
});
const usageResponseSchema = z.object({
  data: usageDataSchema,
  meta: z.object({ totalPages: z.number(), total: z.number() }),
});
type UsageData = z.infer<typeof usageDataSchema>;
interface UsageClientProps {
  workspaceId: string;
  canManage: boolean;
}

export default function UsageClient({ workspaceId, canManage }: UsageClientProps) {
  const [data, setData] = useState<UsageData>({ usage: [], budgets: [], totals: { totalTokens: 0, totalCost: 0, totalExecutions: 0, successCount: 0, failureCount: 0 } });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [periodFilter, setPeriodFilter] = useState("");
  const [agentFilter, setAgentFilter] = useState("");

  const fetchUsage = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
      });
      if (periodFilter) params.set("periodType", periodFilter);
      if (agentFilter) params.set("agentId", agentFilter);
      
      const response = await fetch(`/api/v1/agents/usage?${params}`);
      const parsed = usageResponseSchema.safeParse(await response.json());
      if (response.ok && parsed.success) {
        setData(parsed.data.data);
        setTotalPages(parsed.data.meta.totalPages);
        setTotal(parsed.data.meta.total);
      }
    } catch (err) {
      console.error("Failed to fetch usage:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsage();
  }, [page, periodFilter, agentFilter]);

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Usage & Costs</h1>
          <p className="mt-1 text-sm text-slate-500">Monitor agent token usage and costs</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={fetchUsage} disabled={loading} className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <MetricCard label="Total Tokens" value={data.totals?.totalTokens?.toLocaleString() || 0} icon={BarChart3} color="indigo" />
        <MetricCard label="Total Cost" value={`$${Number(data.totals?.totalCost || 0).toFixed(2)}`} icon={DollarSign} color="emerald" />
        <MetricCard label="Total Executions" value={data.totals?.totalExecutions || 0} icon={TrendingUp} color="blue" />
        <MetricCard label="Success Rate" value={`${data.totals?.totalExecutions > 0 ? Math.round((data.totals?.successCount || 0) / data.totals.totalExecutions * 100) : 0}%`} icon={TrendingUp} color="purple" />
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-3">
            <select value={periodFilter} onChange={e => { setPeriodFilter(e.target.value); setPage(1); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none">
              <option value="">All Periods</option>
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
            </select>
            <select value={agentFilter} onChange={e => { setAgentFilter(e.target.value); setPage(1); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none w-48">
              <option value="">All Agents</option>
            </select>
          </div>
          <div className="text-sm text-slate-500">Page {page} of {totalPages} ({total} total)</div>
        </div>
      </div>

      {/* Usage Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading usage data...</div>
        ) : data.usage?.length > 0 ? (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Period</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Agent</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Type</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Executions</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Success / Fail</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Tokens</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Cost</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Tool Calls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.usage.map((usage) => (
                <tr key={usage.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4 text-sm text-slate-500">{new Date(usage.periodStart).toLocaleDateString()} - {new Date(usage.periodEnd).toLocaleDateString()}</td>
                  <td className="px-5 py-4">
                    {usage.agent ? (
                      <Link href={`/dashboard/agents/${usage.agent.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{usage.agent.name}</Link>
                    ) : (
                      <span className="text-slate-400">Workspace</span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-indigo-50 text-indigo-700">{new Date(usage.periodStart).toLocaleDateString()} – {new Date(usage.periodEnd).toLocaleDateString()}</span>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-500">{usage.executionCount}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-600">{usage.successCount}</span>
                      <span className="text-slate-300">/</span>
                      <span className="text-red-600">{usage.failureCount}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-500">{usage.totalTokens?.toLocaleString() || 0}</td>
                  <td className="px-5 py-4 text-sm text-slate-500">${Number(usage.actualCostUsd || 0).toFixed(4)}</td>
                  <td className="px-5 py-4 text-sm text-slate-500">{usage.toolCallCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center">
            <p className="text-slate-500">No usage data found</p>
            <p className="text-sm text-slate-400 mt-1">Execute agents to see usage statistics</p>
          </div>
        )}
      </div>

      {/* Budgets */}
      {data.budgets?.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Budget Alerts</h2>
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Agent</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Period</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Token Limit</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Tokens Used</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Cost Limit</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Cost Used</th>
                  <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.budgets.map((budget) => {
                  const tokenPercent = budget.tokenLimit ? (budget.tokensUsed / budget.tokenLimit) * 100 : 0;
                  const costPercent = budget.costLimitUsd ? (Number(budget.costUsedUsd) / Number(budget.costLimitUsd)) * 100 : 0;
                  const isOver = tokenPercent >= 100 || costPercent >= 100;
                  const isWarning = tokenPercent >= 80 || costPercent >= 80;
                  return (
                    <tr key={budget.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">{budget.agent?.name || "Workspace"}</td>
                      <td className="px-5 py-4 text-sm text-slate-500">{budget.periodType} ({new Date(budget.periodStart).toLocaleDateString()})</td>
                      <td className="px-5 py-4 text-sm text-slate-500">{budget.tokenLimit?.toLocaleString() || "Unlimited"}</td>
                      <td className="px-5 py-4 text-sm text-slate-900">{budget.tokensUsed?.toLocaleString() || 0}</td>
                      <td className="px-5 py-4 text-sm text-slate-500">${Number(budget.costLimitUsd || 0).toFixed(2)}</td>
                      <td className="px-5 py-4 text-sm text-slate-900">${Number(budget.costUsedUsd || 0).toFixed(2)}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${isOver ? "bg-red-50 text-red-700" : isWarning ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                          {isOver ? "Over Limit" : isWarning ? "Warning" : "OK"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>; color: string }) {
  const colorMap: Record<string, { bg: string; text: string; iconBg: string }> = {
    indigo: { bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100" },
    emerald: { bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100" },
    blue: { bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100" },
    purple: { bg: "bg-purple-50", text: "text-purple-600", iconBg: "bg-purple-100" },
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <div className={`rounded-2xl border border-slate-200 ${c.bg} p-5 shadow-sm`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase {c.text}">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <span className={`grid size-12 place-items-center rounded-xl ${c.iconBg}`}>
          <Icon size={20} className={c.text} />
        </span>
      </div>
    </div>
  );
}
