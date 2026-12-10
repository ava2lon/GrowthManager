"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, FileText, Download, Calendar, Loader2, Search, Trash2, Edit, Clock, Send} from "lucide-react";

interface SEOReport {
  id: string;
  projectId: string;
  project: {id: string; name: string} | null;
  name: string;
  type: string;
  status: string;
  description: string | null;
  config: Record<string, unknown>;
  filters: Record<string, unknown>;
  fileUrl: string | null;
  fileSize: number | null;
  generatedAt: string | null;
  expiresAt: string | null;
  errorMessage: string | null;
  scheduledCron: string | null;
  lastSentAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface ReportsResponse {
  data: SEOReport[];
  next_cursor: string | null;
}

export default function SEOReportsPage() {
  const [reports, setReports] = useState<SEOReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newReport, setNewReport] = useState({
    projectId: "",
    name: "",
    type: "TECHNICAL_AUDIT",
    description: "",
    scheduledCron: "",
    filters: {
      dateRange: "last_30_days",
      propertyId: "",
    },
  });

  useEffect(() => {
    async function fetchReports() {
      try {
        setLoading(true);
        const response = await fetch("/api/v1/seo/reports");
        if (!response.ok) throw new Error("Failed to fetch reports");
        const data: ReportsResponse = await response.json();
        setReports(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load reports");
      } finally {
        setLoading(false);
      }
    }
    fetchReports();
  }, []);

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);

