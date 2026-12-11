"use client";

import {useState} from "react";
import {CreditCard, Calendar, AlertTriangle, XCircle, CheckCircle, RotateCcw, ArrowRight, Loader2} from "lucide-react";
import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

async function getSubscriptionData(workspaceId: string) {
  const status = await getSubscriptionStatus(workspaceId);
  if (!status.hasSubscription) return null;

  const subscription = await db.workspaceSubscription.findFirst({
    where: {workspaceId, status: {in: ["TRIALING", "ACTIVE", "PAST_DUE", "PAUSED"]}},
    include: {
      billingPlan: true,
      invoices: {orderBy: {createdAt: "desc"}, take: 10},
      transactions: {orderBy: {initiatedAt: "desc"}, take: 10},
    },
    orderBy: {createdAt: "desc"},
  });

  return {status, subscription};
}

export default async function SubscriptionPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const data = await getSubscriptionData(workspace.id);

  if (!data) {
    return (
      <div className="mx-auto max-w-5xl space-y-7">
        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Subscription</h1>
          <p className="mt-2 text-sm text-slate-500">No active subscription found.</p>
        </header>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <CreditCard className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 text-lg font-semibold text-slate-900">No active subscription</h3>
          <p className="mt-2 text-sm text-slate-500">You don't have an active subscription.</p>
          <Link href="/dashboard/billing/plans" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">
            Browse Plans <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  const {status, subscription} = data;
  const plan = subscription!.billingPlan;
  const currentStatus = status?.status || "UNKNOWN";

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
    TRIALING: <Calendar className="w-4 h-4" />,
    PAST_DUE: <AlertTriangle className="w-4 h-4" />,
    CANCELED: <XCircle className="w-4 h-4" />,
    PAUSED: <Calendar className="w-4 h-4" />,
    EXPIRED: <XCircle className="w-4 h-4" />,
    INCOMPLETE: <AlertTriangle className="w-4 h-4" />,
  };

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Subscription</h1>
        <p className="mt-2 text-sm text-slate-500">Manage your current subscription, billing cycle, and plan changes.</p>
      </header>

      {/* Subscription Overview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <CreditCard size={28} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{plan.name}</h2>
              <p className="mt-1 text-sm text-slate-500">{status.billingInterval} billing • {plan.currency}</p>
              <div className="mt-2 flex items-center gap-2">
                <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusColors[currentStatus] || "bg-slate-50 text-slate-700 border-slate-200"}`}>
                  {statusIcons[currentStatus] || null}
                  {currentStatus}
                </span>
                {status.cancelAtPeriodEnd && (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                    Cancels at period end
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 lg:w-auto">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-medium text-slate-500">Price</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {(status.billingInterval === "MONTHLY" ? plan.monthlyPriceCents : plan.annualPriceCents) / 100} {plan.currency}/{status.billingInterval === "MONTHLY" ? "mo" : "yr"}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-medium text-slate-500">Billing Period</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {status.currentPeriodEnd ? new Date(status.currentPeriodEnd).toLocaleDateString() : "—"}
              </dd>
            </div>
            {status.trialEnd && (
              <div className="rounded-xl bg-blue-50 px-4 py-3 border border-blue-200">
                <dt className="text-xs font-medium text-blue-700">Trial Ends</dt>
                <dd className="mt-1 font-bold text-blue-900">{new Date(status.trialEnd).toLocaleDateString()}</dd>
              </div>
            )}
            {status.gracePeriodEnd && (
              <div className="rounded-xl bg-amber-50 px-4 py-3 border border-amber-200">
                <dt className="text-xs font-medium text-amber-700">Grace Period Ends</dt>
                <dd className="mt-1 font-bold text-amber-900">{new Date(status.gracePeriodEnd).toLocaleDateString()}</dd>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Actions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 font-semibold text-slate-900">Subscription Actions</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {status.status === "ACTIVE" || status.status === "TRIALING" ? (
            <>
              <button className="col-span-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 hover:bg-red-100 transition flex items-center justify-center gap-2">
                <XCircle className="w-4 h-4" />
                Cancel Subscription
              </button>
            </>
          ) : status.status === "PAST_DUE" ? (
            <>
              <button className="col-span-3 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center justify-center gap-2">
                <RotateCcw className="w-4 h-4" />
                Retry Payment
              </button>
            </>
          ) : status.status === "CANCELED" || status.status === "EXPIRED" ? (
            <>
              <Link href="/dashboard/billing/plans" className="col-span-3 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center justify-center gap-2">
                <RotateCcw className="w-4 h-4" />
                Resubscribe
                <ArrowRight className="w-4 h-4" />
              </Link>
            </>
          ) : (
            <>
              <button className="col-span-3 rounded-xl border border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
                Contact Support
              </button>
            </>
          )}

          <Link href="/dashboard/billing/plans" className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition text-center">
            Change Plan
          </Link>
          <Link href="/dashboard/billing/invoices" className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition text-center">
            View Invoices
          </Link>
          <Link href="/dashboard/settings/billing" className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition text-center">
            Billing Settings
          </Link>
        </div>
      </section>

      {/* Recent Invoices */}
      {subscription!.invoices.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Recent Invoices</h2>
            <Link href="/dashboard/billing/invoices" className="text-sm text-indigo-600 hover:underline">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Period</th>
                  <th className="text-right py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                  <th className="text-center py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Status</th>
                </tr>
              </thead>
              <tbody>
                {subscription!.invoices.slice(0, 5).map((invoice) => (
                  <tr key={invoice.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-sm text-slate-900">{invoice.number}</td>
                    <td className="py-3 px-4 text-sm text-slate-600">
                      {new Date(invoice.periodStart).toLocaleDateString()} – {new Date(invoice.periodEnd).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right text-sm font-medium text-slate-900">
                      {(invoice.totalCents / 100).toFixed(2)} {invoice.currency}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        invoice.status === "PAID" ? "bg-emerald-50 text-emerald-700" :
                        invoice.status === "OPEN" ? "bg-blue-50 text-blue-700" :
                        invoice.status === "PAST_DUE" ? "bg-amber-50 text-amber-700" :
                        "bg-slate-50 text-slate-700"
                      }`}>
                        {invoice.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Recent Transactions */}
      {subscription!.transactions.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Recent Payments</h2>
            <Link href="/dashboard/billing/history" className="text-sm text-indigo-600 hover:underline">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Date</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Description</th>
                  <th className="text-right py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                  <th className="text-center py-3 px-4 text-xs font-semibold text-slate-500 uppercase">Status</th>
                </tr>
              </thead>
              <tbody>
                {subscription!.transactions.slice(0, 5).map((txn) => (
                  <tr key={txn.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 text-sm text-slate-600">{new Date(txn.initiatedAt).toLocaleDateString()}</td>
                    <td className="py-3 px-4 text-sm text-slate-900">{txn.description || txn.type}</td>
                    <td className="py-3 px-4 text-right text-sm font-medium text-slate-900">
                      {(txn.amountCents / 100).toFixed(2)} {txn.currency}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        txn.status === "SUCCESS" ? "bg-emerald-50 text-emerald-700" :
                        txn.status === "PENDING" ? "bg-blue-50 text-blue-700" :
                        txn.status === "FAILED" ? "bg-red-50 text-red-700" :
                        txn.status === "REFUNDED" ? "bg-amber-50 text-amber-700" :
                        "bg-slate-50 text-slate-700"
                      }`}>
                        {txn.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
