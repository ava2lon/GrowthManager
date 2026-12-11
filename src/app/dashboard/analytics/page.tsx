import Link from "next/link";
import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

const navItems = [
  { href: "/dashboard/analytics", label: "Overview", description: "Key metrics at a glance" },
  { href: "/dashboard/analytics/traffic", label: "Traffic", description: "Visitors, sessions, page views" },
  { href: "/dashboard/analytics/acquisition", label: "Acquisition", description: "Channels, sources, campaigns" },
  { href: "/dashboard/analytics/conversions", label: "Conversions", description: "Funnel, events, revenue" },
  { href: "/dashboard/analytics/revenue", label: "Revenue", description: "Attributed revenue, pipeline, ROI" },
  { href: "/dashboard/analytics/campaigns", label: "Campaigns", description: "Campaign performance" },
  { href: "/dashboard/analytics/social", label: "Social", description: "Social media analytics" },
  { href: "/dashboard/analytics/email", label: "Email", description: "Email marketing metrics" },
  { href: "/dashboard/analytics/attribution", label: "Attribution", description: "Touchpoint analysis" },
  { href: "/dashboard/analytics/reports", label: "Reports", description: "Saved & scheduled reports" },
] as const;

export default async function AnalyticsOverviewPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;
  
  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const [
    totalEvents,
    uniqueVisitors,
    sessions,
    pageViews,
    conversions,
    revenueEvents,
    recentEvents,
    topChannels,
    topCampaigns,
  ] = await Promise.all([
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since } } }),
    db.analyticsEvent.groupBy({ by: ["anonymousId"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, anonymousId: { not: null } } }),
    db.analyticsEvent.groupBy({ by: ["sessionId"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, sessionId: { not: null } } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "PAGE_VIEW" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: { in: ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP"] } } }),
    db.revenueEvent.aggregate({ where: { workspaceId: workspace.id, status: "VERIFIED", occurredAt: { gte: since } }, _sum: { amountUsd: true } }),
    db.analyticsEvent.findMany({
      where: { workspaceId: workspace.id, occurredAt: { gte: since } },
      orderBy: { occurredAt: "desc" },
      take: 10,
      select: { id: true, eventType: true, eventName: true, channel: true, occurredAt: true, contactId: true },
    }),
    db.analyticsEvent.groupBy({ by: ["channel"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 5 }),
    db.analyticsEvent.groupBy({ by: ["utmCampaign"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, utmCampaign: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 5 }),
  ]);

  const totalRevenue = revenueEvents._sum.amountUsd || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Unified view across website, CRM, email, social, and campaigns</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue={String(days)}
            onChange={e => window.location.href = `/dashboard/analytics?days=${e.target.value}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
          </select>
        </div>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Analytics sections">
        {navItems.map(item => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-lg border border-slate-200 bg-white px-4 py-3 hover:bg-slate-50 transition-colors"
          >
            <div className="font-medium text-slate-900">{item.label}</div>
            <div className="mt-0.5 text-xs text-slate-500">{item.description}</div>
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Events" value={totalEvents.toLocaleString()} icon="activity" />
        <MetricCard label="Unique Visitors" value={uniqueVisitors.length.toLocaleString()} icon="users" />
        <MetricCard label="Sessions" value={sessions.length.toLocaleString()} icon="mouse-pointer" />
        <MetricCard label="Page Views" value={pageViews.toLocaleString()} icon="file-text" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Conversions" value={conversions.toLocaleString()} icon="target" />
        <MetricCard label="Revenue (USD)" value={`$${Number(totalRevenue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} icon="dollar-sign" />
        <MetricCard label="Avg. Session Events" value={sessions.length > 0 ? (totalEvents / sessions.length).toFixed(1) : "0"} icon="trending-up" />
        <MetricCard label="Conversion Rate" value={sessions.length > 0 ? `${((conversions / sessions.length) * 100).toFixed(2)}%` : "0%"} icon="percent" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Channels</h2>
          <p className="mt-1 text-sm text-slate-500">Channels driving the most events in the last {days} days</p>
          <div className="mt-4 space-y-3">
            {topChannels.length > 0 ? (
              topChannels.map(c => (
                <div key={c.channel} className="flex items-center justify-between">
                  <span className="text-sm text-slate-700 capitalize">{c.channel}</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{c._count.id.toLocaleString()}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No channel data available</p>
            )}
          </div>
          <Link href="/dashboard/analytics/acquisition" className="mt-4 inline-block text-sm font-semibold text-indigo-700 hover:text-indigo-900">View all channels →</Link>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Campaigns</h2>
          <p className="mt-1 text-sm text-slate-500">Campaigns with the most tracked events</p>
          <div className="mt-4 space-y-3">
            {topCampaigns.length > 0 ? (
              topCampaigns.map(c => (
                <div key={c.utmCampaign} className="flex items-center justify-between">
                  <span className="text-sm text-slate-700 truncate max-w-[200px]">{c.utmCampaign}</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{c._count.id.toLocaleString()}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No campaign data available</p>
            )}
          </div>
          <Link href="/dashboard/analytics/campaigns" className="mt-4 inline-block text-sm font-semibold text-indigo-700 hover:text-indigo-900">View all campaigns →</Link>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Recent Events</h2>
          <Link href="/dashboard/analytics" className="text-sm font-semibold text-indigo-700 hover:text-indigo-900">View all →</Link>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="pb-3 pr-4 font-medium">Time</th>
                <th className="pb-3 pr-4 font-medium">Event</th>
                <th className="pb-3 pr-4 font-medium">Type</th>
                <th className="pb-3 pr-4 font-medium">Channel</th>
                <th className="pb-3 font-medium">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentEvents.map(event => (
                <tr key={event.id}>
                  <td className="py-3 pr-4 text-slate-600">{format(event.occurredAt, "MMM d, HH:mm")}</td>
                  <td className="py-3 pr-4 font-medium text-slate-900">{event.eventName}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{event.eventType}</span>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{event.channel || "—"}</td>
                  <td className="py-3 text-slate-600">{event.contactId ? "Identified" : "Anonymous"}</td>
                </tr>
              ))}
              {recentEvents.length === 0 && (
                <tr><td colSpan={5} className="py-8 text-center text-slate-500">No events in this period</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-500">
          Events shown are limited to the latest 10. Use the navigation above to explore specific analytics sections.
        </p>
      </section>
    </div>
  );
}

function MetricCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  const icons: Record<string, React.ReactElement> = {
    activity: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
    users: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>,
    "mouse-pointer": <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" /></svg>,
    "file-text": <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>,
    target: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>,
    "dollar-sign": <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    "trending-up": <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>,
    percent: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>,
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
        </div>
        <div className="rounded-lg bg-slate-100 p-2 text-slate-600">{icons[icon]}</div>
      </div>
    </div>
  );
}
