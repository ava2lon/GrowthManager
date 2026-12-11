import {CreditCard, FileText, BarChart3, Settings, ArrowRight, AlertTriangle, CheckCircle, Clock, XCircle, Building} from "lucide-react";
import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus, getUsageSummary} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

export default async function BillingDashboardPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  const [subscriptionStatus, usageSummary] = await Promise.all([
    getSubscriptionStatus(workspace.id),
    getUsageSummary(workspace.id),
  ]);

  const statusColors: Record<string, string> = {
    ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
    TRIALING: "bg-blue-50 text-blue-700 border-blue-200",
    PAST_DUE: "bg-amber-50 text-amber-700 border-amber-200",
    CANCELED: "bg-slate-50 text-slate-700 border-slate-200",
    PAUSED: "bg-violet-50 text-violet-700 border-violet-200",
    EXPIRED: "bg-red-50 text-red-700 border-red-200",
    INCOMPLETE: "bg-amber-50 text-amber-700 border-amber-200",
  };

  const statusIcons: Record<string, React.ReactNode> = {
    ACTIVE: <CheckCircle className="w-4 h-4" />,
    TRIALING: <Clock className="w-4 h-4" />,
    PAST_DUE: <AlertTriangle className="w-4 h-4" />,
    CANCELED: <XCircle className="w-4 h-4" />,
    PAUSED: <Clock className="w-4 h-4" />,
    EXPIRED: <XCircle className="w-4 h-4" />,
    INCOMPLETE: <AlertTriangle className="w-4 h-4" />,
  };

  if (!subscriptionStatus.hasSubscription) {
    return (
      <div className="mx-auto max-w-5xl space-y-7">
        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Billing Overview</h1>
          <p className="mt-2 text-sm text-slate-500">Manage your workspace subscription, billing details, and usage.</p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">No active subscription</h2>
              <p className="mt-1 text-sm text-slate-500">Your workspace is currently on the free tier. Upgrade to unlock premium features.</p>
            </div>
            <Link href="/dashboard/billing/plans" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">
              View Plans
              <ArrowRight className="ml-2 w-4 h-4 inline-block" />
            </Link>
          </div>
        </section>

        <section>
          <h2 className="mb-4 font-semibold text-slate-900">Available Plans</h2>
          <Link href="/dashboard/billing/plans" className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><CreditCard size={20} /></span>
                <div>
                  <h3 className="font-semibold text-slate-900">Browse Plans</h3>
                  <p className="text-sm text-slate-500">Compare features and pricing</p>
                </div>
              </div>
              <ArrowRight className="text-slate-400" />
            </div>
          </Link>
        </section>
      </div>
    );
  }

  const status = subscriptionStatus.status!;
  const plan = subscriptionStatus.plan!;

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Billing Overview</h1>
        <p className="mt-2 text-sm text-slate-500">Manage your workspace subscription, billing details, and usage.</p>
      </header>

      {/* Current Subscription Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <CreditCard size={24} />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">Current Plan</h2>
              <p className="mt-1 text-sm text-slate-500">{plan.name} • {subscriptionStatus.billingInterval}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusColors[status] || "bg-slate-50 text-slate-700 border-slate-200"}`}>
              {statusIcons[status] || null}
              {status}
            </span>
            
            {subscriptionStatus.cancelAtPeriodEnd && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                Cancels at period end
              </span>
            )}

            <Link href="/dashboard/billing/subscription" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
              Manage
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4">
            <dt className="text-xs font-medium text-slate-500">Billing Cycle</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {subscriptionStatus.currentPeriodEnd 
                ? `Ends ${new Date(subscriptionStatus.currentPeriodEnd).toLocaleDateString()}`
                : "—"
              }
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <dt className="text-xs font-medium text-slate-500">Price</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {(subscriptionStatus.billingInterval === "MONTHLY" ? plan.monthlyPriceCents : plan.annualPriceCents) / 100} {plan.currency}/{subscriptionStatus.billingInterval === "MONTHLY" ? "month" : "year"}
            </dd>
          </div>
          {subscriptionStatus.trialEnd && (
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs font-medium text-slate-500">Trial Ends</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {new Date(subscriptionStatus.trialEnd).toLocaleDateString()}
              </dd>
            </div>
          )}
          {subscriptionStatus.gracePeriodEnd && (
            <div className="rounded-xl bg-amber-50 p-4 border border-amber-200">
              <dt className="text-xs font-medium text-amber-700">Grace Period Ends</dt>
              <dd className="mt-1 font-semibold text-amber-900">
                {new Date(subscriptionStatus.gracePeriodEnd).toLocaleDateString()}
              </dd>
            </div>
          )}
        </div>
      </section>

      {/* Usage Summary */}
      {usageSummary.usage.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Current Usage</h2>
            <Link href="/dashboard/billing/usage" className="text-sm text-indigo-600 hover:underline">View details</Link>
          </div>
          <div className="space-y-3">
            {usageSummary.usage.slice(0, 5).map((u) => (
              <div key={u.metric} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-slate-100 p-2"><BarChart3 className="w-4 h-4 text-slate-500" /></div>
                  <div>
                    <p className="font-medium text-slate-900">{u.metric.replace(/_/g, " ").toLowerCase()}</p>
                    <p className="text-xs text-slate-500">{u.used.toLocaleString()} / {u.limit?.toLocaleString() ?? "Unlimited"}</p>
                  </div>
                </div>
                {u.limit && (
                  <div className="w-48">
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all ${u.limit && u.used > u.limit ? "bg-red-500" : "bg-indigo-500"}`}
                        style={{width: `${Math.min(100, (u.used / (u.limit || 1)) * 100)}%`}}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Actions */}
      <section>
        <h2 className="mb-4 font-semibold text-slate-900">Quick Actions</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <Link href="/dashboard/billing/subscription" className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm">
            <div className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><CreditCard size={20} /></div>
            <h3 className="mt-4 font-semibold text-slate-900">Subscription</h3>
            <p className="mt-1 text-sm text-slate-500">Manage your plan and billing</p>
          </Link>
          <Link href="/dashboard/billing/invoices" className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm">
            <div className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><FileText size={20} /></div>
            <h3 className="mt-4 font-semibold text-slate-900">Invoices</h3>
            <p className="mt-1 text-sm text-slate-500">View and download invoices</p>
          </Link>
          <Link href="/dashboard/billing/usage" className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm">
            <div className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-600"><BarChart3 size={20} /></div>
            <h3 className="mt-4 font-semibold text-slate-900">Usage</h3>
            <p className="mt-1 text-sm text-slate-500">Monitor your usage limits</p>
          </Link>
          <Link href="/dashboard/settings/billing" className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm">
            <div className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600"><Settings size={20} /></div>
            <h3 className="mt-4 font-semibold text-slate-900">Billing Settings</h3>
            <p className="mt-1 text-sm text-slate-500">Configure billing details</p>
          </Link>
        </div>
      </section>
    </div>
  );
}
