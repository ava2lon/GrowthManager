"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, Search, Globe, Link2, Download, Upload, Loader2, AlertCircle, FileText, Filter, CheckCircle, ExternalLink, Target} from "lucide-react";

interface BacklinkRecord {
  id: string;
  propertyId: string;
  property: {id: string; name: string; domain: string} | null;
  sourceUrl: string;
  targetUrl: string;
  anchorText: string | null;
  referringDomain: string;
  targetDomain: string;
  linkType: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  lostAt: string | null;
  status: string;
  domainAuthority: number | null;
  pageAuthority: number | null;
  spamScore: number | null;
  source: string;
  importBatchId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BacklinksResponse {
  data: BacklinkRecord[];
  next_cursor: string | null;
}

export default function SEOBacklinksPage() {
  const [backlinks, setBacklinks] = useState<BacklinkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<{created: number; skipped: number; errors: string[]} | null>(null);
  const [csvContent, setCsvContent] = useState("");
  const [filters, setFilters] = useState({
    propertyId: "",
    status: "",
    referringDomain: "",
  });

  useEffect(() => {
    async function fetchBacklinks() {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (filters.propertyId) params.set("propertyId", filters.propertyId);
        if (filters.status) params.set("status", filters.status);
        if (filters.referringDomain) params.set("referringDomain", filters.referringDomain);
        params.set("limit", "100");

        const response = await fetch(`/api/v1/seo/backlinks?${params.toString()}`);
        if (!response.ok) throw new Error("Failed to fetch backlinks");
        const data: BacklinksResponse = await response.json();
        setBacklinks(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load backlinks");
      } finally {
        setLoading(false);
      }
    }
    fetchBacklinks();
  }, [filters]);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setImportError(null);
    setImportSuccess(null);

    try {
      // Parse CSV
      const lines = csvContent.trim().split("\n");
      if (lines.length < 2) throw new Error("CSV must have at least a header and one data row");

      const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
      const requiredHeaders = ["sourceurl", "targeturl"];
      const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
      if (missingHeaders.length > 0) {
        throw new Error(`Missing required columns: ${missingHeaders.join(", ")}`);
      }

      const records = lines.slice(1).map(line => {
        const values = line.split(",").map(v => v.trim());
        const record: Record<string, string> = {};
        headers.forEach((header, index) => {
          record[header] = values[index] || "";
        });
        return record;
      });

      // Get property ID from filters or use first available
      const propertyId = filters.propertyId;
      if (!propertyId) throw new Error("Please select a property first");

      const response = await fetch("/api/v1/seo/backlinks", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          propertyId,
          source: "CSV_IMPORT",
          records: records.map(r => ({
            sourceUrl: r.sourceurl,
            targetUrl: r.targeturl,
            anchorText: r.anchortext || undefined,
            referringDomain: r.referringdomain || new URL(r.sourceurl).hostname,
            targetDomain: r.targetdomain || new URL(r.targeturl).hostname,
            linkType: r.linktype || "DOFOLLOW",
            firstSeenAt: r.firstseenat || new Date().toISOString(),
            lastSeenAt: r.lastseenat || new Date().toISOString(),
            lostAt: r.lostat || undefined,
            status: r.status || "ACTIVE",
            domainAuthority: r.domainauthority ? parseInt(r.domainauthority) : undefined,
            pageAuthority: r.pageauthority ? parseInt(r.pageauthority) : undefined,
            spamScore: r.spamscore ? parseInt(r.spamscore) : undefined,
            metadata: {},
          })),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to import backlinks");
      }

      const data = await response.json();
      setImportSuccess(data.data);
      setCsvContent("");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to import backlinks");
    } finally {
      setImporting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <span className="px-2 py-0.5 text-xs bg-green-100 text-green-800 rounded-full">Active</span>;
      case "LOST":
        return <span className="px-2 py-0.5 text-xs bg-red-100 text-red-800 rounded-full">Lost</span>;
      case "REDIRECTED":
        return <span className="px-2 py-0.5 text-xs bg-orange-100 text-orange-800 rounded-full">Redirected</span>;
      case "BROKEN":
        return <span className="px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded-full">Broken</span>;
      default:
        return <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-800 rounded-full">{status}</span>;
    }
  };

