"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Filter, Search, ChevronDown, Eye, Download, RotateCcw } from "lucide-react";
import Link from "next/link";
import type { AIAgent, Prisma } from "@prisma/client";

interface AgentExecutionsClientProps {
  agent: AIAgent;
  canManage: boolean;
  workspaceId: string;
}

export default function AgentExecutionsClient({ agent, canManage, workspaceId }: AgentExecutionsClientProps) {
  const router = useRouter();
  type AgentExecution = Prisma.AIAgentExecutionGetPayload<{ include: { steps: true; _count: { select: { toolExecutions: true; approvals: true; steps: true } } } }>;
  const [executions, setExecutions] = useState<AgentExecution[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchExecutions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
      });
      if (statusFilter) params.set("status", statusFilter);
      
      const response = await fetch(`/api/v1/agents/${agent.id}/executions?${params}`);
      const data = await response.json();
      if (response.ok) {
        setExecutions(data.data);
        setTotalPages(data.meta.totalPages);
        setTotal(data.meta.total);
      }
    } catch (err) {
      console.error("Failed to fetch executions:", err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "SUCCEEDED": return "bg-emerald-50 text-emerald-700";
      case "FAILED": return "bg-red-50 text-red-700";
      case "RUNNING": return "bg-blue-50 text-blue-700";
      case "WAITING_APPROVAL": return "bg-amber-50 text-amber-700";
      case "WAITING_TOOL": return "bg-purple-50 text-purple-700";
      case "CANCELLED": return "bg-slate-50 text-slate-700";
      case "PARTIAL": return "bg-amber-50 text-amber-700";
      default: return "bg-slate-50 text-slate-700";
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href={`/dashboard/agents/${agent.id}`} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Executions</h1>
          <p className="mt-1 text-sm text-slate-500">Execution history for {agent.name}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search executions..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setPage(1); }}
                className="w-64 pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="RUNNING">Running</option>
              <option value="WAITING_APPROVAL">Waiting Approval</option>
              <option value="WAITING_TOOL">Waiting Tool</option>
              <option value="SUCCEEDED">Succeeded</option>
              <option value="FAILED">Failed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="PARTIAL">Partial</option>
            </select>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>Page {page} of {totalPages} ({total} total)</span>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1 || loading}
              className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
            >
              <ChevronDown size={16} className="rotate-180" />
            </button>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages || loading}
              className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50"
            >
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Executions Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading executions...</div>
        ) : executions.length > 0 ? (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Execution ID</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Input</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Tokens</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Cost</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Duration</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Steps</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Started</th>
                <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500 pr-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {executions.map((execution) => (
                <tr key={execution.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4 font-mono text-sm text-slate-900">{execution.id.slice(0, 12)}...</td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(execution.status)}`}>
                      {execution.status}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <pre className="text-xs text-slate-500 max-w-xs truncate font-mono">{JSON.stringify(execution.input).slice(0, 50)}...</pre>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-500">{execution.totalTokens?.toLocaleString() || 0}</td>
                  <td className="px-5 py-4 text-sm text-slate-500">${Number(execution.actualCostUsd || 0).toFixed(4)}</td>
                  <td className="px-5 py-4 text-sm text-slate-500">{execution.completedAt ? `${Math.max(0, execution.completedAt.getTime() - execution.startedAt.getTime())}ms` : "-"}</td>
                  <td className="px-5 py-4 text-sm text-slate-500">{execution._count.steps || 0}</td>
                  <td className="px-5 py-4 text-sm text-slate-500">{new Date(execution.startedAt).toLocaleString()}</td>
                  <td className="px-5 py-4 text-right pr-5">
                    <Link href={`/dashboard/agents/${agent.id}/executions/${execution.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700">
                      <Eye size={14} /> View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center">
            <p className="text-slate-500">No executions found</p>
            <p className="text-sm text-slate-400 mt-1">Execute the agent to see results here</p>
            <Link href={`/dashboard/agents/${agent.id}`} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition">
              <RotateCcw size={16} /> Execute Agent
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