    try {
      const response = await fetch("/api/v1/seo/reports", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          projectId: newReport.projectId,
          name: newReport.name,
          type: newReport.type,
          description: newReport.description || undefined,
          config: {},
          filters: newReport.filters,
          scheduledCron: newReport.scheduledCron || undefined,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create report");
      }

      const data = await response.json();
      setReports(prev => [data.data, ...prev]);
      setShowCreateModal(false);
      setNewReport({
        projectId: "",
        name: "",
        type: "TECHNICAL_AUDIT",
        description: "",
        scheduledCron: "",
        filters: {
          dateRange: "last_30_days",
          propertyId: "",
        },
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create report");
    } finally {
      setCreating(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return <span className="px-2 py-0.5 text-xs bg-green-100 text-green-800 rounded-full">Completed</span>;
      case "PENDING":
        return <span className="px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded-full">Pending</span>;
      case "GENERATING":
        return <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded-full animate-pulse">Generating</span>;
      case "FAILED":
        return <span className="px-2 py-0.5 text-xs bg-red-100 text-red-800 rounded-full">Failed</span>;
      case "SCHEDULED":
        return <span className="px-2 py-0.5 text-xs bg-purple-100 text-purple-800 rounded-full">Scheduled</span>;
      default:
        return <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-800 rounded-full">{status}</span>;
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      TECHNICAL_AUDIT: "Technical Audit",
      KEYWORD_RANKINGS: "Keyword Rankings",
      BACKLINK_PROFILE: "Backlink Profile",
      SEARCH_PERFORMANCE: "Search Performance",
      COMPETITOR_ANALYSIS: "Competitor Analysis",
      CUSTOM: "Custom",
    };
    return labels[type] || type;
  };

  if (loading) {
    return (
      <DashboardShell title="SEO Reports" description="Generate and manage SEO reports">
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-lg border bg-card p-4 animate-pulse">
              <div className="h-4 w-1/4 bg-muted rounded mb-2"></div>
              <div className="h-4 w-1/2 bg-muted rounded"></div>
            </div>
          ))}
        </div>
      </DashboardShell>
    );
  }

  if (error) {
    return (
      <DashboardShell title="SEO Reports" description="Generate and manage SEO reports">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading reports: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="SEO Reports" description="Generate and manage SEO reports">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Reports</h2>
            <p className="text-muted-foreground">{reports.length} report{reports.length === 1 ? "" : "s"}</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Create Report
          </button>
        </div>

        {reports.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No reports yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Create SEO reports to track technical audits, keyword rankings, backlink profiles,
              search performance, and competitor analysis. Schedule automated delivery.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Create Your First Report
            </button>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Report</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Type</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Project</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Schedule</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Last Generated</th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {reports.map((report) => (
                  <tr key={report.id} className="hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <p className="font-medium">{report.name}</p>
                      {report.description && <p className="text-sm text-muted-foreground truncate max-w-xs">{report.description}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 text-xs bg-muted rounded">{getTypeLabel(report.type)}</span>
                    </td>
                    <td className="px-4 py-3">
                      {report.project ? <span className="text-sm">{report.project.name}</span> : <span className="text-sm text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(report.status)}</td>
                    <td className="px-4 py-3">
                      {report.scheduledCron ? (
                        <div className="flex items-center gap-1 text-sm">
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          <span className="font-mono text-xs">{report.scheduledCron}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Manual</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {report.generatedAt ? new Date(report.generatedAt).toLocaleDateString() : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {report.fileUrl && report.status === "COMPLETED" && (
                          <a href={report.fileUrl} className="p-2 hover:bg-accent rounded-lg" title="Download" download>
                            <Download className="h-4 w-4" />
                          </a>
                        )}
                        {report.status === "PENDING" || report.status === "SCHEDULED" ? (
                          <button className="p-2 hover:bg-accent rounded-lg" title="Generate now">
                            <Search className="h-4 w-4" />
                          </button>
                        ) : null}
                        <button className="p-2 hover:bg-accent rounded-lg" title="View">
                          <FileText className="h-4 w-4" />
                        </button>
                        {report.scheduledCron && (
                          <button className="p-2 hover:bg-accent rounded-lg" title="Edit schedule">
                            <Edit className="h-4 w-4" />
                          </button>
                        )}
                        <button className="p-2 hover:bg-accent rounded-lg text-destructive" title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Create Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="rounded-lg bg-card p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Create Report</h2>
                <button onClick={() => setShowCreateModal(false)} className="p-2 hover:bg-accent rounded-lg">
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreateReport} className="space-y-4">
                {createError && (
                  <div className="rounded-lg border bg-destructive/10 p-4 text-destructive text-sm">
                    {createError}
                  </div>
                )}
                <div>
                  <label htmlFor="projectId" className="block text-sm font-medium mb-1">Project *</label>
                  <select
                    id="projectId"
                    value={newReport.projectId}
                    onChange={(e) => setNewReport({...newReport, projectId: e.target.value})}
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  >
                    <option value="">Select a project</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="name" className="block text-sm font-medium mb-1">Report Name *</label>
                  <input
                    id="name"
                    type="text"
                    value={newReport.name}
                    onChange={(e) => setNewReport({...newReport, name: e.target.value})}
                    placeholder="e.g., Monthly Technical Audit"
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="type" className="block text-sm font-medium mb-1">Report Type *</label>
                  <select
                    id="type"
                    value={newReport.type}
                    onChange={(e) => setNewReport({...newReport, type: e.target.value})}
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  >
                    <option value="TECHNICAL_AUDIT">Technical SEO Audit</option>
                    <option value="KEYWORD_RANKINGS">Keyword Rankings</option>
                    <option value="BACKLINK_PROFILE">Backlink Profile</option>
                    <option value="SEARCH_PERFORMANCE">Search Performance (GSC)</option>
                    <option value="COMPETITOR_ANALYSIS">Competitor Analysis</option>
                    <option value="CUSTOM">Custom</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="description" className="block text-sm font-medium mb-1">Description</label>
                  <textarea
                    id="description"
                    value={newReport.description}
                    onChange={(e) => setNewReport({...newReport, description: e.target.value})}
                    placeholder="Optional description..."
                    rows={3}
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Schedule (Cron Expression)</label>
                  <input
                    type="text"
                    value={newReport.scheduledCron}
                    onChange={(e) => setNewReport({...newReport, scheduledCron: e.target.value})}
                    placeholder="e.g., 0 9 * * 1 (Every Monday 9 AM) — Leave empty for manual"
                    className="w-full rounded-lg border px-3 py-2 font-mono text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Standard cron format. UTC timezone.</p>
                </div>
                <div className="rounded-lg border p-4">
                  <h4 className="font-medium mb-3">Filters</h4>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="dateRange" className="block text-sm font-medium mb-1">Date Range</label>
                      <select
                        id="dateRange"
                        value={newReport.filters.dateRange}
                        onChange={(e) => setNewReport({...newReport, filters: {...newReport.filters, dateRange: e.target.value}})}
                        className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="last_7_days">Last 7 days</option>
                        <option value="last_30_days">Last 30 days</option>
                        <option value="last_90_days">Last 90 days</option>
                        <option value="last_year">Last year</option>
                        <option value="custom">Custom</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="propertyId" className="block text-sm font-medium mb-1">Property</label>
                      <select
                        id="propertyId"
                        value={newReport.filters.propertyId}
                        onChange={(e) => setNewReport({...newReport, filters: {...newReport.filters, propertyId: e.target.value}})}
                        className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="">All Properties</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="flex gap-4 justify-end pt-4">
                  <button type="button" onClick={() => setShowCreateModal(false)} className="rounded-lg border px-6 py-2 hover:bg-accent/50">
                    Cancel
                  </button>
                  <button type="submit" disabled={creating} className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {creating ? "Creating..." : "Create Report"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
