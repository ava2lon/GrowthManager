import Link from "next/link";
import {Plus,Search,Target,Users} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function PipelinesPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const pipelines = await db.pipeline.findMany({
    where: {workspaceId: workspace.id, isActive: true},
    include: {
      stages: {where: {isActive: true}, orderBy: {order: "asc"}, include: {_count: {select: {deals: true}}}},
      _count: {select: {deals: true}},
    },
    orderBy: {createdAt: "desc"},
  });

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-amber-600">CRM</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Pipelines</h1>
          <p className="mt-2 text-sm text-slate-500">Manage sales pipelines and stages in {workspace.name}.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/crm/pipelines/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 focus:outline-none focus:ring-4 focus:ring-amber-500/20">
            <Plus size={17} strokeWidth={2.5} /> Add pipeline
          </Link>
        )}
      </div>

      {pipelines.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Target className="mx-auto size-12 text-slate-300" />
          <h3 className="mt-4 font-semibold text-slate-900">No pipelines found</h3>
          <p className="mt-1 text-sm text-slate-500">Create your first pipeline to start tracking deals.</p>
          {canManage && (
            <Link href="/dashboard/crm/pipelines/new" className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700">
              <Plus size={16} /> Create pipeline
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {pipelines.map((pipeline) => (
            <section key={pipeline.id} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{pipeline.name}</h2>
                    <p className="text-sm text-slate-500">{pipeline.description || "No description"}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">{pipeline._count.deals} deals</span>
                    {canManage && (
                      <Link href={`/dashboard/crm/pipelines/${pipeline.id}/edit`} className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700">
                        Edit
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Stage</th>
                      <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Type</th>
                      <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Order</th>
                      <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Probability</th>
                      <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Deals</th>
                      <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pipeline.stages.map((stage) => (
                      <tr key={stage.id} className="hover:bg-slate-50 transition">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span className="size-3 rounded-full" style={{backgroundColor: stage.color}} />
                            <span className="font-medium text-slate-900">{stage.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-sm text-slate-500">{stage.type}</td>
                        <td className="px-5 py-3 text-sm text-slate-500">{stage.order}</td>
                        <td className="px-5 py-3 text-sm text-slate-500">{stage.probability}%</td>
                        <td className="px-5 py-3 text-sm text-slate-500">{stage._count.deals}</td>
                        <td className="px-5 py-3 text-right">
                          {canManage && (
                            <Link href={`/dashboard/crm/pipelines/${pipeline.id}/stages/${stage.id}/edit`} className="text-sm text-indigo-600 hover:text-indigo-700">Edit</Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {canManage && (
                <div className="border-t border-slate-200 px-5 py-4">
                  <Link href={`/dashboard/crm/pipelines/${pipeline.id}/stages/new`} className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm font-medium text-amber-700 hover:bg-amber-100">
                    <Plus size={16} /> Add stage
                  </Link>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