  if (loading) {
    return (
      <DashboardShell title="Backlinks" description="Backlink profile analysis and management">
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
      <DashboardShell title="Backlinks" description="Backlink profile analysis and management">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading backlinks: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  // Calculate summary stats
  const stats = {
    total: backlinks.length,
    active: backlinks.filter(b => b.status === "ACTIVE").length,
    lost: backlinks.filter(b => b.status === "LOST").length,
    referringDomains: new Set(backlinks.map(b => b.referringDomain)).size,
    avgDA: backlinks.filter(b => b.domainAuthority !== null).reduce((sum, b) => sum + (b.domainAuthority || 0), 0) / 
           Math.max(1, backlinks.filter(b => b.domainAuthority !== null).length),
  };

  return (
    <DashboardShell title="Backlinks" description="Backlink profile analysis and management">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Backlinks</h2>
            <p className="text-muted-foreground">{backlinks.length} backlink{backlinks.length === 1 ? "" : "s"}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowImportModal(true)}
              className="rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 flex items-center gap-2"
            >
              <Upload className="h-4 w-4" />
              Import CSV
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid gap-4 md:grid-cols-4">
          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Backlinks</p>
                <p className="text-3xl font-bold">{stats.total.toLocaleString()}</p>
              </div>
              <Link2 className="h-8 w-8 text-muted-foreground/50" />
            </div>
          </div>
          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Active</p>
                <p className="text-3xl font-bold text-green-600">{stats.active.toLocaleString()}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-green-600/50" />
            </div>
          </div>
          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Referring Domains</p>
                <p className="text-3xl font-bold">{stats.referringDomains.toLocaleString()}</p>
              </div>
              <Globe className="h-8 w-8 text-blue-600/50" />
            </div>
          </div>
          <div className="rounded-lg border bg-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Avg Domain Authority</p>
                <p className="text-3xl font-bold">{Math.round(stats.avgDA) || "—"}</p>
              </div>
              <Target className="h-8 w-8 text-purple-600/50" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium mb-1">Property</label>
              <select
                value={filters.propertyId}
                onChange={(e) => setFilters({...filters, propertyId: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All Properties</option>
              </select>
            </div>
            <div className="min-w-[150px]">
              <label className="block text-sm font-medium mb-1">Status</label>
              <select
                value={filters.status}
                onChange={(e) => setFilters({...filters, status: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All</option>
                <option value="ACTIVE">Active</option>
                <option value="LOST">Lost</option>
                <option value="REDIRECTED">Redirected</option>
                <option value="BROKEN">Broken</option>
              </select>
            </div>
            <div className="min-w-[200px]">
              <label className="block text-sm font-medium mb-1">Referring Domain</label>
              <input
                type="text"
                value={filters.referringDomain}
                onChange={(e) => setFilters({...filters, referringDomain: e.target.value})}
                placeholder="Filter by domain..."
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <button className="rounded-lg border px-4 py-2 hover:bg-accent/50 flex items-center gap-2">
              <Download className="h-4 w-4" />
              Export
            </button>
          </div>
        </div>

        {backlinks.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <Link2 className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No backlinks yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Import backlink data from providers like Ahrefs, SEMrush, or Moz to analyze your backlink profile.
            </p>
            <button
              onClick={() => setShowImportModal(true)}
              className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2"
            >
              <Upload className="h-4 w-4" />
              Import Backlinks
            </button>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Source URL</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Target URL</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Anchor Text</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Referring Domain</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Type</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">DA</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">First Seen</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {backlinks.map((backlink) => (
                    <tr key={backlink.id} className="hover:bg-accent/50">
                      <td className="px-4 py-3">
                        <a href={backlink.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-mono hover:underline flex items-center gap-1 max-w-xs truncate">
                          {backlink.sourceUrl}
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <a href={backlink.targetUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-mono hover:underline flex items-center gap-1 max-w-xs truncate">
                          {backlink.targetUrl}
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                      </td>
                      <td className="px-4 py-3 max-w-md truncate text-sm">
                        {backlink.anchorText || <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`https://${backlink.referringDomain}`} target="_blank" rel="noopener noreferrer" className="text-sm hover:underline">
                          {backlink.referringDomain}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {backlink.linkType || <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-4 py-3">{getStatusBadge(backlink.status)}</td>
                      <td className="px-4 py-3 text-sm">
                        {backlink.domainAuthority !== null ? backlink.domainAuthority : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {new Date(backlink.firstSeenAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button className="p-2 hover:bg-accent rounded-lg" title="View details">
                          <Search className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import Modal */}
        {showImportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="rounded-lg bg-card p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Import Backlinks (CSV)</h2>
                <button onClick={() => setShowImportModal(false)} className="p-2 hover:bg-accent rounded-lg">
                  ✕
                </button>
              </div>
              <form onSubmit={handleImport} className="space-y-4">
                {importError && (
                  <div className="rounded-lg border bg-destructive/10 p-4 text-destructive text-sm">
                    {importError}
                  </div>
                )}
                {importSuccess && (
                  <div className="rounded-lg border bg-green-100 p-4 text-green-800 text-sm">
                    <p className="font-medium">Import completed!</p>
                    <p>Created: {importSuccess.created}, Skipped: {importSuccess.skipped}</p>
                    {importSuccess.errors.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer">Errors ({importSuccess.errors.length})</summary>
                        <ul className="mt-2 list-disc list-inside text-xs max-h-40 overflow-auto">
                          {importSuccess.errors.map((e, i) => <li key={i}>{e}</li>)}
                        </ul>
                      </details>
                    )}
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium mb-1">CSV Data</label>
                  <textarea
                    value={csvContent}
                    onChange={(e) => setCsvContent(e.target.value)}
                    placeholder={`Paste CSV data here. Required columns: sourceUrl, targetUrl
Optional: anchorText, referringDomain, targetDomain, linkType, firstSeenAt, lastSeenAt, lostAt, status, domainAuthority, pageAuthority, spamScore

Example:
sourceUrl,targetUrl,anchorText,referringDomain,linkType,firstSeenAt,lastSeenAt,status,domainAuthority
https://example.com/page,https://mysite.com/post,"Best tools",example.com,DOFOLLOW,2024-01-15,2024-01-15,ACTIVE,75`}
                    rows={10}
                    className="w-full rounded-lg border px-3 py-2 font-mono text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  Maximum 5MB. Duplicate backlinks (same source/target URL) will be updated.
                </p>
                <div className="flex gap-4 justify-end pt-4">
                  <button type="button" onClick={() => setShowImportModal(false)} className="rounded-lg border px-6 py-2 hover:bg-accent/50">
                    Cancel
                  </button>
                  <button type="submit" disabled={importing} className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
                    {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {importing ? "Importing..." : "Import Backlinks"}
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

