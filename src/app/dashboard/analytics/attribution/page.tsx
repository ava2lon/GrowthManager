import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";
import type { Prisma } from "@prisma/client";

export default async function AttributionPage({ searchParams }: { searchParams: Promise<{ days?: string; model?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;
  const models = ["FIRST_TOUCH", "LAST_TOUCH", "LINEAR", "POSITION_BASED", "TIME_DECAY"] as const;
  const requestedModel = params.model;
  const model = (models.includes(requestedModel as (typeof models)[number]) ? requestedModel : "LINEAR") as Prisma.AttributionResultWhereInput["model"];

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const [results, totalCount, config] = await Promise.all([
    db.attributionResult.findMany({
      where: { workspaceId: workspace.id, model, computedAt: { gte: since, lte: now } },
      orderBy: { computedAt: "desc" },
      take: 50,
      select: {
        id: true,
        model: true,
        attributionWindowDays: true,
        conversionType: true,
        conversionValue: true,
        conversionCurrency: true,
        attributedTouchpoints: true,
        channelAttribution: true,
        mediumAttribution: true,
        campaignAttribution: true,
        computedAt: true,
        contactId: true,
        dealId: true,
      },
    }),
    db.attributionResult.count({ where: { workspaceId: workspace.id, model: model as any, computedAt: { gte: since, lte: now } } }),
    db.analyticsConfiguration.findUnique({ where: { workspaceId: workspace.id } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Attribution Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Understand which touchpoints drive conversions</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue={String(days)}
            onChange={e => window.location.href = `/dashboard/analytics/attribution?days=${e.target.value}&model=${model}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
          </select>
          <select
            defaultValue={model}
            onChange={e => window.location.href = `/dashboard/analytics/attribution?days=${days}&model=${e.target.value}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {models.map(m => <option key={m} value={m}>{m.replace(/_/g, " ")}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <h3 className="font-medium text-slate-900">Attribution Model: {model.replace(/_/g, " ")}</h3>
        <p className="mt-1 text-sm text-slate-600">
          {model === "FIRST_TOUCH" && "100% credit to the first touchpoint in the journey"}
          {model === "LAST_TOUCH" && "100% credit to the last touchpoint before conversion"}
          {model === "LINEAR" && "Equal credit distributed across all touchpoints"}
          {model === "POSITION_BASED" && `40% first, 40% last, 20% middle (configurable: ${config?.positionBasedFirstWeight || 0.4}/${config?.positionBasedLastWeight || 0.4}/${config?.positionBasedMiddleWeight || 0.2})`}
          {model === "TIME_DECAY" && `Exponential decay with ${config?.timeDecayHalfLifeDays || 7}-day half-life (more recent touchpoints get more credit)`}
        </p>
        <p className="mt-2 text-sm text-slate-500">Attribution window: {config?.attributionWindowDays || 90} days</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard label="Total Attributions" value={totalCount.toLocaleString()} />
        <MetricCard label="Model" value={model.replace(/_/g, " ")} />
        <MetricCard label="Window" value={`${config?.attributionWindowDays || 90} days`} />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Attribution Results</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="pb-3 pr-4 font-medium">Date</th>
                <th className="pb-3 pr-4 font-medium">Conversion</th>
                <th className="pb-3 pr-4 font-medium">Value</th>
                <th className="pb-3 pr-4 font-medium">Touchpoints</th>
                <th className="pb-3 pr-4 font-medium">Top Channel</th>
                <th className="pb-3 font-medium">Contact / Deal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map(result => {
                const touchpoints = result.attributedTouchpoints as Array<{ touchpointId: string; weight: number; channel: string | null }> | null;
                const channelAttr = result.channelAttribution as Record<string, { revenue: string; conversions: number; weight: number }> | null;
                const topChannel = channelAttr ? Object.entries(channelAttr).sort((a, b) => Number(b[1].revenue) - Number(a[1].revenue))[0] : null;
                return (
                  <tr key={result.id}>
                    <td className="py-3 pr-4 text-slate-600">{format(result.computedAt, "MMM d, HH:mm")}</td>
                    <td className="py-3 pr-4">{result.conversionType}</td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {result.conversionValue ? `${Number(result.conversionValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${result.conversionCurrency || ""}` : "—"}
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-slate-900">{touchpoints?.length || 0}</td>
                    <td className="py-3 pr-4 text-slate-700">{topChannel ? topChannel[0] : "—"}</td>
                    <td className="py-3 text-slate-600">{result.contactId ? `Contact: ${result.contactId}` : result.dealId ? `Deal: ${result.dealId}` : "—"}</td>
                  </tr>
                );
              })}
              {results.length === 0 && (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No attribution results. Run attribution computation to generate.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Channel Attribution (Aggregated)</h2>
        <p className="mt-1 text-sm text-slate-500">Sum of attributed revenue across all conversions by channel</p>
        <div className="mt-4">
          <p className="text-sm text-slate-500">Aggregated channel attribution requires processing all attribution results. Use the API to trigger recomputation.</p>
        </div>
      </section>

      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5">
        <h3 className="font-semibold text-slate-900">Actions</h3>
        <p className="mt-1 text-sm text-slate-600">Attribution results are computed asynchronously. Use the API to trigger recomputation.</p>
        <div className="mt-3 flex gap-2">
          <button
            onClick={async () => {
              const res = await fetch("/api/v1/analytics/attribution", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ model, since: since.toISOString() }),
              });
              const data = await res.json();
              alert(`Attribution recomputation triggered: ${data.data?.processed || 0} processed, ${data.data?.failed || 0} failed`);
            }}
            className="rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            Recompute Attribution
          </button>
          <button
            onClick={async () => {
              const res = await fetch("/api/v1/analytics/attribution", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ since: since.toISOString() }),
              });
              const data = await res.json();
              alert(`Revenue attribution triggered: ${data.data?.processed || 0} processed, ${data.data?.failed || 0} failed`);
            }}
            className="rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            Attribute Revenue
          </button>
        </div>
      </div>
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
