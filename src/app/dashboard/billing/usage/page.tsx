import {BarChart3, AlertTriangle, CheckCircle, TrendingUp, Info} from "lucide-react";
import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getUsageSummary, getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

function formatMetricName(metric: string): string {
  return metric.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());
}

export default async function UsagePage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  const [usageSummary, subscriptionStatus] = await Promise.all([
    getUsageSummary(workspace.id),
    getSubscriptionStatus(workspace.id),
  ]);

  if (!subscriptionStatus.hasSubscription) {
    return (
      <div className="mx-auto max-w-5xl space-y-7">
        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Usage & Limits</h1>
          <p className="mt-2 text-sm text-slate-500">Monitor your workspace usage against plan limits.</p>
        </header>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <BarChart3 className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 text-lg font-semibold text-slate-900">No active subscription</h3>
          <p className="mt-2 text-sm text-slate-500">Usage tracking is available with an active subscription.</p>
          <Link href="/dashboard/billing/plans" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">
            View Plans
          </Link>
        </div>
      </div>
    );
  }

  const plan = subscriptionStatus.plan!;

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Usage & Limits</h1>
        <p className="mt-2 text-sm text-slate-500">Monitor your workspace usage against your {plan.name} plan limits.</p>
      </header>

      {/* Current Period */}
      <div className="rounded-xl bg-slate-50 px-4 py-3">
        <p className="text-sm text-slate-600">
          <strong>Current billing period:</strong> {new Date().toLocaleDateString("en-US", {month: "long", year: "numeric"})}
        </p>
      </div>

      {/* Usage Meters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 font-semibold text-slate-900">Usage Overview</h2>
        
        {usageSummary.usage.length === 0 ? (
          <div className="text-center py-12">
            <BarChart3 className="mx-auto size-12 text-slate-300" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">No usage data yet</h3>
            <p className="mt-2 text-sm text-slate-500">Usage will appear here as you use the platform.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {usageSummary.usage.map((u) => {
              const percentage = u.limit ? Math.min(100, (u.used / u.limit) * 100) : 0;
              const isOverage = u.limit && u.used > u.limit;
              const isNearLimit = u.limit && percentage >= 80 && !isOverage;
              
              return (
                <div key={u.metric} className={`rounded-xl p-4 ${isOverage ? "border-red-200 bg-red-50" : isNearLimit ? "border-amber-200 bg-amber-50" : "border-slate-200"}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h3 className="font-medium text-slate-900 truncate">{formatMetricName(u.metric)}</h3>
                        <div className="flex items-center gap-2">
                          {isOverage && (
                            <span className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-1 text-xs font-semibold text-red-700">
                              <AlertTriangle className="w-3 h-3" />
                              Over limit
                            </span>
                          )}
                          {isNearLimit && !isOverage && (
                            <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-700">
                              <Info className="w-3 h-3" />
                              Near limit
                            </span>
                          )}
                          {!isOverage && !isNearLimit && u.limit && (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle className="w-3 h-3" />
                              OK
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-sm">
                        <span className="text-slate-600">{u.used.toLocaleString()} / {u.limit?.toLocaleString() ?? "Unlimited"}</span>
                        {u.limit && <span className="text-slate-500">{Math.round(percentage)}%</span>}
                      </div>
                      {u.limit && (
                        <div className="mt-2 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all ${isOverage ? "bg-red-500" : isNearLimit ? "bg-amber-500" : "bg-indigo-500"}`}
                            style={{width: `${percentage}%`}}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Limits without usage */}
        {Object.entries(usageSummary.limits).filter(([_, limit]) => limit !== null).map(([metric, limit]) => {
          if (usageSummary.usage.some(u => u.metric === metric)) return null;
          return (
            <div key={metric} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium text-slate-900">{formatMetricName(metric)}</h3>
                <span className="text-sm text-slate-500">0 / {limit!.toLocaleString()}</span>
              </div>
              <div className="mt-2 h-2 bg-slate-100 rounded-full">
                <div className="h-full bg-slate-200 rounded-full" style={{width: "0%"}} />
              </div>
            </div>
          );
        })}
      </section>

      {/* Plan Limits Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 font-semibold text-slate-900">Plan Limits Summary</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[
            {key: "SOCIAL_ACCOUNTS", label: "Social Accounts", icon: "🔗"},
            {key: "PUBLISHED_POSTS", label: "Published Posts", icon: "📝"},
            {key: "AI_GENERATIONS", label: "AI Generations", icon: "✨"},
            {key: "TEAM_MEMBERS", label: "Team Members", icon: "👥"},
            {key: "WEBSITES", label: "Websites", icon: "🌐"},
            {key: "TRACKED_EVENTS", label: "Tracked Events", icon: "📊"},
            {key: "CRM_CONTACTS", label: "CRM Contacts", icon: "👤"},
            {key: "CRM_LEADS", label: "CRM Leads", icon: "🎯"},
            {key: "EMAIL_SENDS", label: "Email Sends", icon: "📧"},
            {key: "API_REQUESTS", label: "API Requests", icon: "⚡"},
            {key: "STORAGE_GB", label: "Storage (GB)", icon: "💾"},
            {key: "N8N_INTEGRATIONS", label: "n8n Integrations", icon: "🔄"},
            {key: "N8N_EXECUTIONS", label: "n8n Executions", icon: "⚙️"},
          ].map(({key, label}) => {
            const limit = usageSummary.limits[key];
            if (limit === null) return null;
            return (
              <div key={key} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{label.split(" ")[0] === "Social" ? "🔗" : label.split(" ")[0] === "Published" ? "📝" : label.split(" ")[0] === "AI" ? "✨" : label.split(" ")[0] === "Team" ? "👥" : label.split(" ")[0] === "Tracked" ? "📊" : label.split(" ")[0] === "CRM" && label.includes("Contacts") ? "👤" : label.split(" ")[0] === "CRM" ? "🎯" : label.split(" ")[0] === "Email" ? "📧" : label.split(" ")[0] === "API" ? "⚡" : label.split(" ")[0] === "Storage" ? "💾" : label.split(" ")[0] === "n8n" && label.includes("Integrations") ? "🔄" : "⚙️"}</span>
                  <h3 className="font-medium text-slate-900">{label}</h3>
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900">{limit === 0 ? "Unlimited" : limit.toLocaleString()}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
