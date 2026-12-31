"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, Bot, Zap, Brain, Shield, Clock, DollarSign, Calendar } from "lucide-react";
import Link from "next/link";

const PURPOSES = [
  { value: "GROWTH_AUTOMATION", label: "Growth Automation", description: "Automate growth experiments and optimization" },
  { value: "CRM_AUTOMATION", label: "CRM Automation", description: "Manage contacts, leads, and deals" },
  { value: "EMAIL_MARKETING", label: "Email Marketing", description: "Create and manage email campaigns" },
  { value: "SOCIAL_MEDIA", label: "Social Media", description: "Manage social content and publishing" },
  { value: "ANALYTICS_REPORTING", label: "Analytics & Reporting", description: "Generate reports and analyze data" },
  { value: "SEO_OPTIMIZATION", label: "SEO Optimization", description: "Analyze and improve search rankings" },
  { value: "LEAD_GENERATION", label: "Lead Generation", description: "Find and qualify new leads" },
  { value: "CUSTOMER_SUPPORT", label: "Customer Support", description: "Handle support inquiries" },
  { value: "CONTENT_CREATION", label: "Content Creation", description: "Create marketing content" },
  { value: "WORKFLOW_AUTOMATION", label: "Workflow Automation", description: "Automate business processes" },
  { value: "GENERAL_ASSISTANT", label: "General Assistant", description: "General purpose AI assistant" },
];

