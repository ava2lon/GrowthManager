"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, Search, Globe, CheckCircle, AlertCircle, Clock, MoreHorizontal, Edit, Trash2, Play, Pause} from "lucide-react";

interface SEOProperty {
  id: string;
  projectId: string;
  project: {id: string; name: string} | null;
  website: {id: string; name: string; domain: string; status: string} | null;
  type: string;
  name: string;
  domain: string;
  preferredProtocol: string;
  preferredDomain: string | null;
  subdomain: string | null;
  pathPrefix: string | null;
  verificationStatus: string;
  lastVerifiedAt: string | null;
  crawlSettings: Record<string, unknown>;
  searchConsolePropertyId: string | null;
  bingWebmasterPropertyId: string | null;
  isPrimary: boolean;
  counts: {
    pages: number;
    crawlJobs: number;
    audits: number;
    keywords: number;
    backlinks: number;
  };
  createdAt: string;
  updatedAt: string;
}

interface SitesResponse {
  data: SEOProperty[];
  next_cursor: string | null;
}

export default function SEOSitesPage() {
  const [sites, setSites] = useState<SEOProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    async function fetchSites() {
      try {
        setLoading(true);
        const response = await fetch("/api/dashboard/seo/sites");
        if (!response.ok) throw new Error("Failed to fetch sites");
        const data: SitesResponse = await response.json();
        setSites(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load sites");
      } finally {
        setLoading(false);
      }
    }
    fetchSites();
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "VERIFIED":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "FAILED":
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      case "PENDING":
        return <Clock className="h-4 w-4 text-yellow-600" />;
      default:
        return <Clock className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "VERIFIED":
        return "Verified";
      case "FAILED":
        return "Failed";
      case "PENDING":
        return "Pending";
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <DashboardShell title="SEO Sites" description="Manage your SEO properties and websites">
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
      <DashboardShell title="SEO Sites" description="Manage your SEO properties and websites">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading sites: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="SEO Sites" description="Manage your SEO properties and websites">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Properties</h2>
            <p className="text-muted-foreground">{sites.length} propert{sites.length === 1 ? "y" : "ies"}</p>
          </div>
          <Link href="/dashboard/seo/sites/new" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Add Property
          </Link>
        </div>

        {sites.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <Globe className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No SEO properties yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Add your first website or property to start tracking search visibility, running technical audits,
              and monitoring keyword rankings.
            </p>
            <Link href="/dashboard/seo/sites/new" className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Property
            </Link>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Property</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Project</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Verification</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Pages</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Keywords</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Audits</th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sites.map((site) => (
                  <tr key={site.id} className="hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/seo/sites/${site.id}`} className="font-medium hover:underline">
                        {site.name}
                      </Link>
                      <p className="text-sm text-muted-foreground">{site.domain}</p>
                      {site.isPrimary && <span className="inline-block mt-1 px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded">Primary</span>}
                    </td>
                    <td className="px-4 py-3">
                      {site.project ? (
                        <Link href={`/dashboard/seo/sites?projectId=${site.projectId}`} className="text-sm text-muted-foreground hover:underline">
                          {site.project.name}
                        </Link>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {getStatusBadge(site.verificationStatus)}
                        <span className="text-sm capitalize">{getStatusLabel(site.verificationStatus)}</span>
                      </div>
                      {site.lastVerifiedAt && (
                        <p className="text-xs text-muted-foreground mt-1">Verified {new Date(site.lastVerifiedAt).toLocaleDateString()}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">{site.counts.pages}</td>
                    <td className="px-4 py-3 text-sm">{site.counts.keywords}</td>
                    <td className="px-4 py-3 text-sm">{site.counts.audits}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/dashboard/seo/sites/${site.id}`} className="p-2 hover:bg-accent rounded-lg" title="View details">
                          <Search className="h-4 w-4" />
                        </Link>
                        <Link href={`/dashboard/seo/sites/${site.id}/edit`} className="p-2 hover:bg-accent rounded-lg" title="Edit">
                          <Edit className="h-4 w-4" />
                        </Link>
                        {site.verificationStatus !== "VERIFIED" && (
                          <Link href={`/dashboard/seo/sites/${site.id}/verify`} className="p-2 hover:bg-accent rounded-lg" title="Verify">
                            <CheckCircle className="h-4 w-4" />
                          </Link>
                        )}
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
