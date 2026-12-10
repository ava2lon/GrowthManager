"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Search, Globe, FileText, AlertCircle, CheckCircle, ExternalLink, Download, Filter, ChevronDown, ChevronUp} from "lucide-react";

interface SEOPage {
  id: string;
  propertyId: string;
  property: {id: string; name: string; domain: string} | null;
  url: string;
  title: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  robotsDirectives: string | null;
  h1Count: number;
  h2Count: number;
  h3Count: number;
  imageCount: number;
  imagesMissingAlt: number;
  wordCount: number;
  statusCode: number | null;
  indexable: boolean;
  lastCrawledAt: string | null;
  issueCount: number;
  criticalIssues: number;
  highIssues: number;
  createdAt: string;
  updatedAt: string;
}

interface PagesResponse {
  data: SEOPage[];
  next_cursor: string | null;
}

export default function SEOPagesPage() {
  const [pages, setPages] = useState<SEOPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [filters, setFilters] = useState({
    propertyId: "",
    statusCode: "",
    indexable: "",
    hasIssues: "",
  });
  const [sortBy, setSortBy] = useState<keyof SEOPage>("lastCrawledAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    async function fetchPages() {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (filters.propertyId) params.set("propertyId", filters.propertyId);
        if (filters.statusCode) params.set("statusCode", filters.statusCode);
        if (filters.indexable) params.set("indexable", filters.indexable);
        if (filters.hasIssues) params.set("hasIssues", filters.hasIssues);
        params.set("sortBy", sortBy);
        params.set("sortDir", sortDir);
        params.set("limit", "100");

        const response = await fetch(`/api/v1/seo/pages?${params.toString()}`);
        if (!response.ok) throw new Error("Failed to fetch pages");
        const data: PagesResponse = await response.json();
        setPages(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load pages");
      } finally {
        setLoading(false);
      }
    }
    fetchPages();
  }, [filters, sortBy, sortDir]);

  const handleSort = (field: keyof SEOPage) => {
    if (sortBy === field) {
      setSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  };

  const getStatusCodeBadge = (code: number | null) => {
    if (!code) return <span className="text-muted-foreground">—</span>;
    if (code >= 200 && code < 300) return <span className="px-2 py-0.5 text-xs bg-green-100 text-green-800 rounded-full">{code}</span>;
    if (code >= 300 && code < 400) return <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded-full">{code}</span>;
    if (code >= 400 && code < 500) return <span className="px-2 py-0.5 text-xs bg-orange-100 text-orange-800 rounded-full">{code}</span>;
    return <span className="px-2 py-0.5 text-xs bg-red-100 text-red-800 rounded-full">{code}</span>;
  };

  const getIndexableBadge = (indexable: boolean) => {
    return indexable
      ? <CheckCircle className="h-4 w-4 text-green-600" title="Indexable" />
      : <AlertCircle className="h-4 w-4 text-red-600" title="Not Indexable" />;
  };

  if (loading) {
    return (
      <DashboardShell title="SEO Pages" description="Page-level SEO data and on-page analysis">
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
      <DashboardShell title="SEO Pages" description="Page-level SEO data and on-page analysis">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading pages: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="SEO Pages" description="Page-level SEO data and on-page analysis">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Pages</h2>
            <p className="text-muted-foreground">{pages.length} page{pages.length === 1 ? "" : "s"}</p>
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
                {/* Properties would be loaded from API */}
              </select>
            </div>
            <div className="min-w-[150px]">
              <label className="block text-sm font-medium mb-1">Status Code</label>
              <select
                value={filters.statusCode}
                onChange={(e) => setFilters({...filters, statusCode: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All</option>
                <option value="200">200 OK</option>
                <option value="301">301 Redirect</option>
                <option value="302">302 Redirect</option>
                <option value="404">404 Not Found</option>
                <option value="500">500 Error</option>
              </select>
            </div>
            <div className="min-w-[150px]">
              <label className="block text-sm font-medium mb-1">Indexable</label>
              <select
                value={filters.indexable}
                onChange={(e) => setFilters({...filters, indexable: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </div>
            <div className="min-w-[150px]">
              <label className="block text-sm font-medium mb-1">Has Issues</label>
              <select
                value={filters.hasIssues}
                onChange={(e) => setFilters({...filters, hasIssues: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </div>
          </div>
        </div>

        {pages.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No pages found</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Run a crawl audit on your properties to discover and analyze pages.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("url")}>
                      URL <span className={sortBy === "url" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Property</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("statusCode")}>
                      Status <span className={sortBy === "statusCode" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Indexable</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Title</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Meta Desc</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("issueCount")}>
                      Issues <span className={sortBy === "issueCount" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("lastCrawledAt")}>
                      Last Crawled <span className={sortBy === "lastCrawledAt" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pages.map((page) => (
                    <tr key={page.id} className="hover:bg-accent/50">
                      <td className="px-4 py-3">
                        <div className="max-w-xs truncate">
                          <a href={page.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline flex items-center gap-1">
                            {page.url}
                            <ExternalLink className="h-3 w-3 text-muted-foreground" />
                          </a>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {page.property ? (
                          <Link href={`/dashboard/seo/sites/${page.property.id}`} className="text-sm hover:underline">
                            {page.property.name}
                          </Link>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">{getStatusCodeBadge(page.statusCode)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center">{getIndexableBadge(page.indexable)}</div>
                      </td>
                      <td className="px-4 py-3 max-w-md truncate text-sm">
                        {page.title || <span className="text-muted-foreground">Missing title</span>}
                      </td>
                      <td className="px-4 py-3 max-w-md truncate text-sm">
                        {page.metaDescription || <span className="text-muted-foreground">Missing description</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 text-xs">
                          {page.criticalIssues > 0 && <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded">{page.criticalIssues}C</span>}
                          {page.highIssues > 0 && <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded">{page.highIssues}H</span>}
                          {page.issueCount === 0 && page.criticalIssues === 0 && page.highIssues === 0 && <span className="text-green-600">Clean</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {page.lastCrawledAt ? new Date(page.lastCrawledAt).toLocaleDateString() : "Never"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button className="p-2 hover:bg-accent rounded-lg" title="View details">
                            <Search className="h-4 w-4" />
                          </button>
                          <button className="p-2 hover:bg-accent rounded-lg" title="Export">
                            <Download className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
