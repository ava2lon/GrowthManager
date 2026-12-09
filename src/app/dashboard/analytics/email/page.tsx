import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

export default async function EmailPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const [campaigns, totals] = await Promise.all([
    db.emailCampaign.findMany({
      where: { workspaceId: workspace.id, sentAt: { gte: since, lte: now } },
      orderBy: { sentAt: "desc" },
      take: 20,
      select: {
        id: true,
        name: true,
        subject: true,
        status: true,
        sentAt: true,
        totalRecipients: true,
        sentCount: true,
        deliveredCount: true,
        openedCount: true,
        clickedCount: true,
        bouncedCount: true,
        complainedCount: true,
        unsubscribedCount: true,
      },
    }),
    db.emailDelivery.aggregate({
      where: { workspaceId: workspace.id, sentAt: { gte: since, lte: now } },
      _count: { id: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Email Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Campaign performance and delivery metrics</p>
        </div>
        <select
          defaultValue={String(days)}
          onChange={e => window.location.href = `/dashboard/analytics/email?days=${e.target.value}`}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard label="Campaigns Sent" value={campaigns.filter(c => c.status === "SENT").length.toLocaleString()} />
        <MetricCard label="Total Deliveries" value={totals._count.id.toLocaleString()} />
        <MetricCard label="Total Opens" value={campaigns.reduce((sum, c) => sum + c.openedCount, 0).toLocaleString()} />
        <MetricCard label="Total Clicks" value={campaigns.reduce((sum, c) => sum + c.clickedCount, 0).toLocaleString()} />
        <MetricCard label="Total Bounces" value={campaigns.reduce((sum, c) => sum + c.bouncedCount, 0).toLocaleString()} />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Campaign Performance</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="pb-3 pr-4 font-medium">Campaign</th>
                <th className="pb-3 pr-4 font-medium">Subject</th>
                <th className="pb-3 pr-4 font-medium">Status</th>
                <th className="pb-3 pr-4 font-medium">Sent</th>
                <th className="pb-3 pr-4 font-medium">Recipients</th>
                <th className="pb-3 pr-4 font-medium">Open Rate</th>
                <th className="pb-3 pr-4 font-medium">Click Rate</th>
                <th className="pb-3 pr-4 font-medium">Bounce Rate</th>
                <th className="pb-3 font-medium">Sent At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaigns.map(campaign => (
                <tr key={campaign.id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">{campaign.name}</td>
                  <td className="py-3 pr-4 text-slate-600 truncate max-w-xs">{campaign.subject}</td>
                  <td className="py-3 pr-4">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      campaign.status === "SENT" ? "bg-green-100 text-green-700" :
                      campaign.status === "SCHEDULED" ? "bg-blue-100 text-blue-700" :
                      campaign.status === "DRAFT" ? "bg-slate-100 text-slate-700" :
                      "bg-red-100 text-red-700"
                    }`}>
                      {campaign.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-sm text-slate-600">{campaign.sentAt ? format(campaign.sentAt, "MMM d, HH:mm") : "—"}</td>
                  <td className="py-3 pr-4 tabular-nums text-slate-900">{campaign.totalRecipients}</td>
                  <td className="py-3 pr-4 tabular-nums text-slate-900">
                    {campaign.sentCount > 0 ? `${((campaign.openedCount / campaign.sentCount) * 100).toFixed(1)}%` : "—"}
                  </td>
                  <td className="py-3 pr-4 tabular-nums text-slate-900">
                    {campaign.sentCount > 0 ? `${((campaign.clickedCount / campaign.sentCount) * 100).toFixed(1)}%` : "—"}
                  </td>
                  <td className="py-3 pr-4 tabular-nums text-slate-900">
                    {campaign.sentCount > 0 ? `${((campaign.bouncedCount / campaign.sentCount) * 100).toFixed(1)}%` : "—"}
                  </td>
                  <td className="py-3 text-sm text-slate-500">{campaign.sentAt ? format(campaign.sentAt, "MMM d, HH:mm") : "—"}</td>
                </tr>
              ))}
              {campaigns.length === 0 && (
                <tr><td colSpan={9} className="py-8 text-center text-slate-500">No campaigns sent in this period</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Aggregate Metrics</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-sm text-slate-500">Delivery Rate</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {campaigns.reduce((sum, c) => sum + c.sentCount, 0) > 0
                ? `${((campaigns.reduce((sum, c) => sum + c.deliveredCount, 0) / campaigns.reduce((sum, c) => sum + c.sentCount, 0)) * 100).toFixed(1)}%`
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-sm text-slate-500">Open Rate</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {campaigns.reduce((sum, c) => sum + c.sentCount, 0) > 0
                ? `${((campaigns.reduce((sum, c) => sum + c.openedCount, 0) / campaigns.reduce((sum, c) => sum + c.sentCount, 0)) * 100).toFixed(1)}%`
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-sm text-slate-500">Click Rate</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {campaigns.reduce((sum, c) => sum + c.sentCount, 0) > 0
                ? `${((campaigns.reduce((sum, c) => sum + c.clickedCount, 0) / campaigns.reduce((sum, c) => sum + c.sentCount, 0)) * 100).toFixed(1)}%`
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="text-sm text-slate-500">Unsubscribe Rate</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {campaigns.reduce((sum, c) => sum + c.sentCount, 0) > 0
                ? `${((campaigns.reduce((sum, c) => sum + c.unsubscribedCount, 0) / campaigns.reduce((sum, c) => sum + c.sentCount, 0)) * 100).toFixed(2)}%`
                : "—"}
            </p>
          </div>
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
