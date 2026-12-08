import Link from "next/link";
import {Plus, FileText, Search, MoreHorizontal, Edit2, Trash2, Copy} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";

export default async function TemplatesPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");

  const templates = await db.emailTemplate.findMany({
    where: {workspaceId: workspace.id},
    orderBy: {updatedAt: "desc"},
    take: 50,
    select: {
      id: true,
      name: true,
      description: true,
      subject: true,
      isSystem: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-widest text-purple-600">EMAIL MARKETING</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Templates</h1>
          <p className="mt-2 text-sm text-slate-500">Create and manage reusable email templates.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canManage && (
            <Link href="/dashboard/email/templates/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-700 focus:outline-none focus:ring-4 focus:ring-purple-500/20">
              <Plus size={17} strokeWidth={2.5} /> New Template
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Template</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden md:table-cell">Subject</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Type</th>
              <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500 hidden lg:table-cell">Updated</th>
              <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {templates.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <FileText size={32} className="text-slate-300" />
                    <p>No templates yet</p>
                    {canManage && (
                      <Link href="/dashboard/email/templates/new" className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-purple-600 hover:text-purple-700">
                        <Plus size={14} /> Create your first template
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              templates.map((template) => (
                <tr key={template.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <Link href={`/dashboard/email/templates/${template.id}`} className="font-medium text-slate-900 hover:text-purple-600">
                      {template.name}
                    </Link>
                    {template.description && (
                      <p className="mt-1 text-sm text-slate-500 truncate max-w-xs">{template.description}</p>
                    )}
                  </td>
                  <td className="px-5 py-4 hidden md:table-cell text-sm text-slate-500 truncate max-w-xs">
                    {template.subject || "—"}
                  </td>
                  <td className="px-5 py-4 hidden lg:table-cell">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${template.isSystem ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-700"}`}>
                      {template.isSystem ? "System" : "Custom"}
                    </span>
                  </td>
                  <td className="px-5 py-4 hidden lg:table-cell text-sm text-slate-500">
                    {new Date(template.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/dashboard/email/templates/${template.id}`}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                        title="View"
                      >
                        <FileText size={16} />
                      </Link>
                      {canManage && !template.isSystem && (
                        <>
                          <Link
                            href={`/dashboard/email/templates/${template.id}/edit`}
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                            title="Edit"
                          >
                            <Edit2 size={16} />
                          </Link>
                          <button
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition"
                            title="Duplicate"
                          >
                            <Copy size={16} />
                          </button>
                          <Link
                            href={`/dashboard/email/templates/${template.id}/delete`}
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
  );
}
