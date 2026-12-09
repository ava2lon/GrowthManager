import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const params = await searchParams;
  const tab = params.tab || "saved";

  const { workspace } = await requireWorkspaceContext();

  const [savedReports, exports] = await Promise.all([
    db.savedReport.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        description: true,
        reportType: true,
        config: true,
        schedule: true,
        isScheduled: true,
        lastRunAt: true,
        nextRunAt: true,
        createdById: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.reportExport.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        reportType: true,
        format: true,
        status: true,
        fileSize: true,
        rowCount: true,
        errorMessage: true,
        requestedById: true,
        startedAt: true,
        completedAt: true,
        expiresAt: true,
        createdAt: true,
        savedReport: { select: { id: true, name: true } },
      },
    }),
  ]);

  const reportTypes = ["traffic", "acquisition", "conversions", "revenue", "attribution", "campaigns", "social", "email"] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">Saved reports, scheduled reports, and exports</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => window.location.href = "/dashboard/analytics/reports?tab=saved"}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === "saved" ? "bg-slate-900 text-white" : "bg-white text-slate-700 border border-slate-200"}`}
          >
            Saved Reports
          </button>
          <button
            onClick={() => window.location.href = "/dashboard/analytics/reports?tab=exports"}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === "exports" ? "bg-slate-900 text-white" : "bg-white text-slate-700 border border-slate-200"}`}
          >
            Exports
          </button>
          <button
            onClick={() => window.location.href = "/dashboard/analytics/reports?tab=create"}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Create Report
          </button>
        </div>
      </div>

      {tab === "saved" && (
        <SavedReportsList reports={savedReports} />
      )}

      {tab === "exports" && (
        <ExportsList exports={exports} />
      )}

      {tab === "create" && (
        <CreateReportForm reportTypes={reportTypes} />
      )}
    </div>
  );
}

function SavedReportsList({ reports }: { reports: Array<{
  id: string;
  name: string;
  description: string | null;
  reportType: string;
  config: unknown;
  schedule: unknown | null;
  isScheduled: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}> }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="pb-3 pr-4 font-medium px-5">Report</th>
            <th className="pb-3 pr-4 font-medium">Type</th>
            <th className="pb-3 pr-4 font-medium">Schedule</th>
            <th className="pb-3 pr-4 font-medium">Last Run</th>
            <th className="pb-3 pr-4 font-medium">Next Run</th>
            <th className="pb-3 pr-4 font-medium">Created</th>
            <th className="pb-3 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {reports.map(report => (
            <tr key={report.id}>
              <td className="py-4 pr-4 px-5">
                <p className="font-medium text-slate-900">{report.name}</p>
                {report.description && <p className="text-xs text-slate-500 truncate max-w-xs">{report.description}</p>}
              </td>
              <td className="py-4 pr-4">
                <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {report.reportType}
                </span>
              </td>
              <td className="py-4 pr-4">
                {report.isScheduled ? (
                  <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                    Scheduled
                  </span>
                ) : (
                  <span className="text-sm text-slate-500">Manual</span>
                )}
              </td>
              <td className="py-4 pr-4 text-sm text-slate-600">
                {report.lastRunAt ? format(report.lastRunAt, "MMM d, HH:mm") : "Never"}
              </td>
              <td className="py-4 pr-4 text-sm text-slate-600">
                {report.nextRunAt ? format(report.nextRunAt, "MMM d, HH:mm") : "—"}
              </td>
              <td className="py-4 pr-4 text-sm text-slate-500">
                {format(report.createdAt, "MMM d, yyyy")}
              </td>
              <td className="py-4">
                <div className="flex items-center gap-2">
                  <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    Run Now
                  </button>
                  <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    Export
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {reports.length === 0 && (
            <tr>
              <td colSpan={7} className="py-12 text-center text-slate-500">No saved reports. Create one to get started.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ExportsList({ exports }: { exports: Array<{
  id: string;
  reportType: string;
  format: string;
  status: string;
  fileSize: number | null;
  rowCount: number | null;
  errorMessage: string | null;
  requestedById: string;
  startedAt: Date | null;
  completedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  savedReport: { id: string; name: string } | null;
}> }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="pb-3 pr-4 font-medium px-5">Export</th>
            <th className="pb-3 pr-4 font-medium">Type</th>
            <th className="pb-3 pr-4 font-medium">Format</th>
            <th className="pb-3 pr-4 font-medium">Status</th>
            <th className="pb-3 pr-4 font-medium">Size</th>
            <th className="pb-3 pr-4 font-medium">Created</th>
            <th className="pb-3 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {exports.map(exportItem => (
            <tr key={exportItem.id}>
              <td className="py-4 pr-4 px-5">
                <p className="font-medium text-slate-900">{exportItem.savedReport?.name || "Ad-hoc Export"}</p>
                <p className="text-xs text-slate-500">{exportItem.reportType}</p>
              </td>
              <td className="py-4 pr-4">
                <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {exportItem.reportType}
                </span>
              </td>
              <td className="py-4 pr-4 text-sm text-slate-700">{exportItem.format}</td>
              <td className="py-4 pr-4">
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                  exportItem.status === "COMPLETED" ? "bg-green-100 text-green-700" :
                  exportItem.status === "GENERATING" ? "bg-blue-100 text-blue-700" :
                  exportItem.status === "FAILED" ? "bg-red-100 text-red-700" :
                  "bg-slate-100 text-slate-700"
                }`}>
                  {exportItem.status}
                </span>
              </td>
              <td className="py-4 pr-4 text-sm text-slate-600">
                {exportItem.fileSize ? `${(exportItem.fileSize / 1024).toFixed(1)} KB` : "—"}
              </td>
              <td className="py-4 pr-4 text-sm text-slate-500">{format(exportItem.createdAt, "MMM d, HH:mm")}</td>
              <td className="py-4">
                {exportItem.status === "COMPLETED" && (
                  <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    Download
                  </button>
                )}
                {exportItem.status === "FAILED" && exportItem.errorMessage && (
                  <span className="text-xs text-red-600" title={exportItem.errorMessage}>Error: {exportItem.errorMessage.slice(0, 50)}...</span>
                )}
              </td>
            </tr>
          ))}
          {exports.length === 0 && (
            <tr><td colSpan={7} className="py-12 text-center text-slate-500">No exports yet. Generate one from a saved report or create an ad-hoc export.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CreateReportForm({ reportTypes }: { reportTypes: readonly string[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 max-w-2xl">
      <h2 className="font-semibold text-slate-900">Create New Report</h2>
      <p className="mt-1 text-sm text-slate-500">Configure and save a report for recurring use</p>
      <form className="mt-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-slate-700">Report Name</label>
          <input type="text" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" placeholder="e.g., Monthly Traffic Report" required />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Description</label>
          <textarea className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" rows={3} placeholder="Optional description" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Report Type</label>
          <select className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" required>
            {reportTypes.map(type => <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>)}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Date From</label>
            <input type="date" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Date To</label>
            <input type="date" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" required />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Timezone</label>
          <input type="text" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" defaultValue="UTC" required />
        </div>
        <fieldset>
          <legend className="block text-sm font-medium text-slate-700">Schedule (Optional)</legend>
          <div className="mt-3 space-y-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="rounded border-slate-300" />
              <span className="text-sm text-slate-700">Run on a schedule</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Cron Expression</label>
                <input type="text" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full font-mono" placeholder="0 9 * * 1" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Timezone</label>
                <input type="text" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" defaultValue="UTC" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Recipients (comma-separated emails)</label>
              <input type="text" className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full" placeholder="user@example.com, team@example.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Format</label>
              <select className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm w-full">
                <option value="CSV">CSV</option>
                <option value="JSON">JSON</option>
              </select>
            </div>
          </div>
        </fieldset>
        <div className="flex gap-3 pt-4 border-t border-slate-100">
          <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            Create Report
          </button>
          <button type="button" onClick={() => window.location.href = "/dashboard/analytics/reports"} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
