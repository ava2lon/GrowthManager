"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, Search, FileText, Clock, CheckCircle, AlertCircle, XCircle, MoreHorizontal, Download, Trash2, Play} from "lucide-react";

interface SEOAudit {
  id: string;
  propertyId: string;
  property: {id: string; name: string; domain: string} | null;
  crawlJobId: string | null;
  crawlJob: {id: string; status: string} | null;
  status: string;
  score: number | null;
  issuesSummary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
  pagesAnalyzed: number;
  startedAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AuditsResponse {
  data: SEOAudit[];
  next_cursor: string | null;
}

export default function SEOAuditsPage() {
  const [audits, setAudits] = useState<SEOAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    async function fetchAudits() {
      try {
        setLoading(true);
        const response = await fetch("/api/v1/seo/audits");
        if (!response.ok) throw new Error("Failed to fetch audits");
        const data: AuditsResponse = await response.json();
        setAudits(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load audits");
      } finally {
        setLoading(false);
      }
    }
    fetchAudits();
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "IN_PROGRESS":
        return <Clock className="h-4 w-4 text-blue-600 animate-spin" />;
      case "FAILED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "PENDING":
        return <Clock className="h-4 w-4 text-yellow-600" />;
      default:
        return <Clock className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return "Completed";
      case "IN_PROGRESS":
        return "In Progress";
      case "FAILED":
        return "Failed";
      case "PENDING":
        return "Pending";
      default:
        return status;
    }
  };

  const getScoreColor = (score: number | null) => {
    if (score === null) return "text-muted-foreground";
    if (score >= 90) return "text-green-600";
    if (score >= 70) return "text-yellow-600";
    if (score >= 50) return "text-orange-600";
    return "text-red-600";
  };

  if (loading) {
    return (
      <DashboardShell title="SEO Audits" description="Technical SEO audit history and results">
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
      <DashboardShell title="SEO Audits" description="Technical SEO audit history and results">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading audits: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="SEO Audits" description="Technical SEO audit history and results">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Audits</h2>
            <p className="text-muted-foreground">{audits.length} audit{audits.length === 1 ? "" : "s"}</p>
          </div>
          <Link href="/dashboard/seo/sites/new" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Run New Audit
          </Link>
        </div>

        {audits.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No audits yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Run a technical SEO audit on your properties to identify issues affecting search visibility.
              Audits check for broken links, missing metadata, crawlability issues, and more.
            </p>
            <Link href="/dashboard/seo/sites/new" className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Property First
            </Link>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Audit</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Property</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Score</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Issues</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Pages</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Completed</th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {audits.map((audit) => (
                  <tr key={audit.id} className="hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/seo/audits/${audit.id}`} className="font-medium hover:underline">
                        Audit {audit.id.slice(0, 8)}
                      </Link>
                      {audit.crawlJob && (
                        <p className="text-xs text-muted-foreground mt-1">Crawl: {audit.crawlJob.id.slice(0, 8)}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {audit.property ? (
                        <Link href={`/dashboard/seo/sites/${audit.property.id}`} className="text-sm hover:underline">
                          {audit.property.name} ({audit.property.domain})
                        </Link>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {getStatusBadge(audit.status)}
                        <span className="text-sm capitalize">{getStatusLabel(audit.status)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {audit.score !== null ? (
                        <span className={`font-mono font-semibold ${getScoreColor(audit.score)}`}>
                          {audit.score}/100
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 text-xs">
                        {audit.issuesSummary.critical > 0 && (
                          <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded">
                            {audit.issuesSummary.critical} C
                          </span>
                        )}
                        {audit.issuesSummary.high > 0 && (
                          <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded">
                            {audit.issuesSummary.high} H
                          </span>
                        )}
                        {audit.issuesSummary.medium > 0 && (
                          <span className="px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded">
                            {audit.issuesSummary.medium} M
                          </span>
                        )}
                        {audit.issuesSummary.low > 0 && (
                          <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded">
                            {audit.issuesSummary.low} L
                          </span>
                        )}
                        {audit.issuesSummary.info > 0 && (
                          <span className="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded">
                            {audit.issuesSummary.info} I
                          </span>
                        )}
                        {audit.issuesSummary.critical === 0 && audit.issuesSummary.high === 0 &&
                         audit.issuesSummary.medium === 0 && audit.issuesSummary.low === 0 &&
                         audit.issuesSummary.info === 0 && (
                          <span className="text-green-600">No issues</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">{audit.pagesAnalyzed}</td>
                    <td className="px-4 py-3 text-sm">
                      {audit.completedAt ? new Date(audit.completedAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/dashboard/seo/audits/${audit.id}`} className="p-2 hover:bg-accent rounded-lg" title="View details">
                          <Search className="h-4 w-4" />
                        </Link>
                        <button className="p-2 hover:bg-accent rounded-lg" title="Download report">
                          <Download className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
