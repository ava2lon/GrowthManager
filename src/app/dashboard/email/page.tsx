import Link from "next/link";
import {Plus, Send, Users, TrendingUp, BarChart3, Settings, Clock, AlertCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function EmailOverviewPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const [
    listsCount,
    contactsCount,
    campaignsCount,
    sentCampaignsCount,
    draftCampaignsCount,
    scheduledCampaignsCount,
    totalSent,
    totalDelivered,
    totalBounced,
    totalComplained,
    totalOpened,
    totalClicked,
    totalUnsubscribed,
    pendingDeliveries,
    failedDeliveries,
  ] = await Promise.all([
    db.emailList.count({where: {workspaceId: workspace.id, isActive: true}}),
    db.contact.count({where: {workspaceId: workspace.id, isDeleted: false, email: {not: null}}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "SENT"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "DRAFT"}}),
    db.emailCampaign.count({where: {workspaceId: workspace.id, status: "SCHEDULED"}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {sentCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {deliveredCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {bouncedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {complainedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {openedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {clickedCount: true}}),
    db.emailCampaign.aggregate({where: {workspaceId: workspace.id}, _sum: {unsubscribedCount: true}}),
    db.emailDelivery.count({where: {workspaceId: workspace.id, status: {in: ["QUEUED", "SENDING"]}}}),
    db.emailDelivery.count({where: {workspaceId: workspace.id, status: "FAILED"}}),
  ]);

  const sent = totalSent._sum.sentCount || 0;
  const delivered = totalDelivered._sum.deliveredCount || 0;
  const bounced = totalBounced._sum.bouncedCount || 0;
  const complained = totalComplained._sum.complainedCount || 0;
  const opened = totalOpened._sum.openedCount || 0;
  const clicked = totalClicked._sum.clickedCount || 0;
  const unsubscribed = totalUnsubscribed._sum.unsubscribedCount || 0;

  const deliveryRate = sent > 0 ? Math.round((delivered / sent) * 100) : 0;
  const openRate = delivered > 0 ? Math.round((opened / delivered) * 100) : 0;
  const clickRate = delivered > 0 ? Math.round((clicked / delivered) * 100) : 0;
  const bounceRate = sent > 0 ? Math.round((bounced / sent) * 100) : 0;

  // Check if Resend integration is connected
  const resendIntegration = await db.integration.findFirst({
    where: {workspaceId: workspace.id, provider: "resend", status: "CONNECTED"},
    select: {id: true},
  });

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Email Marketing</h1>
          <p className="mt-2 text-sm text-slate-500">Create campaigns, manage audiences, and track performance in {workspace.name}.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && !resendIntegration && (
            <Link href="/dashboard/integrations" className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 focus:outline-none focus:ring-4 focus:ring-amber-500/20">
              <AlertCircle size={17} strokeWidth={2.5} /> Connect Resend
            </Link>
          )}
          {canManage && resendIntegration && (
            <Link href="/dashboard/email/campaigns/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20">
              <Plus size={17} strokeWidth={2.5} /> Create Campaign
            </Link>
          )}
          {canManage && resendIntegration && (
            <Link href="/dashboard/email/audiences/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/20">
              <Users size={17} strokeWidth={2.5} /> Create Audience
            </Link>
          )}
        </div>
      </div>

      {!resendIntegration && (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-amber-100 text-amber-600"><AlertCircle size={20} /></span>
            <div>
              <h3 className="font-semibold text-amber-900">Email provider not connected</h3>
              <p className="mt-1 text-sm text-amber-700">Connect a Resend integration to send email campaigns. Go to <Link href="/dashboard/integrations" className="underline hover:text-amber-800">Integrations</Link> to set it up.</p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Audiences" value={listsCount} icon={Users} color="indigo" />
        <MetricCard label="Subscribers" value={contactsCount} icon={Users} color="emerald" />
        <MetricCard label="Campaigns" value={campaignsCount} icon={Send} color="blue" />
        <MetricCard label="Emails Sent" value={sent.toLocaleString()} icon={TrendingUp} color="purple" />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Delivery Rate" value={`${deliveryRate}%`} icon={TrendingUp} color="emerald" trend={deliveryRate >= 95 ? "positive" : deliveryRate >= 90 ? undefined : "negative"} />
        <MetricCard label="Open Rate" value={`${openRate}%`} icon={TrendingUp} color="blue" trend={openRate >= 20 ? "positive" : openRate >= 10 ? undefined : "negative"} />
        <MetricCard label="Click Rate" value={`${clickRate}%`} icon={TrendingUp} color="purple" trend={clickRate >= 3 ? "positive" : clickRate >= 1 ? undefined : "negative"} />
        <MetricCard label="Bounce Rate" value={`${bounceRate}%`} icon={AlertCircle} color="red" trend={bounceRate <= 2 ? "positive" : bounceRate <= 5 ? undefined : "negative"} />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Sent" value={sent.toLocaleString()} icon={Send} color="indigo" />
        <MetricCard label="Delivered" value={delivered.toLocaleString()} icon={TrendingUp} color="emerald" />
        <MetricCard label="Opened" value={opened.toLocaleString()} icon={TrendingUp} color="blue" />
        <MetricCard label="Clicked" value={clicked.toLocaleString()} icon={TrendingUp} color="purple" />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Link href="/dashboard/email/campaigns" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Send size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Campaigns</h3>
              <p className="text-xs text-slate-400">{draftCampaignsCount} drafts · {scheduledCampaignsCount} scheduled · {sentCampaignsCount} sent</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-indigo-600">Manage campaigns →</span>
          </div>
        </Link>

        <Link href="/dashboard/email/audiences" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Users size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Audiences</h3>
              <p className="text-xs text-slate-400">{listsCount} lists · {contactsCount} subscribers</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-emerald-600">Manage audiences →</span>
          </div>
        </Link>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Link href="/dashboard/email/templates" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-purple-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-purple-50 text-purple-600"><BarChart3 size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Templates</h3>
              <p className="text-xs text-slate-400">Reusable email templates</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-purple-600">View templates →</span>
          </div>
        </Link>

        <Link href="/dashboard/email/analytics" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-orange-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-orange-50 text-orange-600"><TrendingUp size={18} /></span>
            <div>
              <h3 className="font-semibold text-slate-900">Analytics</h3>
              <p className="text-xs text-slate-400">Performance reports & insights</p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm font-medium text-orange-600">View analytics →</span>
          </div>
        </Link>
      </div>

      {canManage && resendIntegration && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <Link href="/dashboard/email/automations" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-pink-200 hover:shadow-md">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-pink-50 text-pink-600"><Clock size={18} /></span>
              <div>
                <h3 className="font-semibold text-slate-900">Automations</h3>
                <p className="text-xs text-slate-400">Automated email workflows</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm font-medium text-pink-600">Manage automations →</span>
            </div>
          </Link>

          <Link href="/dashboard/email/settings" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-200 hover:shadow-md">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-slate-50 text-slate-600"><Settings size={18} /></span>
              <div>
                <h3 className="font-semibold text-slate-900">Settings</h3>
                <p className="text-xs text-slate-400">Email configuration & preferences</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">Configure settings →</span>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}

function MetricCard({label, value, icon: Icon, color, trend}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{size?: number; strokeWidth?: number; className?: string}>;
  color: string;
  trend?: "positive" | "negative";
}) {
  const colorMap: Record<string, {bg: string; text: string; iconBg: string}> = {
    indigo: {bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100"},
    emerald: {bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100"},
    blue: {bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100"},
    purple: {bg: "bg-purple-50", text: "text-purple-600", iconBg: "bg-purple-100"},
    red: {bg: "bg-red-50", text: "text-red-600", iconBg: "bg-red-100"},
    orange: {bg: "bg-orange-50", text: "text-orange-600", iconBg: "bg-orange-100"},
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
            {trend === "positive" ? "↑" : "↓"} {trend === "positive" ? "Good" : "Needs attention"}
          </span>
        </div>
      )}
    </div>
  );
}
