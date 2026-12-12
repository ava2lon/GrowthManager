"use client";

import { useState } from "react";
import { ArrowLeft, Shield, Zap, Brain, DollarSign, Bell, Save, AlertCircle, CheckCircle } from "lucide-react";
import Link from "next/link";

interface SettingsClientProps {
  workspaceId: string;
  canManage: boolean;
}

export default function SettingsClient({ workspaceId, canManage }: SettingsClientProps) {
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const [settings, setSettings] = useState({
    defaultModelProvider: "OPENAI",
    defaultModelName: "gpt-4o-mini",
    defaultMaxSteps: 10,
    defaultMaxDurationSeconds: 300,
    defaultMaxTokensPerExecution: 100000,
    defaultMaxToolCallsPerExecution: 50,
    requireApprovalByDefault: true,
    defaultApprovalRoles: ["ADMIN", "OWNER"] as string[],
    approvalExpirationHours: 24,
    enableDelegation: false,
    maxDelegationDepth: 3,
    enableScheduling: true,
    maxConcurrentExecutions: 5,
    defaultMonthlyTokenBudget: "",
    defaultMonthlyCostBudget: "",
    enableCostTracking: true,
    costAlertThreshold: 80,
    enableUsageAnalytics: true,
    retentionDays: 90,
    allowedProviders: ["OPENAI", "ANTHROPIC", "GROQ", "OPENROUTER", "CUSTOM"] as string[],
    blockedTools: [] as string[],
    piiRedaction: true,
    auditLogging: true,
  });

  const handleChange = <K extends keyof typeof settings>(field: K, value: (typeof settings)[K]) => {
    setSettings(prev => ({ ...prev, [field]: value }));
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError("");
    try {
      // In a real implementation, this would call an API to save settings
      await new Promise(resolve => setTimeout(resolve, 1000));
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Agent Platform Settings</h1>
          <p className="mt-1 text-sm text-slate-500">Configure global settings for AI agent platform</p>
        </div>
      </div>

      {(error || success) && (
        <div className="mb-6 rounded-lg p-4 text-sm" role="alert">
          {error && <div className="bg-red-50 border border-red-200 text-red-700 flex items-center gap-2"><AlertCircle size={16} /> {error}</div>}
          {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-2"><CheckCircle size={16} /> Settings saved successfully</div>}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Default Model Configuration */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Brain size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Default Model Configuration</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Default Provider</label>
              <select value={settings.defaultModelProvider} onChange={e => handleChange("defaultModelProvider", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none">
                <option value="OPENAI">OpenAI</option>
                <option value="ANTHROPIC">Anthropic</option>
                <option value="GROQ">Groq</option>
                <option value="OPENROUTER">OpenRouter</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Default Model</label>
              <input type="text" value={settings.defaultModelName} onChange={e => handleChange("defaultModelName", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Allowed Providers</label>
              <div className="flex flex-wrap gap-2">
                {["OPENAI", "ANTHROPIC", "GROQ", "OPENROUTER", "CUSTOM", "GEMINI"].map(provider => (
                  <label key={provider} className="inline-flex items-center gap-1.5 rounded border border-slate-300 px-2 py-1 text-sm cursor-pointer hover:bg-slate-50">
                    <input type="checkbox" checked={settings.allowedProviders.includes(provider)} onChange={e => handleChange("allowedProviders", e.target.checked ? [...settings.allowedProviders, provider] : settings.allowedProviders.filter(p => p !== provider))} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                    {provider}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Execution Defaults */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><Zap size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Execution Defaults</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Steps</label>
              <input type="number" value={settings.defaultMaxSteps} onChange={e => handleChange("defaultMaxSteps", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="50" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Duration (s)</label>
              <input type="number" value={settings.defaultMaxDurationSeconds} onChange={e => handleChange("defaultMaxDurationSeconds", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="10" max="3600" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Tokens/Execution</label>
              <input type="number" value={settings.defaultMaxTokensPerExecution} onChange={e => handleChange("defaultMaxTokensPerExecution", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1000" max="500000" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Tool Calls</label>
              <input type="number" value={settings.defaultMaxToolCallsPerExecution} onChange={e => handleChange("defaultMaxToolCallsPerExecution", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="200" />
            </div>
          </div>
        </section>

        {/* Approval Settings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-amber-50 p-2 text-amber-600"><Shield size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Approval Settings</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="requireApprovalByDefault" checked={settings.requireApprovalByDefault} onChange={e => handleChange("requireApprovalByDefault", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="requireApprovalByDefault" className="font-medium text-slate-900">Require approval by default for sensitive actions</label>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Default Approval Roles</label>
              <div className="flex flex-wrap gap-2">
                {["OWNER", "ADMIN", "MEMBER"].map(role => (
                  <label key={role} className="inline-flex items-center gap-1.5 rounded border border-slate-300 px-2 py-1 text-sm cursor-pointer hover:bg-slate-50">
                    <input type="checkbox" checked={settings.defaultApprovalRoles.includes(role)} onChange={e => handleChange("defaultApprovalRoles", e.target.checked ? [...settings.defaultApprovalRoles, role] : settings.defaultApprovalRoles.filter(r => r !== role))} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                    {role}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Approval Expiration (hours)</label>
              <input type="number" value={settings.approvalExpirationHours} onChange={e => handleChange("approvalExpirationHours", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="168" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Blocked Tools (Global)</label>
              <input type="text" value={settings.blockedTools.join(", ")} onChange={e => handleChange("blockedTools", e.target.value.split(",").map(s => s.trim()).filter(Boolean))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="tool1, tool2" />
            </div>
          </div>
        </section>

        {/* Delegation Settings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-purple-50 p-2 text-purple-600"><Brain size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Multi-Agent Delegation</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="enableDelegation" checked={settings.enableDelegation} onChange={e => handleChange("enableDelegation", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="enableDelegation" className="font-medium text-slate-900">Enable agent delegation</label>
            </div>
            {settings.enableDelegation && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Max Delegation Depth</label>
                <input type="number" value={settings.maxDelegationDepth} onChange={e => handleChange("maxDelegationDepth", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="0" max="10" />
              </div>
            )}
          </div>
        </section>

        {/* Scheduling & Concurrency */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-blue-50 p-2 text-blue-600"><Zap size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Scheduling & Concurrency</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="enableScheduling" checked={settings.enableScheduling} onChange={e => handleChange("enableScheduling", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="enableScheduling" className="font-medium text-slate-900">Enable scheduled executions</label>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Concurrent Executions</label>
              <input type="number" value={settings.maxConcurrentExecutions} onChange={e => handleChange("maxConcurrentExecutions", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="50" />
            </div>
          </div>
        </section>

        {/* Cost & Budget */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-amber-50 p-2 text-amber-600"><DollarSign size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Cost & Budget</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="enableCostTracking" checked={settings.enableCostTracking} onChange={e => handleChange("enableCostTracking", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="enableCostTracking" className="font-medium text-slate-900">Enable cost tracking</label>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Cost Alert Threshold (%)</label>
              <input type="number" value={settings.costAlertThreshold} onChange={e => handleChange("costAlertThreshold", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="10" max="100" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Default Monthly Token Budget</label>
              <input type="number" value={settings.defaultMonthlyTokenBudget} onChange={e => handleChange("defaultMonthlyTokenBudget", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Optional" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Default Monthly Cost Budget ($)</label>
              <input type="number" step="0.01" value={settings.defaultMonthlyCostBudget} onChange={e => handleChange("defaultMonthlyCostBudget", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Optional" />
            </div>
          </div>
        </section>

        {/* Data & Privacy */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="rounded-lg bg-red-50 p-2 text-red-600"><Shield size={20} /></span>
            <h2 className="text-lg font-semibold text-slate-900">Data & Privacy</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="piiRedaction" checked={settings.piiRedaction} onChange={e => handleChange("piiRedaction", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="piiRedaction" className="font-medium text-slate-900">Enable PII redaction in logs</label>
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" id="auditLogging" checked={settings.auditLogging} onChange={e => handleChange("auditLogging", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="auditLogging" className="font-medium text-slate-900">Enable audit logging</label>
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" id="enableUsageAnalytics" checked={settings.enableUsageAnalytics} onChange={e => handleChange("enableUsageAnalytics", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="enableUsageAnalytics" className="font-medium text-slate-900">Enable usage analytics</label>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Data Retention (days)</label>
              <input type="number" value={settings.retentionDays} onChange={e => handleChange("retentionDays", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="3650" />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <Link href="/dashboard/agents" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 transition">
            <ArrowLeft size={16} /> Back to Agents
          </Link>
          <button
            type="submit"
            disabled={saving || !canManage}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {saving ? "Saving..." : "Save Settings"} <Save size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
