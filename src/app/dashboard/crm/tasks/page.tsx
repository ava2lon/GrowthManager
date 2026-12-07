import Link from "next/link";
import {Plus,Search,Filter,Clock,CheckCircle,MoreHorizontal,Users,Target,DollarSign} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{page?: string; search?: string; status?: string; priority?: string; assignedToId?: string; contactId?: string; dealId?: string; leadId?: string; sortBy?: string; sortOrder?: string}>;
}) {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const {page = "1", search = "", status = "", priority = "", assignedToId = "", contactId = "", dealId = "", leadId = "", sortBy = "dueAt", sortOrder = "asc"} = await searchParams;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limit = 20;

  const where: Record<string, unknown> = {workspaceId: workspace.id};
  if (search) {
    where.OR = [
      {title: {contains: search, mode: "insensitive"}},
      {description: {contains: search, mode: "insensitive"}},
    ];
  }
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (assignedToId) where.assignedToId = assignedToId;
  if (contactId) where.contactId = contactId;
  if (dealId) where.dealId = dealId;
  if (leadId) where.leadId = leadId;

  const orderBy: Record<string, "asc" | "desc"> = {[sortBy]: sortOrder as "asc" | "desc"};

  const [tasks, total, assignees] = await Promise.all([
    db.cRMTask.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limit,
      take: limit,
      include: {
        contact: {select: {id: true, firstName: true, lastName: true, email: true, companyName: true}},
        deal: {select: {id: true, name: true}},
        lead: {select: {id: true, title: true}},
        assignedTo: {select: {id: true, name: true, email: true}},
        createdBy: {select: {id: true, name: true, email: true}},
      },
    }),
    db.cRMTask.count({where}),
    db.user.findMany({where: {memberships: {some: {workspaceId: workspace.id}}}, select: {id: true, name: true, email: true}}),
  ]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-orange-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Tasks</h1>
          <p className="mt-2 text-sm text-slate-500">Manage tasks and follow-ups in {workspace.name}.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/crm/tasks/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 focus:outline-none focus:ring-4 focus:ring-orange-500/20">
            <Plus size={17} strokeWidth={2.5} /> Add task
          </Link>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search tasks..."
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
          <option value="PENDING">Pending</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <select
          defaultValue={priority}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          onChange={(e) => {
            const params = new URLSearchParams(window.location.search);
            if (e.currentTarget.value) params.set("priority", e.currentTarget.value);
            else params.delete("priority");
            params.set("page", "1");
            window.location.search = params.toString();
          }}
        >
          <option value="">All priorities</option>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="URGENT">Urgent</option>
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

      {tasks.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Clock className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 font-semibold text-slate-900">No tasks found</h3>
          <p className="mt-1 text-sm text-slate-500">Create tasks to track follow-ups and action items.</p>
          {canManage && (
            <Link href="/dashboard/crm/tasks/new" className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700">
              <Plus size={16} /> Add task
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Task</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Related To</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Assignee</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Due Date</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Priority</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/crm/tasks/${task.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{task.title}</Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {task.contact ? `${task.contact.firstName || ""} ${task.contact.lastName || ""} ${task.contact.companyName ? `(${task.contact.companyName})` : ""}` : task.deal ? task.deal.name : task.lead ? task.lead.title : "—"}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{task.assignedTo?.name || task.assignedTo?.email || "Unassigned"}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{task.dueAt ? new Date(task.dueAt).toLocaleDateString() : "No due date"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        task.priority === "URGENT" ? "bg-red-50 text-red-700" :
                        task.priority === "HIGH" ? "bg-orange-50 text-orange-700" :
                        task.priority === "MEDIUM" ? "bg-amber-50 text-amber-700" :
                        "bg-slate-50 text-slate-700"
                      }`}>{task.priority}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        task.status === "PENDING" ? "bg-slate-100 text-slate-700" :
                        task.status === "IN_PROGRESS" ? "bg-blue-50 text-blue-700" :
                        task.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" :
                        "bg-red-50 text-red-700"
                      }`}>{task.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/dashboard/crm/tasks/${task.id}`} className="text-sm text-indigo-600 hover:text-indigo-700">View</Link>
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
