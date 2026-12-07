import Link from "next/link";
import {Plus,Search,Filter,Target,Users} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{page?: string; search?: string; status?: string; assignedToId?: string; sourceId?: string; sortBy?: string; sortOrder?: string}>;
}) {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const {page = "1", search = "", status = "", assignedToId = "", sourceId = "", sortBy = "createdAt", sortOrder = "desc"} = await searchParams;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limit = 20;

  const where: Record<string, unknown> = {workspaceId: workspace.id, isDeleted: false};
  if (search) {
    where.OR = [
      {title: {contains: search, mode: "insensitive"}},
      {description: {contains: search, mode: "insensitive"}},
      {email: {contains: search, mode: "insensitive"}},
      {phone: {contains: search, mode: "insensitive"}},
    ];
  }
  if (status) where.status = status;
  if (assignedToId) where.assignedToId = assignedToId;
  if (sourceId) where.sourceId = sourceId;

  const orderBy: Record<string, "asc" | "desc"> = {[sortBy]: sortOrder as "asc" | "desc"};

  const [leads, total, assignees, sources] = await Promise.all([
    db.lead.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limit,
      take: limit,
      include: {
        source: {select: {id: true, name: true, type: true}},
        contact: {select: {id: true, firstName: true, lastName: true, email: true, companyName: true}},
        assignedTo: {select: {id: true, name: true, email: true}},
      },
    }),
    db.lead.count({where}),
    db.user.findMany({where: {memberships: {some: {workspaceId: workspace.id}}}, select: {id: true, name: true, email: true}}),
    db.leadSource.findMany({where: {workspaceId: workspace.id, isActive: true}, select: {id: true, name: true, type: true}}),
  ]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-emerald-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Leads</h1>
          <p className="mt-2 text-sm text-slate-500">Manage and track leads in {workspace.name}.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/crm/leads/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/20">
            <Plus size={17} strokeWidth={2.5} /> Add lead
          </Link>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search leads..."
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
          defaultValue={status}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          onChange={(e) => {
            const params = new URLSearchParams(window.location.search);
            if (e.currentTarget.value) params.set("status", e.currentTarget.value);
            else params.delete("status");
            params.set("page", "1");
            window.location.search = params.toString();
          }}
        >
          <option value="">All statuses</option>
          <option value="NEW">New</option>
          <option value="CONTACTED">Contacted</option>
          <option value="QUALIFIED">Qualified</option>
          <option value="UNQUALIFIED">Unqualified</option>
          <option value="CONVERTED">Converted</option>
          <option value="LOST">Lost</option>
        </select>
        <select
          defaultValue={assignedToId}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          onChange={(e) => {
            const params = new URLSearchParams(window.location.search);
            if (e.currentTarget.value) params.set("assignedToId", e.currentTarget.value);
            else params.delete("assignedToId");
            params.set("page", "1");
            window.location.search = params.toString();
          }}
        >
          <option value="">All assignees</option>
          {assignees.map((u) => (
            <option key={u.id} value={u.id}>{u.name || u.email}</option>
          ))}
        </select>
      </div>

      {leads.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Target className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 font-semibold text-slate-900">No leads found</h3>
          <p className="mt-1 text-sm text-slate-500">Get started by adding your first lead.</p>
          {canManage && (
            <Link href="/dashboard/crm/leads/new" className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700">
              <Plus size={16} /> Add lead
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Lead</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Contact</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Source</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Assignee</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Score</th>
                  <th className="px-4 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/crm/leads/${lead.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{lead.title}</Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {lead.contact ? `${lead.contact.firstName || ""} ${lead.contact.lastName || ""} ${lead.contact.companyName ? `(${lead.contact.companyName})` : ""}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{lead.source?.name || "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{lead.assignedTo?.name || lead.assignedTo?.email || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        lead.status === "NEW" ? "bg-slate-100 text-slate-700" :
                        lead.status === "CONTACTED" ? "bg-blue-50 text-blue-700" :
                        lead.status === "QUALIFIED" ? "bg-emerald-50 text-emerald-700" :
                        lead.status === "UNQUALIFIED" ? "bg-amber-50 text-amber-700" :
                        lead.status === "CONVERTED" ? "bg-purple-50 text-purple-700" :
                        "bg-red-50 text-red-700"
                      }`}>{lead.status}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{lead.score}</td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/dashboard/crm/leads/${lead.id}`} className="text-sm text-indigo-600 hover:text-indigo-700">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
