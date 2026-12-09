"use client";

import {useState, useEffect} from "react";
import {CreditCard, Calendar, AlertTriangle, CheckCircle, Loader2, ArrowRight, X} from "lucide-react";
import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

interface Plan {
  id: string;
  name: string;
  description?: string | null;
  monthlyPriceCents: number;
  annualPriceCents: number;
  currency: string;
  trialDays: number;
  maxSocialAccounts: number | null;
  maxPublishedPosts: number | null;
  maxAIGenerations: number | null;
  maxTeamMembers: number | null;
}

async function getCheckoutData(workspaceId: string) {
  const [subscriptionStatus, plans] = await Promise.all([
    getSubscriptionStatus(workspaceId),
    db.billingPlan.findMany({
      where: {status: "ACTIVE", OR: [{workspaceId: null}, {workspaceId}]},
      orderBy: [{sortOrder: "asc"}, {monthlyPriceCents: "asc"}],
    }),
  ]);
  return {subscriptionStatus, plans};
}

export default async function CheckoutPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const {subscriptionStatus, plans} = await getCheckoutData(workspace.id);

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Checkout</h1>
        <p className="mt-2 text-sm text-slate-500">Select a plan and billing interval to start your subscription.</p>
      </header>

      {subscriptionStatus.hasSubscription && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 p-4">
          <p className="text-sm text-blue-800">
            You already have an active <strong>{subscriptionStatus.plan?.name}</strong> subscription. 
            <Link href="/dashboard/billing/subscription" className="underline hover:text-blue-700 ml-2">Manage subscription</Link>
            or choose a new plan below to switch.
          </p>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = subscriptionStatus.plan?.id === plan.id;
          
          return (
            <article 
              key={plan.id} 
              className={`relative rounded-2xl border p-6 transition ${isCurrent ? "border-indigo-500 bg-indigo-50 shadow-lg" : "border-slate-200 bg-white hover:border-indigo-300 hover:shadow-sm"}`}
            >
              {isCurrent && (
                <div className="absolute -top-3 right-4 rounded-full bg-emerald-500 px-3 py-1 text-xs font-semibold text-white">
                  Current Plan
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-xl font-bold text-slate-900">{plan.name}</h3>
                {plan.description && <p className="mt-2 text-sm text-slate-500">{plan.description}</p>}
              </div>

              <div className="mb-6 space-y-3">
                <div>
                  <span className="text-3xl font-bold text-slate-900">
                    {(plan.monthlyPriceCents / 100).toFixed(0)} {plan.currency}
                  </span>
                  <span className="ml-2 text-sm text-slate-500">/month</span>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <span className="text-lg font-semibold text-slate-900">
                    {(plan.annualPriceCents / 100).toFixed(0)} {plan.currency}
                  </span>
                  <span className="ml-2 text-sm text-slate-500">/year</span>
                  {plan.monthlyPriceCents * 12 > plan.annualPriceCents && (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      Save {Math.round((1 - plan.annualPriceCents / (plan.monthlyPriceCents * 12)) * 100)}%
                    </span>
                  )}
                </div>
              </div>

              <ul className="mb-6 space-y-3" role="list">
                {plan.maxSocialAccounts !== null && (
                  <li className="flex items-start gap-3">
                    <CheckCircle className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{plan.maxSocialAccounts === 0 ? "Unlimited" : plan.maxSocialAccounts.toLocaleString()} social accounts</span>
                  </li>
                )}
                {plan.maxPublishedPosts !== null && (
                  <li className="flex items-start gap-3">
                    <CheckCircle className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{plan.maxPublishedPosts === 0 ? "Unlimited" : plan.maxPublishedPosts.toLocaleString()} published posts/month</span>
                  </li>
                )}
                {plan.maxAIGenerations !== null && (
                  <li className="flex items-start gap-3">
                    <CheckCircle className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{plan.maxAIGenerations === 0 ? "Unlimited" : plan.maxAIGenerations.toLocaleString()} AI generations/month</span>
                  </li>
                )}
                {plan.maxTeamMembers !== null && (
                  <li className="flex items-start gap-3">
                    <CheckCircle className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{plan.maxTeamMembers === 0 ? "Unlimited" : plan.maxTeamMembers.toLocaleString()} team members</span>
                  </li>
                )}
                {plan.trialDays > 0 && (
                  <li className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 size-5 text-amber-500 shrink-0" />
                    <span className="text-sm text-slate-600">{plan.trialDays}-day free trial</span>
                  </li>
                )}
              </ul>

              <div className="space-y-3">
                <button className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center justify-center gap-2">
                  Select Monthly
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition flex items-center justify-center gap-2">
                  Select Annual
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {plans.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <CreditCard className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 text-lg font-semibold text-slate-900">No plans available</h3>
          <p className="mt-2 text-sm text-slate-500">Contact your administrator to set up billing plans.</p>
        </div>
      )}
    </div>
  );
}
