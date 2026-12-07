import Link from "next/link";
import {Plus,Search,DollarSign,Target} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{page?: string; search?: string; status?: string; pipelineId?: string; stageId?: string; sortBy?: string; sortOrder?: string}>;
}) {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const {page = "1", search = "", status = "", pipelineId = "", stageId = "", sortBy = "createdAt", sortOrder = "desc"} = await searchParams;
  const pageNum = Math.max(1, parseInt(page, 10));
  const limit = 20;

  const where: Record<string, unknown> = {workspaceId: workspace.id, isDeleted: false};
  if (search) {
    where.OR = [
      {name: {contains: search, mode: "insensitive"}},
      {description: {contains: search, mode: "insensitive"}},
    ];
  }
  if (status) where.status = status;
  if (pipelineId) where.pipelineId = pipelineId;
  if (stageId) where.stageId = stageId;

  const orderBy: Record<string, "asc" | "desc"> = {[sortBy]: sortOrder as "asc" | "desc"};

  const [deals, total, pipelines, stages] = await Promise.all([
    db.deal.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limit,
      take: limit,
      include: {
        pipeline: {select: {id: true, name: true}},
        stage: {select: {id: true, name: true, type: true, color: true}},
        contact: {select: {id: true, firstName: true, lastName: true, email: true, companyName: true}},
        owner: {select: {id: true, name: true, email: true}},
      },
    }),
    db.deal.count({where}),
    db.pipeline.findMany({where: {workspaceId: workspace.id, isActive: true}, select: {id: true, name: true}}),
    db.pipelineStage.findMany({where: {pipeline: {workspaceId: workspace.id, isActive: true}, isActive: true}, select: {id: true, name: true, pipelineId: true}}),
  ]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-amber-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Deals</h1>
          <p className="mt-2 text-sm text-slate-500">Manage deals and track pipeline value in {workspace.name}.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/crm/deals/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 focus:outline-none focus:ring-4 focus:ring-amber-500/20">
            <Plus size={17} strokeWidth={2.5} /> Add deal
          </Link>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="search"
            placeholder="Search deals..."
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
          <option value="OPEN">Open</option>
          <option value="WON">Won</option>
          <option value="LOST">Lost</option>
        </select>
        <select
          defaultValue={pipelineId}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          onChange={(e) => {
            const params = new URLSearchParams(window.location.search);
            if (e.currentTarget.value) params.set("pipelineId", e.currentTarget.value);
            else params.delete("pipelineId");
            params.set("page", "1");
            window.location.search = params.toString();
          }}
        >
          <option value="">All pipelines</option>
          {pipelines.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>

      {deals.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <DollarSign className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 font-semibold text-slate-900">No deals found</h3>
          <p className="mt-1 text-sm text-slate-500">Create your first deal to start tracking opportunities.</p>
          {canManage && (
            <Link href="/dashboard/crm/deals/new" className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700">
              <Plus size={16} /> Add deal
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Deal</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Pipeline</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Stage</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Contact</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Owner</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Value</th>
                  <th className="px-4 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deals.map((deal) => (
                  <tr key={deal.id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/crm/deals/${deal.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{deal.name}</Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{deal.pipeline?.name || "—"}</td>
                    <td className="px-4 py-3">
                      {deal.stage && (
                        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{backgroundColor: `${deal.stage.color}20`, color: deal.stage.color}}>
                          <span className="size-1.5 rounded-full" style={{backgroundColor: deal.stage.color}} />
                          {deal.stage.name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {deal.contact ? `${deal.contact.firstName || ""} ${deal.contact.lastName || ""} ${deal.contact.companyName ? `(${deal.contact.companyName})` : ""}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{deal.owner?.name || deal.owner?.email || "—"}</td>
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{deal.currency} {deal.value?.toLocaleString() || "0"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        deal.status === "OPEN" ? "bg-blue-50 text-blue-700" :
                        deal.status === "WON" ? "bg-emerald-50 text-emerald-700" :
                        "bg-red-50 text-red-700"
                      }`}>{deal.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/dashboard/crm/deals/${deal.id}`} className="text-sm text-indigo-600 hover:text-indigo-700">View</Link>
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
