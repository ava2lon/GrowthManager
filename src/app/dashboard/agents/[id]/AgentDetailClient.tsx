"use client";

import { useState } from "react";
import type { Prisma } from "@prisma/client";
import { useRouter } from "next/navigation";
import { ArrowLeft, Edit, Play, Trash2, Copy, Zap, BarChart3, Clock, Settings, ChevronDown, MoreHorizontal, Eye, ExternalLink } from "lucide-react";
import Link from "next/link";

type AgentDetail = Prisma.AIAgentGetPayload<{ include: { _count: { select: { executions: true; knowledgeSources: true; memories: true; schedules: true; triggers: true } }; executions: { take: 5; orderBy: { startedAt: "desc" }; include: { _count: { select: { steps: true } } } } } }>;
type AgentExecution = AgentDetail["executions"][number];

interface AgentDetailClientProps {
  agent: AgentDetail;
  canManage: boolean;
  workspaceId: string;
}

function getExecutionStatusColor(status: string): string {
  switch (status) {
    case "SUCCEEDED": return "bg-emerald-50 text-emerald-700";
    case "FAILED": return "bg-red-50 text-red-700";
    case "RUNNING": return "bg-blue-50 text-blue-700";
    case "WAITING_APPROVAL": return "bg-amber-50 text-amber-700";
    case "CANCELLED": return "bg-slate-50 text-slate-700";
    default: return "bg-slate-50 text-slate-700";
  }
}

