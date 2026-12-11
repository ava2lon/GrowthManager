import Link from "next/link";
import {BarChart3, TrendingUp, TrendingDown, Mail, Eye, MousePointer, RotateCcw, AlertCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";

export default async function AnalyticsPage() {
  const {workspace} = await requireWorkspaceContext();

  // Get overall stats
  const [
    totalSent,
    totalDelivered,
    totalBounced,
    totalComplained,
    totalOpened,
    totalClicked,
    totalUnsubscribed,
  ] = await Promise.all([
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {sentCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {deliveredCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {bouncedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {complainedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {openedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {clickedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {unsubscribedCount: true}}),
  ]);

  const sent = totalSent._sum.sentCount || 0;
  const delivered = totalDelivered._sum.deliveredCount || 0;
  const bounced = totalBounced._sum.bouncedCount || 0;
  const complained = totalComplained._sum.complainedCount || 0;
  const opened = totalOpened._sum.openedCount || 0;
  const clicked = totalClicked._sum.clickedCount || 0;
  const unsubscribed = totalUnsubscribed._sum.unsubscribedCount || 0;

  const deliveryRate = sent > 0 ? ((delivered / sent) * 100).toFixed(1) : "0.0";
  const bounceRate = sent > 0 ? ((bounced / sent) * 100).toFixed(1) : "0.0";
  const complaintRate = sent > 0 ? ((complained / sent) * 100).toFixed(2) : "0.00";
  const openRate = delivered > 0 ? ((opened / delivered) * 100).toFixed(1) : "0.0";
  const clickRate = delivered > 0 ? ((clicked / delivered) * 100).toFixed(1) : "0.0";
  const unsubscribeRate = delivered > 0 ? ((unsubscribed / delivered) * 100).toFixed(2) : "0.00";

  // Top campaigns by performance
  const topCampaigns = await db.emailCampaign.findMany({
    where: {workspaceId: workspace.id, status: "SENT", sentCount: {gt: 0}},
    orderBy: {deliveredCount: "desc"},
    take: 10,
    select: {
      id: true,
      name: true,
      subject: true,
      sentCount: true,
      deliveredCount: true,
      openedCount: true,
      clickedCount: true,
      unsubscribedCount: true,
      sentAt: true,
    },
  });

  // Recent deliveries by status
  const deliveryStats = await db.emailDelivery.groupBy({
    by: ["status"],
    where: {workspaceId: workspace.id},
    _count: true,
  });

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-orange-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Analytics</h1>
          <p className="mt-2 text-sm text-slate-500">Track email performance and engagement metrics.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Emails Sent"
          value={sent.toLocaleString()}
          icon={Mail}
          color="indigo"
        />
        <MetricCard
          label="Delivered"
          value={`${delivered.toLocaleString()} (${deliveryRate}%)`}
          icon={TrendingUp}
          color="emerald"
          trend={parseFloat(deliveryRate) >= 95 ? "positive" : "negative"}
        />
        <MetricCard
          label="Opened"
          value={`${opened.toLocaleString()} (${openRate}%)`}
          icon={Eye}
          color="blue"
          trend={parseFloat(openRate) >= 20 ? "positive" : "negative"}
        />
        <MetricCard
          label="Clicked"
          value={`${clicked.toLocaleString()} (${clickRate}%)`}
          icon={MousePointer}
          color="purple"
          trend={parseFloat(clickRate) >= 3 ? "positive" : "negative"}
        />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Bounced"
          value={`${bounced.toLocaleString()} (${bounceRate}%)`}
          icon={RotateCcw}
          color="red"
          trend={parseFloat(bounceRate) <= 2 ? "positive" : "negative"}
        />
        <MetricCard
          label="Complaints"
          value={`${complained.toLocaleString()} (${complaintRate}%)`}
          icon={AlertCircle}
          color="orange"
          trend={parseFloat(complaintRate) <= 0.1 ? "positive" : "negative"}
        />
        <MetricCard
          label="Unsubscribed"
          value={`${unsubscribed.toLocaleString()} (${unsubscribeRate}%)`}
          icon={RotateCcw}
          color="amber"
          trend={parseFloat(unsubscribeRate) <= 0.5 ? "positive" : "negative"}
        />
        <MetricCard
          label="CTR (Click-to-Open)"
          value={opened > 0 ? ((clicked / opened) * 100).toFixed(1) + "%" : "0.0%"}
          icon={MousePointer}
          color="indigo"
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold text-slate-900">Delivery Status Breakdown</h3>
          <div className="mt-4 space-y-3">
            {deliveryStats.map((stat) => (
              <div key={stat.status} className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700 capitalize">{stat.status.toLowerCase()}</span>
                <span className="text-sm font-semibold text-slate-900">{stat._count.toLocaleString()}</span>
              </div>
            ))}
            {deliveryStats.length === 0 && (
              <p className="text-sm text-slate-500 text-center py-4">No delivery data yet</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold text-slate-900">Top Performing Campaigns</h3>
          <div className="mt-4 space-y-3">
            {topCampaigns.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-4">No sent campaigns yet</p>
            ) : (
              topCampaigns.map((campaign) => {
                const campaignOpenRate = campaign.deliveredCount > 0
                  ? ((campaign.openedCount / campaign.deliveredCount) * 100).toFixed(1)
                  : "0.0";
                const campaignClickRate = campaign.deliveredCount > 0
                  ? ((campaign.clickedCount / campaign.deliveredCount) * 100).toFixed(1)
                  : "0.0";
                return (
                  <Link
                    key={campaign.id}
                    href={`/dashboard/email/campaigns/${campaign.id}`}
                    className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition"
                  >
                    <div>
                      <p className="font-medium text-slate-900 truncate max-w-[200px]">{campaign.name}</p>
                      <p className="text-xs text-slate-500">{campaign.subject}</p>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                      <span>{campaignOpenRate}% open</span>
                      <span>{campaignClickRate}% click</span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-slate-900">Notes</h3>
        <ul className="mt-3 space-y-2 text-sm text-slate-600 list-disc list-inside">
          <li>Open and click rates are estimates based on tracking pixels and link wrapping. Privacy protections (Apple MPP, etc.) may inflate open rates.</li>
          <li>Delivery rate = Delivered / Sent. Bounce rate = Bounced / Sent.</li>
          <li>Complaint rate above 0.1% may affect sender reputation.</li>
          <li>Unsubscribe rate above 0.5% suggests content or frequency issues.</li>
          <li>Data updates in real-time from Resend webhooks.</li>
        </ul>
      </div>
    </div>
  );
}

function MetricCard({label, value, icon: Icon, color, trend}: {label: string; value: string; icon: React.ComponentType<{size?: number; strokeWidth?: number; className?: string}>; color: string; trend?: "positive" | "negative"}) {
  const colorMap: Record<string, {bg: string; text: string; iconBg: string}> = {
    indigo: {bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100"},
    emerald: {bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100"},
    blue: {bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100"},
    purple: {bg: "bg-purple-50", text: "text-purple-600", iconBg: "bg-purple-100"},
    red: {bg: "bg-red-50", text: "text-red-600", iconBg: "bg-red-100"},
    orange: {bg: "bg-orange-50", text: "text-orange-600", iconBg: "bg-orange-100"},
    amber: {bg: "bg-amber-50", text: "text-amber-600", iconBg: "bg-amber-100"},
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <div className={`rounded-2xl border border-slate-200 ${c.bg} p-5 shadow-sm`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase {c.text}">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <span className={`grid size-12 place-items-center rounded-xl ${c.iconBg}`}>
          <Icon size={20} className={c.text} />
        </span>
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1 text-xs font-medium">
          <span className={trend === "positive" ? "text-emerald-600" : "text-red-600"}>
            {trend === "positive" ? "↑ Good" : "↓ Needs attention"}
          </span>
        </div>
      )}
    </div>
  );
}
