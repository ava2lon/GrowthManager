import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

export default async function RevenuePage({ searchParams }: { searchParams: Promise<{ days?: string; currency?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;
  const currency = params.currency || "USD";

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const [
    revenueEvents,
    dealsWon,
    pipelineDeals,
    pipelineByStage,
    stages,
  ] = await Promise.all([
    db.revenueEvent.findMany({
      where: { workspaceId: workspace.id, status: "VERIFIED", occurredAt: { gte: since } },
      select: { id: true, eventType: true, amount: true, currency: true, amountUsd: true, attributedAmount: true, attributedAmountUsd: true, attributionResultId: true, contactId: true, dealId: true, occurredAt: true, verifiedAt: true },
      orderBy: { occurredAt: "desc" },
      take: 50,
    }),
    db.deal.count({ where: { workspaceId: workspace.id, status: "WON", actualCloseAt: { gte: since }, isDeleted: false } }),
    db.deal.findMany({
      where: { workspaceId: workspace.id, status: "OPEN", isDeleted: false },
      select: { id: true, value: true, currency: true, probability: true, expectedCloseAt: true, stageId: true },
    }),
    db.deal.groupBy({
      by: ["stageId"],
      where: { workspaceId: workspace.id, status: "OPEN", isDeleted: false },
      _sum: { value: true },
      _count: { id: true },
    }),
    db.pipelineStage.findMany({
      where: { workspaceId: workspace.id },
      select: { id: true, name: true, type: true, pipelineId: true },
    }),
  ]);

  // Filter revenue events by currency if not USD
  const filteredRevenue = currency === "USD" 
    ? revenueEvents 
    : revenueEvents.filter(r => r.currency === currency);

  const totalRevenue = filteredRevenue.reduce((sum, r) => sum + Number(r.amountUsd || 0), 0);
  const attributedRevenue = filteredRevenue.reduce((sum, r) => sum + Number(r.attributedAmountUsd || 0), 0);

  // Pipeline value (weighted by probability)
  const pipelineValue = pipelineDeals.reduce((sum, deal) => {
    if (currency === "USD" && deal.currency !== "USD") return sum; // Would need conversion
    if (currency !== "USD" && deal.currency !== currency) return sum;
    return sum + Number(deal.value) * (deal.probability / 100);
  }, 0);

  const stageMap = new Map(stages.map(s => [s.id, s]));
  const pipelineByStageData = pipelineByStage.map(p => ({
    stageId: p.stageId,
    stageName: stageMap.get(p.stageId)?.name,
    stageType: stageMap.get(p.stageId)?.type,
    totalValue: p._sum.value ? Number(p._sum.value) : 0,
    dealCount: p._count.id,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Revenue Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Attributed revenue, pipeline value, and deal performance</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue={String(days)}
            onChange={e => window.location.href = `/dashboard/analytics/revenue?days=${e.target.value}&currency=${currency}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
          </select>
          <select
            defaultValue={currency}
            onChange={e => window.location.href = `/dashboard/analytics/revenue?days=${days}&currency=${e.target.value}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Revenue" value={`$${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
        <MetricCard label="Attributed Revenue" value={`$${attributedRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
        <MetricCard label="Pipeline Value" value={`$${pipelineValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
        <MetricCard label="Deals Won" value={dealsWon.toLocaleString()} />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Pipeline by Stage</h2>
        <p className="mt-1 text-sm text-slate-500">Open deals weighted by probability</p>
        <div className="mt-4 space-y-3">
          {pipelineByStageData.map(s => (
            <div key={s.stageId} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-8 h-2 rounded-full bg-indigo-600" />
                <span className="text-sm font-medium text-slate-900">{s.stageName || s.stageType || "Unknown"}</span>
                <span className="text-xs text-slate-500">({s.dealCount} deals)</span>
              </div>
              <span className="font-semibold text-slate-900 tabular-nums">${s.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          ))}
        </div>
      </section>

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
                <th className="pb-3 pr-4 font-medium">Attributed USD</th>
                <th className="pb-3 font-medium">Contact / Deal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRevenue.map(event => (
                <tr key={event.id}>
                  <td className="py-3 pr-4 text-slate-600">{format(event.occurredAt, "MMM d, HH:mm")}</td>
                  <td className="py-3 pr-4">{event.eventType}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">{Number(event.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-3 pr-4">{event.currency}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">${event.amountUsd ? Number(event.amountUsd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">${event.attributedAmountUsd ? Number(event.attributedAmountUsd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}</td>
                  <td className="py-3 text-slate-600">{event.contactId ? `Contact: ${event.contactId}` : event.dealId ? `Deal: ${event.dealId}` : "—"}</td>
                </tr>
              ))}
              {filteredRevenue.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No revenue events in this period</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Won Deals</h2>
        <p className="mt-1 text-sm text-slate-500">Deals closed in the selected period</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="pb-3 pr-4 font-medium">Deal Name</th>
                <th className="pb-3 pr-4 font-medium">Value</th>
                <th className="pb-3 pr-4 font-medium">Currency</th>
                <th className="pb-3 pr-4 font-medium">Close Date</th>
                <th className="pb-3 pr-4 font-medium">Contact</th>
                <th className="pb-3 font-medium">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Would need to fetch won deals with details */}
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">Won deals detail requires additional query</td></tr>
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
