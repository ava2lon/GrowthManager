import Link from "next/link";
import {Plus,Search,Activity,FileText,Phone,Calendar,Mail,Target,Users} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<{page?: string; search?: string; type?: string; contactId?: string; dealId?: string; leadId?: string; sortBy?: string; sortOrder?: string}>;
}) {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const {page = "1", search = "", type = "", contactId = "", dealId = "", leadId = "", sortBy = "occurredAt", sortOrder = "desc"} = await searchParams;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limit = 20;

  const where: Record<string, unknown> = {workspaceId: workspace.id};
  if (search) {
    where.OR = [
      {title: {contains: search, mode: "insensitive"}},
      {description: {contains: search, mode: "insensitive"}},
    ];
  }
  if (type) where.type = type;
  if (contactId) where.contactId = contactId;
  if (dealId) where.dealId = dealId;
  if (leadId) where.leadId = leadId;

  const orderBy: Record<string, "asc" | "desc"> = {[sortBy]: sortOrder as "asc" | "desc"};

  const [activities, total] = await Promise.all([
    db.cRMActivity.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limit,
      take: limit,
      include: {
        contact: {select: {id: true, firstName: true, lastName: true, email: true, companyName: true}},
        deal: {select: {id: true, name: true}},
        lead: {select: {id: true, title: true}},
        user: {select: {id: true, name: true, email: true}},
      },
    }),
    db.cRMActivity.count({where}),
  ]);

  const totalPages = Math.ceil(total / limit);

  const typeIcons: Record<string, React.ComponentType<{size?: number; className?: string}>> = {
    NOTE: FileText,
    TASK: Target,
    CALL: Phone,
    MEETING: Calendar,
    EMAIL: Mail,
    FOLLOW_UP: Target,
    DEMO: Activity,
    PROPOSAL_SENT: FileText,
    CONTRACT_SENT: FileText,
  };

  function getStatusClass(status: string): string {
    switch (status) {
      case "COMPLETED": return "bg-emerald-50 text-emerald-700";
      case "IN_PROGRESS": return "bg-blue-50 text-blue-700";
      case "CANCELLED": return "bg-red-50 text-red-700";
      default: return "bg-amber-50 text-amber-700";
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Activities</h1>
          <p className="mt-2 text-sm text-slate-500">Track all CRM activities in {workspace.name}.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/crm/activities/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20">
            <Plus size={17} strokeWidth={2.5} /> Add activity
          </Link>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search activities..."
            defaultValue={search}
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            onChange={(e) => {
              const params = new URLSearchParams(window.location.search);
              params.set("search", e.currentTarget.value);
              params.set("page", "1");
              window.location.search = params.toString();
            }}
          />
        </div>
        <select
          defaultValue={type}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          onChange={(e) => {
            const params = new URLSearchParams(window.location.search);
            if (e.currentTarget.value) params.set("type", e.currentTarget.value);
            else params.delete("type");
            params.set("page", "1");
            window.location.search = params.toString();
          }}
        >
          <option value="">All types</option>
          <option value="NOTE">Note</option>
          <option value="TASK">Task</option>
          <option value="CALL">Call</option>
          <option value="MEETING">Meeting</option>
          <option value="EMAIL">Email</option>
          <option value="FOLLOW_UP">Follow Up</option>
          <option value="DEMO">Demo</option>
          <option value="PROPOSAL_SENT">Proposal Sent</option>
          <option value="CONTRACT_SENT">Contract Sent</option>
        </select>
      </div>

      {activities.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Activity className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 font-semibold text-slate-900">No activities found</h3>
          <p className="mt-1 text-sm text-slate-500">Activities will appear here as you log them.</p>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-4">
            {activities.map((activity) => {
              const Icon = typeIcons[activity.type];
              return (
                <div key={activity.id} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200 transition">
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100">
                      {Icon && <Icon className="size-5 text-slate-600" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-slate-900">{activity.title}</h3>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{activity.type}</span>
                        <span className={"rounded-full px-2 py-0.5 text-xs font-medium " + getStatusClass(activity.status)}>{activity.status}</span>
                      </div>
                      {activity.description && <p className="mt-1 text-sm text-slate-500 line-clamp-2">{activity.description}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>{new Date(activity.occurredAt).toLocaleString()}</span>
                        {activity.contact && (
                          <span>{activity.contact.firstName || ""} {activity.contact.lastName || ""} {activity.contact.companyName ? `(${activity.contact.companyName})` : ""}</span>
                        )}
                        {activity.deal && <span>{activity.deal.name}</span>}
                        {activity.lead && <span>{activity.lead.title}</span>}
                        {activity.user && <span>{activity.user.name || activity.user.email}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {canManage && (
                        <Link href={`/dashboard/crm/activities/${activity.id}/edit`} className="text-sm text-indigo-600 hover:text-indigo-700">Edit</Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              {pageNum > 1 && (
                <a href={`?${new URLSearchParams({...Object.fromEntries(new URLSearchParams(window.location.search)), page: String(pageNum - 1)})}`}
                   className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Previous
                </a>
              )}
              <span className="px-4 py-2 text-sm text-slate-500">Page {pageNum} of {totalPages}</span>
              {pageNum < totalPages && (
                <a href={`?${new URLSearchParams({...Object.fromEntries(new URLSearchParams(window.location.search)), page: String(pageNum + 1)})}`}
                   className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Next
                </a>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
