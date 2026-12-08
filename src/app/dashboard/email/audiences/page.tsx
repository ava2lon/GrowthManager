import Link from "next/link";
import {Plus, Users, Filter, Search, MoreHorizontal, Trash2, Edit2} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function AudiencesPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const lists = await db.emailList.findMany({
    where: {workspaceId: workspace.id},
    orderBy: {updatedAt: "desc"},
    take: 50,
    select: {
      id: true,
      name: true,
      description: true,
      type: true,
      isActive: true,
      contactCount: true,
      createdAt: true,
      updatedAt: true,
      _count: {select: {segments: true}},
    },
  });

  const totalContacts = await db.contact.count({
    where: {workspaceId: workspace.id, isDeleted: false, email: {not: null}},
  });
  const subscribedCount = await db.emailSubscription.count({
    where: {workspaceId: workspace.id, status: "SUBSCRIBED"},
  });
  const unsubscribedCount = await db.emailSubscription.count({
    where: {workspaceId: workspace.id, status: "UNSUBSCRIBED"},
  });

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-emerald-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Audiences</h1>
          <p className="mt-2 text-sm text-slate-500">Manage contact lists, segments, and subscriptions.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href="/dashboard/email/audiences/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/20">
              <Plus size={17} strokeWidth={2.5} /> New Audience
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <MetricCard label="Total Contacts" value={totalContacts} icon={Users} color="indigo" />
        <MetricCard label="Subscribed" value={subscribedCount} icon={Users} color="emerald" />
        <MetricCard label="Unsubscribed" value={unsubscribedCount} icon={Users} color="orange" />
      </div>

      <div className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Lists & Segments</h2>
        <p className="mt-1 text-sm text-slate-500">Manage your contact lists and dynamic segments.</p>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Name</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden md:table-cell">Type</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Contacts</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Segments</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Status</th>
                <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lists.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-2">
                      <Users size={32} className="text-slate-300" />
                      <p>No audiences yet</p>
                      {canManage && (
                        <Link href="/dashboard/email/audiences/new" className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-emerald-600 hover:text-emerald-700">
                          <Plus size={14} /> Create your first audience
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                lists.map((list) => (
                  <tr key={list.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <Link href={`/dashboard/email/audiences/${list.id}`} className="font-medium text-slate-900 hover:text-emerald-600">
                        {list.name}
                      </Link>
                      {list.description && (
                        <p className="mt-1 text-sm text-slate-500 truncate max-w-xs">{list.description}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 hidden md:table-cell">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${list.type === "DYNAMIC" ? "bg-purple-50 text-purple-700" : "bg-slate-100 text-slate-700"}`}>
                        {list.type}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-500">
                      {list.contactCount.toLocaleString()}
                    </td>
                    <td className="px-5 py-4 hidden lg:table-cell text-sm text-slate-500">
                      {list._count.segments}
                    </td>
                    <td className="px-5 py-4 hidden lg:table-cell">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${list.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"}`}>
                        <span className={`size-1.5 rounded-full ${list.isActive ? "bg-emerald-500" : "bg-slate-400"}`} />
                        {list.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/dashboard/email/audiences/${list.id}`}
                          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                          title="View details"
                        >
                          <Search size={16} />
                        </Link>
                        {canManage && (
                          <>
                            <Link
                              href={`/dashboard/email/audiences/${list.id}/edit`}
                              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                              title="Edit"
                            >
                              <Edit2 size={16} />
                            </Link>
                            <Link
                              href={`/dashboard/email/audiences/${list.id}/delete`}
                              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-red-600 transition"
                              title="Delete"
                            >
                              <Trash2 size={16} />
                            </Link>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function MetricCard({label, value, icon: Icon, color}: {label: string; value: number; icon: React.ComponentType<{size?: number; strokeWidth?: number; className?: string}>; color: string}) {
  const colorMap: Record<string, {bg: string; text: string; iconBg: string}> = {
    indigo: {bg: "bg-indigo-50", text: "text-indigo-600", iconBg: "bg-indigo-100"},
    emerald: {bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100"},
    orange: {bg: "bg-orange-50", text: "text-orange-600", iconBg: "bg-orange-100"},
  };
  const c = colorMap[color] || colorMap.indigo;

  return (
    <div className={`rounded-2xl border border-slate-200 ${c.bg} p-5 shadow-sm`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest uppercase {c.text}">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value.toLocaleString()}</p>
        </div>
        <span className={`grid size-12 place-items-center rounded-xl ${c.iconBg}`}>
          <Icon size={20} className={c.text} />
        </span>
      </div>
    </div>
  );
}
