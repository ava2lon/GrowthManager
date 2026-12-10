"use client";

import {useEffect, useState} from "react";
import {useParams} from "next/navigation";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {ArrowLeft, FileText, CheckCircle, AlertCircle, XCircle, Info, Clock, Download, Globe, Link2, ExternalLink, ChevronDown, ChevronUp} from "lucide-react";

interface SEOIssue {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string | null;
  recommendation: string | null;
  url: string | null;
  element: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface SEOAuditDetail {
  id: string;
  propertyId: string;
  property: {id: string; name: string; domain: string} | null;
  crawlJobId: string | null;
  crawlJob: {id: string; status: string; startedAt: string | null; completedAt: string | null} | null;
  status: string;
  score: number | null;
  issuesSummary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
  issues: SEOIssue[];
  pagesAnalyzed: number;
  startedAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export default function AuditDetailPage() {
  const params = useParams();
  const auditId = params.id as string;
  const [audit, setAudit] = useState<SEOAuditDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIssues, setExpandedIssues] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function fetchAudit() {
      try {
        setLoading(true);
        const response = await fetch(`/api/v1/seo/audits/${auditId}`);
        if (!response.ok) {
          if (response.status === 404) throw new Error("Audit not found");
          throw new Error("Failed to fetch audit");
        }
        const data = await response.json();
        setAudit(data.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load audit");
      } finally {
        setLoading(false);
      }
    }
    fetchAudit();
  }, [auditId]);

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return <span className="px-2 py-0.5 text-xs bg-red-100 text-red-800 rounded-full">Critical</span>;
      case "HIGH":
        return <span className="px-2 py-0.5 text-xs bg-orange-100 text-orange-800 rounded-full">High</span>;
      case "MEDIUM":
        return <span className="px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded-full">Medium</span>;
      case "LOW":
        return <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded-full">Low</span>;
      case "INFO":
        return <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-800 rounded-full">Info</span>;
      default:
        return <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-800 rounded-full">{severity}</span>;
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "HIGH":
        return <AlertCircle className="h-4 w-4 text-orange-600" />;
      case "MEDIUM":
        return <AlertCircle className="h-4 w-4 text-yellow-600" />;
      case "LOW":
        return <Info className="h-4 w-4 text-blue-600" />;
      case "INFO":
        return <Info className="h-4 w-4 text-gray-600" />;
      default:
        return <Info className="h-4 w-4 text-gray-600" />;
    }
  };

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

  const getScoreColor = (score: number | null) => {
    if (score === null) return "text-muted-foreground";
    if (score >= 90) return "text-green-600";
    if (score >= 70) return "text-yellow-600";
    if (score >= 50) return "text-orange-600";
    return "text-red-600";
  };

  const toggleIssue = (issueId: string) => {
    setExpandedIssues(prev => {
      const next = new Set(prev);
      if (next.has(issueId)) next.delete(issueId);
      else next.add(issueId);
      return next;
    });
  };

  if (loading) {
    return (
      <DashboardShell title="Audit Details" description="Technical SEO audit results">
        <div className="animate-pulse space-y-6 max-w-4xl">
          <div className="rounded-lg border bg-card p-6">
            <div className="h-4 w-1/4 bg-muted rounded mb-4"></div>
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </DashboardShell>
    );
  }

  if (error) {
    return (
      <DashboardShell title="Audit Details" description="Technical SEO audit results">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading audit: {error}</p>
          <Link href="/dashboard/seo/audits" className="mt-4 inline-block text-primary hover:underline">
            Back to audits
          </Link>
        </div>
      </DashboardShell>
    );
  }

  if (!audit) {
    return (
      <DashboardShell title="Audit Details" description="Technical SEO audit results">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Audit not found</p>
          <Link href="/dashboard/seo/audits" className="mt-4 inline-block text-primary hover:underline">
            Back to audits
          </Link>
        </div>
      </DashboardShell>
    );
  }

  const issuesBySeverity = {
    CRITICAL: audit.issues.filter(i => i.severity === "CRITICAL"),
    HIGH: audit.issues.filter(i => i.severity === "HIGH"),
    MEDIUM: audit.issues.filter(i => i.severity === "MEDIUM"),
    LOW: audit.issues.filter(i => i.severity === "LOW"),
    INFO: audit.issues.filter(i => i.severity === "INFO"),
  };

  return (
    <DashboardShell title="Audit Details" description="Technical SEO audit results">
      <div className="space-y-6 max-w-6xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/dashboard/seo/audits" className="p-2 hover:bg-accent rounded-lg">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold">Audit {audit.id.slice(0, 8)}</h1>
              <p className="text-muted-foreground">
                {audit.property?.name} ({audit.property?.domain})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="rounded-lg border px-4 py-2 hover:bg-accent/50 flex items-center gap-2">
              <Download className="h-4 w-4" />
              Download Report
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Status</p>
                <div className="flex items-center gap-2 mt-1">
                  {getStatusBadge(audit.status)}
                  <span className="text-lg font-semibold capitalize">{audit.status.toLowerCase().replace("_", " ")}</span>
                </div>
              </div>
              <FileText className="h-8 w-8 text-muted-foreground/50" />
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Score</p>
                <p className={`text-3xl font-bold ${getScoreColor(audit.score)}`}>
                  {audit.score !== null ? `${audit.score}/100` : "—"}
                </p>
              </div>
              <CheckCircle className="h-8 w-8 text-green-600/50" />
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Pages Analyzed</p>
                <p className="text-3xl font-bold">{audit.pagesAnalyzed}</p>
              </div>
              <Globe className="h-8 w-8 text-blue-600/50" />
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Issues</p>
                <p className="text-3xl font-bold">
                  {audit.issuesSummary.critical + audit.issuesSummary.high + audit.issuesSummary.medium + audit.issuesSummary.low + audit.issuesSummary.info}
                </p>
              </div>
              <AlertCircle className="h-8 w-8 text-orange-600/50" />
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Completed</p>
                <p className="text-lg font-semibold">
                  {audit.completedAt ? new Date(audit.completedAt).toLocaleDateString() : "In progress"}
                </p>
              </div>
              <Clock className="h-8 w-8 text-muted-foreground/50" />
            </div>
          </div>
        </div>

        {/* Issues Breakdown */}
        <div className="rounded-lg border bg-card">
          <div className="border-b p-4">
            <h2 className="text-lg font-semibold">Issues by Severity</h2>
          </div>
          <div className="grid gap-4 p-4 md:grid-cols-5">
            {[
              {key: "CRITICAL", label: "Critical", count: audit.issuesSummary.critical, color: "text-red-600", bg: "bg-red-50"},
              {key: "HIGH", label: "High", count: audit.issuesSummary.high, color: "text-orange-600", bg: "bg-orange-50"},
              {key: "MEDIUM", label: "Medium", count: audit.issuesSummary.medium, color: "text-yellow-600", bg: "bg-yellow-50"},
              {key: "LOW", label: "Low", count: audit.issuesSummary.low, color: "text-blue-600", bg: "bg-blue-50"},
              {key: "INFO", label: "Info", count: audit.issuesSummary.info, color: "text-gray-600", bg: "bg-gray-50"},
            ].map(({key, label, count, color, bg}) => (
              <div key={key} className={`rounded-lg p-4 ${bg} text-center`}>
                <p className={`text-3xl font-bold ${color}`}>{count}</p>
                <p className="text-sm text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Issues List */}
        {audit.issues.length > 0 && (
          <div className="rounded-lg border bg-card">
            <div className="border-b p-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Issues ({audit.issues.length})</h2>
              <select className="rounded-lg border px-3 py-1 text-sm" defaultValue="all">
                <option value="all">All Severities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
                <option value="INFO">Info</option>
              </select>
            </div>
            <div className="divide-y">
              {[
                {severity: "CRITICAL", issues: issuesBySeverity.CRITICAL, icon: <XCircle className="h-4 w-4 text-red-600" />},
                {severity: "HIGH", issues: issuesBySeverity.HIGH, icon: <AlertCircle className="h-4 w-4 text-orange-600" />},
                {severity: "MEDIUM", issues: issuesBySeverity.MEDIUM, icon: <AlertCircle className="h-4 w-4 text-yellow-600" />},
                {severity: "LOW", issues: issuesBySeverity.LOW, icon: <Info className="h-4 w-4 text-blue-600" />},
                {severity: "INFO", issues: issuesBySeverity.INFO, icon: <Info className="h-4 w-4 text-gray-600" />},
              ].map(({severity, issues, icon}) =>
                issues.length > 0 ? (
                  <div key={severity} className="border-t">
                    <div className="px-4 py-3 bg-muted/50 flex items-center gap-2">
                      {icon}
                      <span className="font-medium capitalize">{severity.toLowerCase()}</span>
                      <span className="px-2 py-0.5 text-xs bg-background rounded">{issues.length}</span>
                    </div>
                    {issues.map((issue) => (
                      <div
                        key={issue.id}
                        className="p-4 hover:bg-accent/50 transition-colors"
                        onClick={() => toggleIssue(issue.id)}
                        style={{cursor: "pointer"}}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-medium">{issue.title}</h3>
                              {getSeverityBadge(issue.severity)}
                            </div>
                            {issue.url && (
                              <p className="text-sm text-muted-foreground mt-1 truncate">
                                <Link2 className="h-3 w-3 inline mr-1" /> {issue.url}
                              </p>
                            )}
                            {expandedIssues.has(issue.id) && (
                              <div className="mt-3 space-y-2 text-sm">
                                {issue.description && (
                                  <p className="text-muted-foreground">{issue.description}</p>
                                )}
                                {issue.recommendation && (
                                  <div className="rounded-lg bg-green-50 p-3 border border-green-200">
                                    <p className="font-medium text-green-800 mb-1">Recommendation</p>
                                    <p className="text-green-700">{issue.recommendation}</p>
                                  </div>
                                )}
                                {issue.element && (
                                  <div className="rounded-lg bg-muted p-3">
                                    <p className="font-medium text-muted-foreground mb-1">Affected Element</p>
                                    <code className="text-xs font-mono text-muted-foreground/80">{issue.element}</code>
                                  </div>
                                )}
                                {Object.keys(issue.metadata).length > 0 && (
                                  <details className="rounded-lg bg-muted p-3">
                                    <summary className="font-medium text-muted-foreground cursor-pointer">Metadata</summary>
                                    <pre className="mt-2 text-xs font-mono text-muted-foreground/80 overflow-auto">
                                      {JSON.stringify(issue.metadata, null, 2)}
                                    </pre>
                                  </details>
                                )}
                              </div>
                            )}
                          </div>
                          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${expandedIssues.has(issue.id) ? "rotate-180" : ""}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null
              )}
            </div>
          </div>
        )}

        {audit.issues.length === 0 && (
          <div className="rounded-lg border bg-card p-12 text-center">
            <CheckCircle className="h-12 w-12 mx-auto text-green-600 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No issues found!</h3>
            <p className="text-muted-foreground">This audit completed without detecting any SEO issues.</p>
          </div>
        )}

        {/* Crawl Job Info */}
        {audit.crawlJob && (
          <div className="rounded-lg border bg-card p-6">
            <h3 className="text-lg font-semibold mb-4">Crawl Job Details</h3>
            <div className="grid gap-4 md:grid-cols-4">
              <div>
                <p className="text-sm text-muted-foreground">Job ID</p>
                <p className="font-mono text-sm">{audit.crawlJob.id}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                <p className="font-medium capitalize">{audit.crawlJob.status.toLowerCase().replace("_", " ")}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Started</p>
                <p className="font-medium">{audit.crawlJob.startedAt ? new Date(audit.crawlJob.startedAt).toLocaleString() : "—"}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Completed</p>
                <p className="font-medium">{audit.crawlJob.completedAt ? new Date(audit.crawlJob.completedAt).toLocaleString() : "—"}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
