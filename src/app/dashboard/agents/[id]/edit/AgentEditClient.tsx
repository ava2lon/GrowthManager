"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, AlertCircle } from "lucide-react";
import Link from "next/link";
import type { AIAgent, AIModelProvider, AIAgentPurpose, AIAgentStatus } from "@prisma/client";

const PURPOSES = [
  "GROWTH_AUTOMATION", "CRM_AUTOMATION", "EMAIL_MARKETING", "SOCIAL_MEDIA",
  "ANALYTICS_REPORTING", "SEO_OPTIMIZATION", "LEAD_GENERATION", "CUSTOMER_SUPPORT",
  "CONTENT_CREATION", "WORKFLOW_AUTOMATION", "GENERAL_ASSISTANT"
];

const MODEL_PROVIDERS = [
  { value: "OPENAI", label: "OpenAI", models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1-preview", "o1-mini"] },
  { value: "ANTHROPIC", label: "Anthropic", models: ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022", "claude-3-opus-20240229"] },
  { value: "GROQ", label: "Groq", models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768", "gemma2-9b-it"] },
  { value: "OPENROUTER", label: "OpenRouter", models: ["openrouter/auto", "openrouter/claude-3.5-sonnet", "openrouter/gpt-4o"] },
  { value: "CUSTOM", label: "Custom", models: ["custom-model"] },
];

const STATUSES = ["ACTIVE", "ARCHIVED", "DISABLED"];


type ModelSettingsForm = { temperature: number; maxTokens: number; [key: string]: unknown };

function parseModelSettings(value: AIAgent["modelSettings"]): ModelSettingsForm {
  const settings = typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
  return {
    ...settings,
    temperature: typeof settings.temperature === "number" ? settings.temperature : 0.7,
    maxTokens: typeof settings.maxTokens === "number" ? settings.maxTokens : 4000,
  };
}

interface AgentEditClientProps {
  agent: AIAgent;
  workspaceId: string;
}

export default function AgentEditClient({ agent, workspaceId }: AgentEditClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [formData, setFormData] = useState({
    name: agent.name,
    description: agent.description || "",
    instructions: agent.instructions,
    purpose: agent.purpose,
    modelProvider: agent.modelProvider,
    modelName: agent.modelName,
    modelSettings: parseModelSettings(agent.modelSettings),
    enabledTools: agent.enabledTools || [],
    maxSteps: agent.maxSteps,
    maxDurationSeconds: agent.maxDurationSeconds,
    maxTokensPerExecution: agent.maxTokensPerExecution,
    maxToolCallsPerExecution: agent.maxToolCallsPerExecution,
    monthlyTokenBudget: agent.monthlyTokenBudget?.toString() || "",
    monthlyCostBudgetUsd: agent.monthlyCostBudgetUsd?.toString() || "",
    dailyTokenBudget: agent.dailyTokenBudget?.toString() || "",
    dailyCostBudgetUsd: agent.dailyCostBudgetUsd?.toString() || "",
    scheduleCron: agent.scheduleCron || "",
    scheduleTimezone: agent.scheduleTimezone || "UTC",
    scheduleEnabled: agent.scheduleEnabled || false,
    requireApprovalFor: agent.requireApprovalFor || [],
    canDelegate: agent.canDelegate || false,
    maxDelegationDepth: agent.maxDelegationDepth,
    status: agent.status,
    tags: agent.tags || [],
  });

  const handleChange = <K extends keyof typeof formData>(field: K, value: (typeof formData)[K]) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const payload = {
        ...formData,
        modelSettings: formData.modelSettings,
        toolPermissions: {},
        knowledgeSourceIds: [],
        knowledgeSettings: {},
        approvalPolicy: {},
        metadata: {},
        monthlyTokenBudget: formData.monthlyTokenBudget ? parseInt(formData.monthlyTokenBudget) : null,
        monthlyCostBudgetUsd: formData.monthlyCostBudgetUsd ? parseFloat(formData.monthlyCostBudgetUsd) : null,
        dailyTokenBudget: formData.dailyTokenBudget ? parseInt(formData.dailyTokenBudget) : null,
        dailyCostBudgetUsd: formData.dailyCostBudgetUsd ? parseFloat(formData.dailyCostBudgetUsd) : null,
      };

      const response = await fetch(`/api/v1/agents/${agent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Failed to update agent");
      }

      setSuccess(true);
      setTimeout(() => router.refresh(), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update agent");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href={`/dashboard/agents/${agent.id}`} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Edit Agent</h1>
        </div>
      </div>

      {(error || success) && (
        <div className="mb-6 rounded-lg p-4 text-sm" role="alert">
          {error && <div className="bg-red-50 border border-red-200 text-red-700 flex items-center gap-2"><AlertCircle size={16} /> {error}</div>}
          {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-2"><AlertCircle size={16} /> Agent updated successfully</div>}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-8">
        {/* Basic Info */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Basic Information</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Agent Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={e => handleChange("name", e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                value={formData.description}
                onChange={e => handleChange("description", e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Purpose *</label>
              <select
                value={formData.purpose}
                onChange={e => handleChange("purpose", e.target.value as AIAgentPurpose)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              >
                {PURPOSES.map(p => (
                  <option key={p} value={p}>{p.replace(/_/g, " ")}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status *</label>
              <select
                value={formData.status}
                onChange={e => handleChange("status", e.target.value as AIAgentStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              >
                {STATUSES.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Instructions *</label>
              <textarea
                value={formData.instructions}
                onChange={e => handleChange("instructions", e.target.value)}
                rows={10}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none font-mono text-xs"
                required
              />
            </div>
          </div>
        </section>

        {/* Model Configuration */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Model Configuration</h2>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Model Provider *</label>
                <select
                  value={formData.modelProvider}
                  onChange={e => {
                    const provider = MODEL_PROVIDERS.find(p => p.value === e.target.value);
                    handleChange("modelProvider", e.target.value as AIModelProvider);
                    if (provider) handleChange("modelName", provider.models[0]);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
                >
                  {MODEL_PROVIDERS.map(p => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Model Name *</label>
                <select
                  value={formData.modelName}
                  onChange={e => handleChange("modelName", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
                >
                  {MODEL_PROVIDERS.find(p => p.value === formData.modelProvider)?.models.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Temperature</label>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={formData.modelSettings.temperature}
                  onChange={e => handleChange("modelSettings", { ...formData.modelSettings, temperature: parseFloat(e.target.value) })}
                  className="w-full"
                />
                <p className="text-xs text-slate-500 mt-1">Current: {formData.modelSettings.temperature}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Max Tokens</label>
                <input
                  type="number"
                  value={formData.modelSettings.maxTokens}
                  onChange={e => handleChange("modelSettings", { ...formData.modelSettings, maxTokens: parseInt(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Execution Limits */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Execution Limits</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Steps</label>
              <input type="number" value={formData.maxSteps} onChange={e => handleChange("maxSteps", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="50" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Duration (s)</label>
              <input type="number" value={formData.maxDurationSeconds} onChange={e => handleChange("maxDurationSeconds", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="10" max="3600" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Tokens/Execution</label>
              <input type="number" value={formData.maxTokensPerExecution} onChange={e => handleChange("maxTokensPerExecution", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1000" max="500000" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Max Tool Calls</label>
              <input type="number" value={formData.maxToolCallsPerExecution} onChange={e => handleChange("maxToolCallsPerExecution", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="200" />
            </div>
          </div>
        </section>

        {/* Budget */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Budget Limits</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monthly Token Budget</label>
              <input type="number" value={formData.monthlyTokenBudget} onChange={e => handleChange("monthlyTokenBudget", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Optional" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Monthly Cost Budget ($)</label>
              <input type="number" step="0.01" value={formData.monthlyCostBudgetUsd} onChange={e => handleChange("monthlyCostBudgetUsd", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Optional" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Daily Token Budget</label>
              <input type="number" value={formData.dailyTokenBudget} onChange={e => handleChange("dailyTokenBudget", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Optional" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Daily Cost Budget ($)</label>
              <input type="number" step="0.01" value={formData.dailyCostBudgetUsd} onChange={e => handleChange("dailyCostBudgetUsd", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Optional" />
            </div>
          </div>
        </section>

        {/* Scheduling */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Scheduling</h2>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="scheduleEnabled" checked={formData.scheduleEnabled} onChange={e => handleChange("scheduleEnabled", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="scheduleEnabled" className="font-medium text-slate-900">Enable scheduled execution</label>
            </div>
            {formData.scheduleEnabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Cron Expression</label>
                  <input type="text" value={formData.scheduleCron} onChange={e => handleChange("scheduleCron", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none font-mono" placeholder="0 9 * * 1-5" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Timezone</label>
                  <input type="text" value={formData.scheduleTimezone} onChange={e => handleChange("scheduleTimezone", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Delegation */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Delegation</h2>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <input type="checkbox" id="canDelegate" checked={formData.canDelegate} onChange={e => handleChange("canDelegate", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
              <label htmlFor="canDelegate" className="font-medium text-slate-900">Allow agent delegation</label>
            </div>
            {formData.canDelegate && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Max Delegation Depth</label>
                <input type="number" value={formData.maxDelegationDepth} onChange={e => handleChange("maxDelegationDepth", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="0" max="10" />
              </div>
            )}
          </div>
        </section>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-6">
          <Link href={`/dashboard/agents/${agent.id}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 transition">
            <ArrowLeft size={16} /> Cancel
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {loading ? "Saving..." : "Save Changes"} <Save size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