const MODEL_PROVIDERS = [
  { value: "OPENAI", label: "OpenAI", models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1-preview", "o1-mini"] },
  { value: "ANTHROPIC", label: "Anthropic", models: ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022", "claude-3-opus-20240229"] },
  { value: "GROQ", label: "Groq", models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768", "gemma2-9b-it"] },
  { value: "OPENROUTER", label: "OpenRouter", models: ["openrouter/auto", "openrouter/claude-3.5-sonnet", "openrouter/gpt-4o"] },
  { value: "CUSTOM", label: "Custom", models: ["custom-model"] },
];

const TOOL_CATEGORIES = [
  "CRM", "EMAIL", "SOCIAL", "ANALYTICS", "SEO", "N8N", "BILLING", "KNOWLEDGE", "MEMORY", "WEB"
];

export default function AgentsNewPageClient({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    instructions: "",
    purpose: "GENERAL_ASSISTANT",
    modelProvider: "OPENAI",
    modelName: "gpt-4o-mini",
    modelSettings: { temperature: 0.7, maxTokens: 4000 },
    enabledTools: [] as string[],
    maxSteps: 10,
    maxDurationSeconds: 300,
    maxTokensPerExecution: 100000,
    maxToolCallsPerExecution: 50,
    monthlyTokenBudget: "",
    monthlyCostBudgetUsd: "",
    dailyTokenBudget: "",
    dailyCostBudgetUsd: "",
    scheduleCron: "",
    scheduleTimezone: "UTC",
    scheduleEnabled: false,
    requireApprovalFor: [] as string[],
    canDelegate: false,
    maxDelegationDepth: 3,
    tags: [] as string[],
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
        fallbackProviders: [],
        toolPermissions: {},
        knowledgeSourceIds: [],
        knowledgeSettings: {},
        approvalPolicy: {},
        metadata: {},
        monthlyTokenBudget: formData.monthlyTokenBudget ? parseInt(formData.monthlyTokenBudget) : undefined,
        monthlyCostBudgetUsd: formData.monthlyCostBudgetUsd ? parseFloat(formData.monthlyCostBudgetUsd) : undefined,
        dailyTokenBudget: formData.dailyTokenBudget ? parseInt(formData.dailyTokenBudget) : undefined,
        dailyCostBudgetUsd: formData.dailyCostBudgetUsd ? parseFloat(formData.dailyCostBudgetUsd) : undefined,
      };

      const response = await fetch("/api/v1/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Failed to create agent");
      }

      router.push(`/dashboard/agents/${data.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      setLoading(false);
    }
  };

  const renderStep1 = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-slate-900">Basic Information</h3>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Agent Name *</label>
          <input
            type="text"
            value={formData.name}
            onChange={e => handleChange("name", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
            placeholder="e.g., Growth Experiment Agent"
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
            placeholder="Brief description of what this agent does..."
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Purpose *</label>
          <select
            value={formData.purpose}
            onChange={e => handleChange("purpose", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
          >
            {PURPOSES.map(p => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Instructions *</label>
          <textarea
            value={formData.instructions}
            onChange={e => handleChange("instructions", e.target.value)}
            rows={8}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none font-mono text-xs"
            placeholder="Detailed instructions for the agent on how to behave, what tools to use, and how to approach tasks..."
            required
          />
          <p className="mt-1 text-xs text-slate-500">Provide clear, detailed instructions. The agent will follow these as its system prompt.</p>
        </div>
      </div>
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-slate-900">Model Configuration</h3>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Model Provider *</label>
          <select
            value={formData.modelProvider}
            onChange={e => {
              const provider = MODEL_PROVIDERS.find(p => p.value === e.target.value);
              handleChange("modelProvider", e.target.value);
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
    </div>
  );

  const renderStep3 = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-slate-900">Tools & Permissions</h3>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">Select which tools this agent can access. Tools are grouped by category.</p>
        <div className="space-y-4">
          {TOOL_CATEGORIES.map(category => (
            <details key={category} className="group rounded-lg border border-slate-200 bg-white">
              <summary className="flex items-center gap-3 p-3 cursor-pointer list-none">
                <span className="font-medium text-slate-900 capitalize">{category.toLowerCase()}</span>
                <span className="ml-auto text-xs text-slate-500">Tools available</span>
              </summary>
              <div className="p-3 border-t border-slate-200 space-y-2">
                {/* Tool checkboxes would go here - simplified for brevity */}
                <p className="text-sm text-slate-500">Tool selection UI - integrate with tool registry</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );

  const renderStep4 = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-slate-900">Execution Limits & Budget</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Max Steps</label>
          <input type="number" value={formData.maxSteps} onChange={e => handleChange("maxSteps", parseInt(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" min="1" max="50" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Max Duration (seconds)</label>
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
    </div>
  );

  const renderStep5 = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-slate-900">Scheduling & Advanced</h3>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <input type="checkbox" id="scheduleEnabled" checked={formData.scheduleEnabled} onChange={e => handleChange("scheduleEnabled", e.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
          <label htmlFor="scheduleEnabled" className="font-medium text-slate-900">Enable scheduled execution</label>
        </div>
        {formData.scheduleEnabled && (
          <>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Cron Expression</label>
              <input type="text" value={formData.scheduleCron} onChange={e => handleChange("scheduleCron", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none font-mono" placeholder="0 9 * * 1-5" />
              <p className="mt-1 text-xs text-slate-500">Standard cron format for scheduled execution, such as 9 AM on weekdays</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Timezone</label>
              <input type="text" value={formData.scheduleTimezone} onChange={e => handleChange("scheduleTimezone", e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" />
            </div>
          </>
        )}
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
    </div>
  );

  const steps = [
    { title: "Basic Info", icon: Bot, render: renderStep1 },
    { title: "Model", icon: Brain, render: renderStep2 },
    { title: "Tools", icon: Zap, render: renderStep3 },
    { title: "Limits", icon: Shield, render: renderStep4 },
    { title: "Advanced", icon: Clock, render: renderStep5 },
  ];

  const currentStep = steps[step - 1];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">New AI Agent</h1>
        </div>
      </div>

      {/* Progress Steps */}
      <div className="mb-8 overflow-x-auto">
        <ol className="flex items-center gap-2 min-w-max" role="list" aria-label="Progress steps">
          {steps.map((s, i) => (
            <li key={s.title} className="flex items-center">
              <div className={`flex items-center gap-2 ${i < steps.length - 1 ? "pr-8" : ""}`}>
                <button
                  onClick={() => setStep(i + 1)}
                  disabled={i + 1 > step + 1}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg transition ${
                    i + 1 < step ? "bg-emerald-50 text-emerald-700" :
                    i + 1 === step ? "bg-indigo-50 text-indigo-700" :
                    "bg-slate-50 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  <s.icon size={18} className={i + 1 <= step ? "" : "text-slate-300"} />
                  <span className="text-sm font-medium hidden sm:inline">{s.title}</span>
                </button>
                {i < steps.length - 1 && (
                  <div className={`absolute h-0.5 w-8 ${i + 1 < step ? "bg-emerald-200" : "bg-slate-200"}`} />
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {error && (
        <div className="mb-6 rounded-lg bg-red-50 border border-red-200 p-4 text-red-700 text-sm" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {currentStep.render()}

        <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-6">
          <button
            type="button"
            onClick={() => setStep(prev => Math.max(1, prev - 1))}
            disabled={step === 1}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div className="flex items-center gap-3">
            {step < steps.length ? (
              <button
                type="button"
                onClick={() => setStep(prev => Math.min(steps.length, prev + 1))}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition"
              >
                Next <ArrowLeft size={16} className="rotate-180" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {loading ? "Creating..." : "Create Agent"} <Save size={16} />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
