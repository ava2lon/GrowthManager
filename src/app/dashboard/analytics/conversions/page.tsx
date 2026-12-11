import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";
import { AnalyticsEventType } from "@prisma/client";

export default async function ConversionsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const conversionEventTypes: AnalyticsEventType[] = ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP", "REVENUE"];

  const [
    totalConversions,
    byEventType,
    byChannel,
    byMedium,
    byCampaign,
    conversionValue,
    revenueEvents,
    pageViews,
    sessions,
    formSubmissions,
    signups,
    leadsCreated,
    dealsWon,
  ] = await Promise.all([
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: conversionEventTypes } } }),
    db.analyticsEvent.groupBy({ by: ["eventType"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: conversionEventTypes } }, _count: { id: true } }),
    db.analyticsEvent.groupBy({ by: ["channel"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: conversionEventTypes }, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    db.analyticsEvent.groupBy({ by: ["medium"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: conversionEventTypes }, medium: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    db.analyticsEvent.groupBy({ by: ["utmCampaign"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: conversionEventTypes }, utmCampaign: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.analyticsEvent.aggregate({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: conversionEventTypes } }, _sum: { conversionValue: true } }),
    db.revenueEvent.findMany({
      where: { workspaceId: workspace.id, status: "VERIFIED", occurredAt: { gte: since } },
      select: { id: true, eventType: true, amount: true, currency: true, amountUsd: true, occurredAt: true, contactId: true, dealId: true },
      orderBy: { occurredAt: "desc" },
      take: 20,
    }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "PAGE_VIEW" } }),
    db.analyticsEvent.groupBy({ by: ["sessionId"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, sessionId: { not: null } } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "FORM_SUBMIT" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "SIGNUP" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "LEAD_CREATED" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "DEAL_WON" } }),
  ]);

  const funnelSteps = [
    { step: "Page Views", count: pageViews },
    { step: "Sessions", count: sessions.length },
    { step: "Form Submissions", count: formSubmissions },
    { step: "Signups", count: signups },
    { step: "Leads Created", count: leadsCreated },
    { step: "Deals Won", count: dealsWon },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Conversions Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Track conversion events, funnel performance, and revenue</p>
        </div>
        <select
          defaultValue={String(days)}
          onChange={e => window.location.href = `/dashboard/analytics/conversions?days=${e.target.value}`}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Conversions" value={totalConversions.toLocaleString()} />
        <MetricCard label="Conversion Value" value={`${Number(conversionValue._sum?.conversionValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
        <MetricCard label="Revenue Events" value={revenueEvents.length.toLocaleString()} />
        <MetricCard label="Total Revenue (USD)" value={`$${revenueEvents.reduce((sum, r) => sum + Number(r.amountUsd || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Conversion Funnel</h2>
        <p className="mt-1 text-sm text-slate-500">Sequential conversion steps from page view to deal won</p>
        <div className="mt-4 space-y-3">
          {funnelSteps.map((step, i) => {
            const prevCount = i > 0 ? funnelSteps[i - 1].count : step.count;
            const rate = prevCount > 0 ? (step.count / prevCount) * 100 : 0;
            const overallRate = funnelSteps[0].count > 0 ? (step.count / funnelSteps[0].count) * 100 : 0;
            return (
              <div key={step.step} className="flex items-center gap-4">
                <div className="w-40 text-sm font-medium text-slate-700">{step.step}</div>
                <div className="flex-1 h-6 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all"
                    style={{ width: `${Math.max((step.count / funnelSteps[0].count) * 100, step.count > 0 ? 2 : 0)}%` }}
                  />
                </div>
                <div className="w-24 text-sm font-semibold text-slate-900 tabular-nums text-right">{step.count.toLocaleString()}</div>
                <div className="w-20 text-sm text-slate-500 text-right">{i > 0 ? `${rate.toFixed(1)}%` : "100%"}</div>
                <div className="w-20 text-sm text-slate-500 text-right">{overallRate.toFixed(1)}% overall</div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Conversions by Type</h2>
          <div className="mt-4 space-y-3">
            {byEventType.map(e => (
              <div key={e.eventType} className="flex items-center justify-between">
                <span className="text-sm text-slate-700">{e.eventType}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{(e._count?.id ?? 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Conversions by Channel</h2>
          <div className="mt-4 space-y-3">
            {byChannel.map(c => (
              <div key={c.channel} className="flex items-center justify-between">
                <span className="text-sm text-slate-700 capitalize">{c.channel}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{(c._count?.id ?? 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Conversions by Medium</h2>
          <div className="mt-4 space-y-3">
            {byMedium.map(m => (
              <div key={m.medium} className="flex items-center justify-between">
                <span className="text-sm text-slate-700">{m.medium}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{(m._count?.id ?? 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Campaigns</h2>
          <div className="mt-4 space-y-2">
            {byCampaign.map((c, i) => (
              <div key={c.utmCampaign} className="flex items-center gap-3">
                <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900 truncate">{c.utmCampaign}</p>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{(c._count?.id ?? 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Recent Revenue Events</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="pb-3 pr-4 font-medium">Date</th>
                <th className="pb-3 pr-4 font-medium">Type</th>
                <th className="pb-3 pr-4 font-medium">Amount</th>
                <th className="pb-3 pr-4 font-medium">Currency</th>
                <th className="pb-3 pr-4 font-medium">USD</th>
                <th className="pb-3 font-medium">Contact</th>
                <th className="pb-3 font-medium">Deal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {revenueEvents.map(event => (
                <tr key={event.id}>
                  <td className="py-3 pr-4 text-slate-600">{format(event.occurredAt, "MMM d, HH:mm")}</td>
                  <td className="py-3 pr-4">{event.eventType}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">{Number(event.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-3 pr-4">{event.currency}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">${event.amountUsd ? Number(event.amountUsd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}</td>
                  <td className="py-3 pr-4 text-slate-600">{event.contactId || "—"}</td>
                  <td className="py-3 text-slate-600">{event.dealId || "—"}</td>
                </tr>
              ))}
              {revenueEvents.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No revenue events in this period</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
    </div>
  );
}