export default function AgentDetailClient({ agent, canManage, workspaceId }: AgentDetailClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("overview");
  const [executing, setExecuting] = useState(false);

  const handleExecute = async () => {
    setExecuting(true);
    try {
      const response = await fetch(`/api/v1/agents/${agent.id}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: {} }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Execution failed");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Execution failed");
    } finally {
      setExecuting(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Are you sure you want to delete "${agent.name}"? This cannot be undone.`)) return;
    try {
      const response = await fetch(`/api/v1/agents/${agent.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Failed to delete agent");
      router.push("/dashboard/agents");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete agent");
    }
  };

  const tabs = [
    { id: "overview", label: "Overview", icon: Eye },
    { id: "executions", label: "Executions", icon: BarChart3 },
    { id: "tools", label: "Tools", icon: Zap },
    { id: "knowledge", label: "Knowledge", icon: Settings },
    { id: "memory", label: "Memory", icon: Clock },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ACTIVE": return "bg-emerald-50 text-emerald-700";
      case "ARCHIVED": return "bg-slate-50 text-slate-700";
      case "DISABLED": return "bg-amber-50 text-amber-700";
      default: return "bg-slate-50 text-slate-700";
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-8">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
            <div className="flex items-center gap-3 mt-1">
              <h1 className="text-3xl font-bold tracking-tight text-slate-950">{agent.name}</h1>
              <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${getStatusColor(agent.status)}`}>
                {agent.status}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-500">{agent.description || "No description"}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href={`/dashboard/agents/${agent.id}/edit`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 transition">
              <Edit size={16} /> Edit
            </Link>
          )}
          <button
            onClick={handleExecute}
            disabled={executing || agent.status !== "ACTIVE"}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {executing ? "Executing..." : "Execute"} <Play size={16} />
          </button>
          {canManage && (
            <button
              onClick={handleDelete}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition"
            >
              <Trash2 size={16} /> Delete
            </button>
          )}
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-8">
        <MetricCard label="Purpose" value={agent.purpose.replace(/_/g, " ")} icon={Zap} color="indigo" />
        <MetricCard label="Model" value={`${agent.modelProvider} / ${agent.modelName}`} icon={Settings} color="blue" />
        <MetricCard label="Executions" value={agent._count.executions} icon={BarChart3} color="emerald" />
        <MetricCard label="Knowledge Sources" value={agent._count.knowledgeSources} icon={Settings} color="purple" />
        <MetricCard label="Schedules" value={agent._count.schedules} icon={Clock} color="amber" />
      </div>

      {/* Tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 overflow-x-auto">
          <nav className="flex min-w-max" role="tablist" aria-label="Agent sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition ${
                  activeTab === tab.id
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
                }`}
              >
                <tab.icon size={16} /> {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6">
          {activeTab === "overview" && <OverviewTab agent={agent} />}
          {activeTab === "executions" && <ExecutionsTab agent={agent} />}
          {activeTab === "tools" && <ToolsTab agent={agent} />}
          {activeTab === "knowledge" && <KnowledgeTab agent={agent} />}
          {activeTab === "memory" && <MemoryTab agent={agent} />}
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>; color: string }) {
  const colorMap: Record<string, { bg: string; text: string; iconBg: string }> = {
    indigo: { bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100" },
    emerald: { bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100" },
    amber: { bg: "bg-amber-50", text: "text-amber-600", iconBg: "bg-amber-100" },
    blue: { bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100" },
    purple: { bg: "bg-purple-50", text: "text-purple-600", iconBg: "bg-purple-100" },
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <div className={`rounded-xl border border-slate-200 ${c.bg} p-4`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase {c.text}">{label}</p>
          <p className="mt-1 text-lg font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <span className={`grid size-10 place-items-center rounded-lg ${c.iconBg}`}>
          <Icon size={18} className={c.text} />
        </span>
      </div>
    </div>
  );
}

function OverviewTab({ agent }: { agent: AgentDetail }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-900">Configuration</h3>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Max Steps</dt><dd className="font-medium text-slate-900">{agent.maxSteps}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Max Duration</dt><dd className="font-medium text-slate-900">{agent.maxDurationSeconds}s</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Max Tokens</dt><dd className="font-medium text-slate-900">{agent.maxTokensPerExecution.toLocaleString()}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Max Tool Calls</dt><dd className="font-medium text-slate-900">{agent.maxToolCallsPerExecution}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Delegation</dt><dd className="font-medium text-slate-900">{agent.canDelegate ? `Enabled (depth ${agent.maxDelegationDepth})` : "Disabled"}</dd></div>
          </dl>
        </div>
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-900">Budget Limits</h3>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Monthly Tokens</dt><dd className="font-medium text-slate-900">{agent.monthlyTokenBudget?.toLocaleString() || "Unlimited"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Monthly Cost</dt><dd className="font-medium text-slate-900">${agent.monthlyCostBudgetUsd?.toString() || "Unlimited"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Daily Tokens</dt><dd className="font-medium text-slate-900">{agent.dailyTokenBudget?.toLocaleString() || "Unlimited"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Daily Cost</dt><dd className="font-medium text-slate-900">${agent.dailyCostBudgetUsd?.toString() || "Unlimited"}</dd></div>
          </dl>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-slate-900">Instructions</h3>
        <pre className="mt-2 rounded-lg bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-wrap overflow-x-auto max-h-96">{agent.instructions}</pre>
      </div>

      {agent.scheduleEnabled && agent.scheduleCron && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
          <h3 className="text-lg font-semibold text-blue-900">Scheduled Execution</h3>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-blue-700">Cron</dt><dd className="font-mono font-medium text-blue-900">{agent.scheduleCron}</dd></div>
            <div className="flex justify-between"><dt className="text-blue-700">Timezone</dt><dd className="font-medium text-blue-900">{agent.scheduleTimezone}</dd></div>
          </dl>
        </div>
      )}

      <div>
        <h3 className="text-lg font-semibold text-slate-900">Enabled Tools</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {agent.enabledTools.length > 0 ? (
            agent.enabledTools.map((tool: string) => (
              <span key={tool} className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">{tool}</span>
            ))
          ) : (
            <span className="text-sm text-slate-500">No tools enabled</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ExecutionsTab({ agent }: { agent: AgentDetail }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Recent Executions</h3>
        <Link href={`/dashboard/agents/${agent.id}/executions`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">View all →</Link>
      </div>
      {agent.executions.length > 0 ? (
        <div className="rounded-lg border border-slate-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Execution ID</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Tokens</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Cost</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Duration</th>
                <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Started</th>
                <th className="px-4 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500 pr-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {agent.executions.map((execution: AgentExecution) => (
                <tr key={execution.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-sm text-slate-900">{execution.id.slice(0, 12)}...</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getExecutionStatusColor(execution.status)}`}>
                      {execution.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500">{execution.totalTokens?.toLocaleString() || 0}</td>
                  <td className="px-4 py-3 text-sm text-slate-500">${Number(execution.actualCostUsd || 0).toFixed(4)}</td>
                  <td className="px-4 py-3 text-sm text-slate-500">{execution.completedAt ? `${Math.max(0, execution.completedAt.getTime() - execution.startedAt.getTime())}ms` : "-"}</td>
                  <td className="px-4 py-3 text-sm text-slate-500">{new Date(execution.startedAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right pr-4">
                    <Link href={`/dashboard/agents/${agent.id}/executions/${execution.id}`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">View</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
          <p className="text-slate-500">No executions yet</p>
          <p className="text-sm text-slate-400 mt-1">Execute the agent to see results here</p>
        </div>
      )}
    </div>
  );
}

function ToolsTab({ agent }: { agent: AgentDetail }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-slate-900">Available Tools</h3>
      <p className="text-sm text-slate-500">This agent has access to {agent.enabledTools.length} tools</p>
      <div className="flex flex-wrap gap-2">
        {agent.enabledTools.map((tool: string) => (
          <span key={tool} className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">{tool}</span>
        ))}
      </div>
      {agent.enabledTools.length === 0 && (
        <p className="text-sm text-slate-500">No tools configured. Edit the agent to enable tools.</p>
      )}
    </div>
  );
}

function KnowledgeTab({ agent }: { agent: AgentDetail }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Knowledge Sources</h3>
        <Link href={`/dashboard/agents/knowledge`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">Manage →</Link>
      </div>
      <p className="text-sm text-slate-500">This agent is connected to {agent._count.knowledgeSources} knowledge source(s)</p>
      {agent.knowledgeSourceIds.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {agent.knowledgeSourceIds.map((id: string) => (
            <span key={id} className="inline-flex items-center rounded-full bg-purple-50 px-3 py-1 text-sm font-medium text-purple-700">{id.slice(0, 8)}...</span>
          ))}
        </div>
      )}
    </div>
  );
}

function MemoryTab({ agent }: { agent: AgentDetail }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Agent Memory</h3>
        <Link href={`/dashboard/agents/${agent.id}/memory`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">View →</Link>
      </div>
      <p className="text-sm text-slate-500">This agent has {agent._count.memories} memory entries</p>
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-500">Memory management UI would be implemented here</p>
      </div>
    </div>
  );
}
