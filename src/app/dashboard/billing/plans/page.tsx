import {Check, CreditCard, ArrowRight, Sparkles} from "lucide-react";
import Link from "next/link";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

function formatPrice(cents: number, currency: string, interval: "MONTHLY" | "ANNUAL") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100) + `/${interval === "MONTHLY" ? "mo" : "yr"}`;
}

export default async function BillingPlansPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  const subscriptionStatus = await getSubscriptionStatus(workspace.id);
  const currentPlanId = subscriptionStatus.plan?.id;

  const plans = await db.billingPlan.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        {workspaceId: null},
        {workspaceId: workspace.id},
      ],
    },
    orderBy: [{sortOrder: "asc"}, {monthlyPriceCents: "asc"}],
  });

  const formatLimit = (value: number | null) => value === null ? "Unlimited" : value.toLocaleString();

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Plans & Pricing</h1>
        <p className="mt-2 text-sm text-slate-500">Choose the plan that best fits your workspace needs.</p>
      </header>

      {subscriptionStatus.hasSubscription && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 p-4">
          <p className="text-sm text-blue-800">
            You are currently on <strong>{subscriptionStatus.plan?.name}</strong> ({subscriptionStatus.billingInterval}). 
            <Link href="/dashboard/billing/subscription" className="underline hover:text-blue-700 ml-2">Manage subscription</Link>
          </p>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = plan.id === currentPlanId;
          const monthlyPrice = formatPrice(plan.monthlyPriceCents, plan.currency, "MONTHLY");
          const annualPrice = formatPrice(plan.annualPriceCents, plan.currency, "ANNUAL");
          const annualSavings = plan.monthlyPriceCents * 12 - plan.annualPriceCents;
          const savingsPercent = plan.monthlyPriceCents > 0 ? Math.round((annualSavings / (plan.monthlyPriceCents * 12)) * 100) : 0;

          return (
            <article 
              key={plan.id} 
              className={`relative rounded-2xl border p-6 transition ${isCurrent ? "border-indigo-500 bg-indigo-50 shadow-lg" : "border-slate-200 bg-white hover:border-indigo-300 hover:shadow-sm"}`}
            >
              {plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white">
                  Most Popular
                </div>
              )}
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
                  <span className="text-3xl font-bold text-slate-900">{monthlyPrice}</span>
                  <span className="ml-2 text-sm text-slate-500">/month</span>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <span className="text-lg font-semibold text-slate-900">{annualPrice}</span>
                  <span className="ml-2 text-sm text-slate-500">/year</span>
                  {savingsPercent > 0 && (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      Save {savingsPercent}%
                    </span>
                  )}
                </div>
              </div>

              <ul className="mb-6 space-y-3" role="list">
                {plan.maxSocialAccounts !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxSocialAccounts)} social accounts</span>
                  </li>
                )}
                {plan.maxPublishedPosts !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxPublishedPosts)} published posts/month</span>
                  </li>
                )}
                {plan.maxAIGenerations !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxAIGenerations)} AI generations/month</span>
                  </li>
                )}
                {plan.maxTeamMembers !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxTeamMembers)} team members</span>
                  </li>
                )}
                {plan.maxWebsites !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxWebsites)} websites</span>
                  </li>
                )}
                {plan.maxTrackedEvents !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxTrackedEvents)} tracked events/month</span>
                  </li>
                )}
                {plan.maxCRMContacts !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxCRMContacts)} CRM contacts</span>
                  </li>
                )}
                {plan.maxEmailSends !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxEmailSends)} email sends/month</span>
                  </li>
                )}
                {plan.maxAPIRequests !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxAPIRequests)} API requests/month</span>
                  </li>
                )}
                {plan.maxStorageGB !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxStorageGB)} GB storage</span>
                  </li>
                )}
                {plan.maxN8NIntegrations !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxN8NIntegrations)} n8n integrations</span>
                  </li>
                )}
                {plan.maxN8NExecutions !== undefined && (
                  <li className="flex items-start gap-3">
                    <Check className="mt-0.5 size-5 text-emerald-500 shrink-0" />
                    <span className="text-sm text-slate-600">{formatLimit(plan.maxN8NExecutions)} n8n executions/month</span>
                  </li>
                )}
                {plan.trialDays > 0 && (
                  <li className="flex items-start gap-3">
                    <Sparkles className="mt-0.5 size-5 text-amber-500 shrink-0" />
                    <span className="text-sm text-slate-600">{plan.trialDays}-day free trial</span>
                  </li>
                )}
              </ul>

              <div className="flex gap-3">
                {isCurrent ? (
                  <button className="flex-1 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-500 cursor-not-allowed">
                    Current Plan
                  </button>
                ) : subscriptionStatus.hasSubscription ? (
                  <>
                    <button className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
                      Switch Plan
                    </button>
                    <Link href="/dashboard/billing/checkout" className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition text-center">
                      Upgrade
                      <ArrowRight className="ml-2 w-4 h-4 inline-block" />
                    </Link>
                  </>
                ) : (
                  <Link href="/dashboard/billing/checkout" className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition text-center">
                    Get Started
                    <ArrowRight className="ml-2 w-4 h-4 inline-block" />
                  </Link>
                )}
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
