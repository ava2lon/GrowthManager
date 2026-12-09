import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

export default async function TrafficPage({ searchParams }: { searchParams: Promise<{ days?: string; groupBy?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;
  const groupBy = params.groupBy || "day";

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const [
    totalEvents,
    uniqueVisitors,
    sessions,
    pageViews,
    eventsByType,
    eventsByChannel,
    eventsByMedium,
    topPages,
    topReferrers,
    timeSeries,
  ] = await Promise.all([
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since } } }),
    db.analyticsEvent.groupBy({ by: ["anonymousId"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, anonymousId: { not: null } } }),
    db.analyticsEvent.groupBy({ by: ["sessionId"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, sessionId: { not: null } } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "PAGE_VIEW" } }),
    db.analyticsEvent.groupBy({ by: ["eventType"], where: { workspaceId: workspace.id, occurredAt: { gte: since } }, _count: { id: true } }),
    db.analyticsEvent.groupBy({ by: ["channel"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    db.analyticsEvent.groupBy({ by: ["medium"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, medium: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    db.analyticsEvent.groupBy({ by: ["pagePath"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "PAGE_VIEW", pagePath: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.analyticsEvent.groupBy({ by: ["referrerUrl"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, referrerUrl: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.$queryRaw<Array<{ period: string; count: bigint }>>`
      SELECT to_char("occurredAt" AT TIME ZONE 'UTC', ${groupBy === "hour" ? "YYYY-MM-DD HH24" : groupBy === "day" ? "YYYY-MM-DD" : groupBy === "week" ? "YYYY-WW" : "YYYY-MM"}) as period, count(*)::bigint as count
      FROM "AnalyticsEvent"
      WHERE "workspaceId" = ${workspace.id} AND "occurredAt" >= ${since} AND "occurredAt" <= ${now}
      GROUP BY period
      ORDER BY period ASC
    `,
  ]);

  const bounceRate = sessions.length > 0 ? 0 : 0; // Simplified

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Traffic Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Website visitors, sessions, and page views</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue={String(days)}
            onChange={e => window.location.href = `/dashboard/analytics/traffic?days=${e.target.value}&groupBy=${groupBy}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
          </select>
          <select
            defaultValue={groupBy}
            onChange={e => window.location.href = `/dashboard/analytics/traffic?days=${days}&groupBy=${e.target.value}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="hour">Hourly</option>
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Events" value={totalEvents.toLocaleString()} />
        <MetricCard label="Unique Visitors" value={uniqueVisitors.length.toLocaleString()} />
        <MetricCard label="Sessions" value={sessions.length.toLocaleString()} />
        <MetricCard label="Page Views" value={pageViews.toLocaleString()} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Events Over Time</h2>
          <p className="mt-1 text-sm text-slate-500">Aggregated by {groupBy}</p>
          <div className="mt-4 h-64">
            {timeSeries.length > 0 ? (
              <SimpleChart data={timeSeries.map(t => ({ label: t.period, value: Number(t.count) }))} />
            ) : (
              <p className="text-center text-slate-500 py-20">No time series data available</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Events by Type</h2>
          <div className="mt-4 space-y-3">
            {eventsByType.map(e => (
              <div key={e.eventType} className="flex items-center justify-between">
                <span className="text-sm text-slate-700">{e.eventType}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{e._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Pages</h2>
          <div className="mt-4 space-y-2">
            {topPages.length > 0 ? (
              topPages.map((p, i) => (
                <div key={p.pagePath} className="flex items-center gap-3">
                  <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-900 truncate">{p.pagePath}</p>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{p._count.id.toLocaleString()}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No page view data available</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Referrers</h2>
          <div className="mt-4 space-y-2">
            {topReferrers.length > 0 ? (
              topReferrers.map((r, i) => (
                <div key={r.referrerUrl} className="flex items-center gap-3">
                  <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-900 truncate">{r.referrerUrl}</p>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{r._count.id.toLocaleString()}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No referrer data available</p>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">By Channel</h2>
          <div className="mt-4 space-y-3">
            {eventsByChannel.map(c => (
              <div key={c.channel} className="flex items-center justify-between">
                <span className="text-sm text-slate-700 capitalize">{c.channel}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{c._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">By Medium</h2>
          <div className="mt-4 space-y-3">
            {eventsByMedium.map(m => (
              <div key={m.medium} className="flex items-center justify-between">
                <span className="text-sm text-slate-700">{m.medium}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{m._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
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

function SimpleChart({ data }: { data: Array<{ label: string; value: number }> }) {
  const maxValue = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="flex items-end justify-center h-full gap-1 px-2">
      {data.slice(-40).map((d, i) => (
        <div key={i} className="flex-1 flex items-end min-w-[8px]" title={`${d.label}: ${d.value}`}>
          <div
            className="w-full bg-indigo-600 rounded-t transition-all hover:bg-indigo-700"
            style={{ height: `${(d.value / maxValue) * 100}%`, minHeight: d.value > 0 ? "4px" : "0" }}
          />
        </div>
      ))}
    </div>
  );
}
