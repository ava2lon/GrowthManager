import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock3, PlayCircle } from "lucide-react";
import { requireWorkspaceContext } from "@/lib/workspace";
import { hasMinimumWorkspaceRole } from "@/lib/workspace-access";
import { db } from "@/lib/db";
import { AutomationStatusButton } from "../automation-status-button";

type PageProps = { params: Promise<{ automationId: string }> };

export default async function AutomationDetailPage({ params }: PageProps) {
  const [{ automationId }, { workspace, membership }] = await Promise.all([params, requireWorkspaceContext()]);
  const automation = await db.emailAutomation.findFirst({
    where: { id: automationId, workspaceId: workspace.id },
    select: {
      id: true, name: true, description: true, triggerType: true, triggerConfig: true,
      status: true, actionsJson: true, entryCriteriaJson: true, exitCriteriaJson: true,
      campaignId: true, frequencyCap: true, frequencyPeriod: true, maxExecutions: true,
      executionCount: true, lastExecutedAt: true, createdAt: true, updatedAt: true,
      executions: { orderBy: { startedAt: "desc" }, take: 20, select: { id: true, status: true, currentStep: true, errorMessage: true, startedAt: true, completedAt: true } },
    },
  });
  if (!automation) notFound();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const actions = Array.isArray(automation.actionsJson) ? automation.actionsJson : [];
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/dashboard/email/automations" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={16} /> Back to automations</Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div><p className="text-xs font-bold tracking-widest text-pink-600">EMAIL AUTOMATION</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{automation.name}</h1><p className="mt-2 text-sm text-slate-500">{automation.description || "No description provided."}</p></div>
        {canManage && <div className="flex items-center gap-2">{automation.status === "ACTIVE" ? <AutomationStatusButton automationId={automation.id} status="ACTIVE" nextStatus="PAUSED" /> : automation.status !== "ARCHIVED" ? <AutomationStatusButton automationId={automation.id} status={automation.status as "DRAFT" | "PAUSED"} nextStatus="ACTIVE" /> : null}{automation.status !== "ARCHIVED" && <AutomationStatusButton automationId={automation.id} status={automation.status as "DRAFT" | "ACTIVE" | "PAUSED"} nextStatus="ARCHIVED" />}</div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Status" value={automation.status} />
        <Metric label="Executions" value={automation.executionCount.toLocaleString()} />
        <Metric label="Trigger" value={automation.triggerType.replaceAll("_", " ").toLowerCase()} />
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Workflow actions</h2>
        <ol className="mt-4 space-y-3">{actions.map((action, index) => {
          const item = action && typeof action === "object" ? action as Record<string, unknown> : {};
          const config = item.config && typeof item.config === "object" ? item.config as Record<string, unknown> : {};
          return <li key={index} className="rounded-xl border border-slate-200 p-4"><p className="font-medium text-slate-900">{typeof item.type === "string" ? item.type.replaceAll("_", " ") : "Invalid action"}</p><p className="mt-1 text-sm text-slate-500">{typeof config.subject === "string" ? config.subject : typeof config.tagName === "string" ? config.tagName : typeof config.listId === "string" ? "List membership action" : "Configured action"}</p></li>;
        })}{actions.length === 0 && <li className="text-sm text-amber-700">No actions configured. This automation cannot be activated.</li>}</ol>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2"><Clock3 size={18} className="text-slate-500" /><h2 className="font-semibold text-slate-900">Recent executions</h2></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="py-2 pr-4">Started</th><th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Step</th><th className="py-2">Result</th></tr></thead><tbody className="divide-y">{automation.executions.map(execution => <tr key={execution.id}><td className="py-3 pr-4">{execution.startedAt.toLocaleString()}</td><td className="py-3 pr-4">{execution.status}</td><td className="py-3 pr-4">{execution.currentStep}</td><td className="py-3">{execution.errorMessage || (execution.completedAt ? execution.completedAt.toLocaleString() : "In progress")}</td></tr>)}{automation.executions.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-slate-500">No executions recorded yet.</td></tr>}</tbody></table></div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold text-slate-900">Configuration</h2><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Created</dt><dd className="mt-1 text-slate-900">{automation.createdAt.toLocaleString()}</dd></div><div><dt className="text-slate-500">Last updated</dt><dd className="mt-1 text-slate-900">{automation.updatedAt.toLocaleString()}</dd></div><div><dt className="text-slate-500">Frequency cap</dt><dd className="mt-1 text-slate-900">{automation.frequencyCap ? `${automation.frequencyCap} per ${automation.frequencyPeriod}` : "Not configured"}</dd></div><div><dt className="text-slate-500">Maximum executions</dt><dd className="mt-1 text-slate-900">{automation.maxExecutions?.toLocaleString() ?? "Unlimited"}</dd></div></dl></section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 font-semibold capitalize text-slate-900">{value}</p></div>;
}
