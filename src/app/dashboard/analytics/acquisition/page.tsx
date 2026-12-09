import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";

export default async function AcquisitionPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const [
    byChannel,
    byMedium,
    byCampaign,
    bySource,
    byContent,
    byTerm,
    newLeads,
    newContacts,
    signups,
    formSubmissions,
    firstTouch,
    lastTouch,
  ] = await Promise.all([
    db.analyticsEvent.groupBy({ by: ["channel"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    db.analyticsEvent.groupBy({ by: ["medium"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, medium: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
    db.analyticsEvent.groupBy({ by: ["utmCampaign"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, utmCampaign: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.analyticsEvent.groupBy({ by: ["utmSource"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, utmSource: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.analyticsEvent.groupBy({ by: ["utmContent"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, utmContent: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.analyticsEvent.groupBy({ by: ["utmTerm"], where: { workspaceId: workspace.id, occurredAt: { gte: since }, utmTerm: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "LEAD_CREATED" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "CONTACT_CREATED" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "SIGNUP" } }),
    db.analyticsEvent.count({ where: { workspaceId: workspace.id, occurredAt: { gte: since }, eventType: "FORM_SUBMIT" } }),
    db.$queryRaw<Array<{ channel: string; count: bigint }>>`
      SELECT "channel", count(*)::bigint as count
      FROM (
        SELECT DISTINCT ON ("anonymousId", "sessionId") "channel"
        FROM "AnalyticsEvent"
        WHERE "workspaceId" = ${workspace.id} AND "occurredAt" >= ${since} AND "occurredAt" <= ${now}
          AND "channel" IS NOT NULL AND "trackingAllowed" = true
        ORDER BY "anonymousId", "sessionId", "occurredAt" ASC
      ) first_touches
      GROUP BY "channel"
      ORDER BY count DESC
    `,
    db.$queryRaw<Array<{ channel: string; count: bigint }>>`
      SELECT "channel", count(*)::bigint as count
      FROM (
        SELECT DISTINCT ON ("anonymousId", "sessionId") "channel"
        FROM "AnalyticsEvent"
        WHERE "workspaceId" = ${workspace.id} AND "occurredAt" >= ${since} AND "occurredAt" <= ${now}
          AND "channel" IS NOT NULL AND "trackingAllowed" = true
        ORDER BY "anonymousId", "sessionId", "occurredAt" DESC
      ) last_touches
      GROUP BY "channel"
      ORDER BY count DESC
    `,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Acquisition Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Where your visitors come from and how they convert</p>
        </div>
        <select
          defaultValue={String(days)}
          onChange={e => window.location.href = `/dashboard/analytics/acquisition?days=${e.target.value}`}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="New Leads" value={newLeads.toLocaleString()} />
        <MetricCard label="New Contacts" value={newContacts.toLocaleString()} />
        <MetricCard label="Signups" value={signups.toLocaleString()} />
        <MetricCard label="Form Submissions" value={formSubmissions.toLocaleString()} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">First Touch Attribution</h2>
          <p className="mt-1 text-sm text-slate-500">Channel of first tracked interaction per session</p>
          <div className="mt-4 space-y-3">
            {firstTouch.map(c => (
              <div key={c.channel} className="flex items-center justify-between">
                <span className="text-sm text-slate-700 capitalize">{c.channel}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{Number(c.count).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Last Touch Attribution</h2>
          <p className="mt-1 text-sm text-slate-500">Channel of last tracked interaction per session</p>
          <div className="mt-4 space-y-3">
            {lastTouch.map(c => (
              <div key={c.channel} className="flex items-center justify-between">
                <span className="text-sm text-slate-700 capitalize">{c.channel}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{Number(c.count).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">By Channel</h2>
          <div className="mt-4 space-y-3">
            {byChannel.map(c => (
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
            {byMedium.map(m => (
              <div key={m.medium} className="flex items-center justify-between">
                <span className="text-sm text-slate-700">{m.medium}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{m._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Campaigns (UTM)</h2>
          <div className="mt-4 space-y-2">
            {byCampaign.map((c, i) => (
              <div key={c.utmCampaign} className="flex items-center gap-3">
                <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900 truncate">{c.utmCampaign}</p>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{c._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Sources (UTM)</h2>
          <div className="mt-4 space-y-2">
            {bySource.map((s, i) => (
              <div key={s.utmSource} className="flex items-center gap-3">
                <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900 truncate">{s.utmSource}</p>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{s._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Content (UTM)</h2>
          <div className="mt-4 space-y-2">
            {byContent.map((c, i) => (
              <div key={c.utmContent} className="flex items-center gap-3">
                <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900 truncate">{c.utmContent}</p>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{c._count.id.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Top Terms (UTM)</h2>
          <div className="mt-4 space-y-2">
            {byTerm.map((t, i) => (
              <div key={t.utmTerm} className="flex items-center gap-3">
                <span className="w-6 text-sm font-medium text-slate-500">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-900 truncate">{t.utmTerm}</p>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">{t._count.id.toLocaleString()}</span>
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
