import Link from "next/link";
import {Plus,Search,Filter,MoreHorizontal,Users} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{page?: string; search?: string; status?: string; sortBy?: string; sortOrder?: string}>;
}) {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const {page = "1", search = "", status = "", sortBy = "createdAt", sortOrder = "desc"} = await searchParams;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limit = 20;

  const where: Record<string, unknown> = {workspaceId: workspace.id, isDeleted: false};
  if (search) {
    where.OR = [
      {firstName: {contains: search, mode: "insensitive"}},
      {lastName: {contains: search, mode: "insensitive"}},
      {companyName: {contains: search, mode: "insensitive"}},
      {email: {contains: search, mode: "insensitive"}},
      {phone: {contains: search, mode: "insensitive"}},
    ];
  }
  if (status) where.type = status;

  const orderBy: Record<string, "asc" | "desc"> = {[sortBy]: sortOrder as "asc" | "desc"};

  const [contacts, total] = await Promise.all([
    db.contact.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limit,
      take: limit,
      include: {
        tags: {include: {tag: true}},
        _count: {select: {leads: true, deals: true, activities: true, crmNotes: true, tasks: true}},
      },
    }),
    db.contact.count({where}),
  ]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Contacts</h1>
          <p className="mt-2 text-sm text-slate-500">Manage all contacts in {workspace.name}.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/crm/contacts/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20">
            <Plus size={17} strokeWidth={2.5} /> Add contact
          </Link>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search contacts..."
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
          <option value="">All types</option>
          <option value="PERSON">Person</option>
          <option value="COMPANY">Company</option>
        </select>
      </div>

      {contacts.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Users className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 font-semibold text-slate-900">No contacts found</h3>
          <p className="mt-1 text-sm text-slate-500">Get started by adding your first contact.</p>
          {canManage && (
            <Link href="/dashboard/crm/contacts/new" className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
              <Plus size={16} /> Add contact
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Contact</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Company</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Email</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Phone</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Activity</th>
                  <th className="px-4 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.map((contact) => (
                  <tr key={contact.id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/crm/contacts/${contact.id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                        {contact.firstName || ""} {contact.lastName || ""} {contact.companyName ? `(${contact.companyName})` : ""}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{contact.companyName || "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{contact.email || "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{contact.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {contact.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {contact._count.activities + contact._count.crmNotes + contact._count.tasks} activities
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/dashboard/crm/contacts/${contact.id}`} className="text-sm text-indigo-600 hover:text-indigo-700">View</Link>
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
