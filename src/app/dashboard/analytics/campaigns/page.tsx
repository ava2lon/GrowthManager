import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ days?: string; status?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;
  const status = params.status;

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const campaignWhere: Record<string, unknown> = { workspaceId: workspace.id };
  if (status) campaignWhere.status = status;

  const [campaigns, totalCount] = await Promise.all([
    db.campaign.findMany({
      where: campaignWhere,
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        brandId: true,
        name: true,
        objective: true,
        description: true,
        budget: true,
        targetAudience: true,
        status: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { contents: true, socialAccounts: true } },
      },
    }),
    db.campaign.count({ where: campaignWhere }),
  ]);

  const campaignIds = campaigns.map(c => c.id);
  const [analyticsEvents, socialTargets, contentPosts] = await Promise.all([
    db.analyticsEvent.groupBy({
      by: ["utmCampaign"],
      where: { workspaceId: workspace.id, occurredAt: { gte: since }, utmCampaign: { in: campaignIds } },
      _count: { id: true },
    }),
    db.socialPostTarget.groupBy({
      by: ["campaignId"],
      where: { workspaceId: workspace.id, campaignId: { in: campaignIds }, publishedAt: { gte: since, lte: now } },
      _count: { id: true },
    }),
    db.contentPost.groupBy({
      by: ["campaignId"],
      where: { workspaceId: workspace.id, campaignId: { in: campaignIds }, publishedAt: { gte: since, lte: now } },
      _count: { id: true },
    }),
  ]);

  const eventsByCampaign = new Map(analyticsEvents.map(e => [e.utmCampaign, e._count.id]));
  const socialByCampaign = new Map(socialTargets.map(s => [s.campaignId!, s._count.id]));
  const contentByCampaign = new Map(contentPosts.map(c => [c.campaignId!, c._count.id]));

  const statuses = ["PLANNING", "ACTIVE", "PAUSED", "COMPLETED"] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Campaign Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Track campaign performance across content, social, and web</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue={String(days)}
            onChange={e => window.location.href = `/dashboard/analytics/campaigns?days=${e.target.value}${status ? `&status=${status}` : ""}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
          </select>
          <select
            defaultValue={status || ""}
            onChange={e => window.location.href = `/dashboard/analytics/campaigns?days=${days}${e.target.value ? `&status=${e.target.value}` : ""}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            {statuses.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="pb-3 pr-4 font-medium px-5">Campaign</th>
              <th className="pb-3 pr-4 font-medium">Status</th>
              <th className="pb-3 pr-4 font-medium">Budget</th>
              <th className="pb-3 pr-4 font-medium">Dates</th>
              <th className="pb-3 pr-4 font-medium">Analytics Events</th>
              <th className="pb-3 pr-4 font-medium">Social Posts</th>
              <th className="pb-3 pr-4 font-medium">Content Posts</th>
              <th className="pb-3 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {campaigns.map(campaign => (
              <tr key={campaign.id}>
                <td className="py-4 pr-4 px-5">
                  <div>
                    <p className="font-medium text-slate-900 truncate max-w-xs">{campaign.name}</p>
                    {campaign.objective && <p className="text-xs text-slate-500 truncate max-w-xs">{campaign.objective}</p>}
                  </div>
                </td>
                <td className="py-4 pr-4">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                    campaign.status === "ACTIVE" ? "bg-green-100 text-green-700" :
                    campaign.status === "PLANNING" ? "bg-blue-100 text-blue-700" :
                    campaign.status === "PAUSED" ? "bg-yellow-100 text-yellow-700" :
                    "bg-slate-100 text-slate-700"
                  }`}>
                    {campaign.status}
                  </span>
                </td>
                <td className="py-4 pr-4 font-semibold text-slate-900">
                  {campaign.budget ? `$${Number(campaign.budget).toLocaleString()}` : "—"}
                </td>
                <td className="py-4 pr-4 text-sm text-slate-600">
                  {campaign.startsAt && format(campaign.startsAt, "MMM d")}
                  {campaign.startsAt && campaign.endsAt && " → "}
                  {campaign.endsAt && format(campaign.endsAt, "MMM d")}
                </td>
                <td className="py-4 pr-4 tabular-nums text-slate-900">
                  {eventsByCampaign.get(campaign.id) || 0}
                </td>
                <td className="py-4 pr-4 tabular-nums text-slate-900">
                  {socialByCampaign.get(campaign.id) || 0}
                </td>
                <td className="py-4 pr-4 tabular-nums text-slate-900">
                  {contentByCampaign.get(campaign.id) || 0}
                </td>
                <td className="py-4 text-sm text-slate-500">
                  {format(campaign.updatedAt, "MMM d, HH:mm")}
                </td>
              </tr>
            ))}
            {campaigns.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-500">No campaigns found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        Showing {campaigns.length} of {totalCount} campaigns. Analytics events are tracked via UTM parameters on website visits.
      </p>
    </div>
  );
}
