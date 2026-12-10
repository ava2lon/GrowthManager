"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, Search, Globe, Target, Loader2, AlertCircle, CheckCircle, Trash2, Edit} from "lucide-react";

interface SEOCompetitor {
  id: string;
  projectId: string;
  project: {id: string; name: string} | null;
  domain: string;
  name: string | null;
  isActive: boolean;
  trackedKeywords: string[];
  lastAnalyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CompetitorsResponse {
  data: SEOCompetitor[];
  next_cursor: string | null;
}

export default function SEOCompetitorsPage() {
  const [competitors, setCompetitors] = useState<SEOCompetitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newCompetitor, setNewCompetitor] = useState({
    projectId: "",
    domain: "",
    name: "",
    trackedKeywords: "",
  });

  useEffect(() => {
    async function fetchCompetitors() {
      try {
        setLoading(true);
        const response = await fetch("/api/v1/seo/competitors");
        if (!response.ok) throw new Error("Failed to fetch competitors");
        const data: CompetitorsResponse = await response.json();
        setCompetitors(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load competitors");
      } finally {
        setLoading(false);
      }
    }
    fetchCompetitors();
  }, []);

  const handleCreateCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);

    try {
      const response = await fetch("/api/v1/seo/competitors", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          projectId: newCompetitor.projectId,
          domain: newCompetitor.domain,
          name: newCompetitor.name || undefined,
          trackedKeywords: newCompetitor.trackedKeywords ? newCompetitor.trackedKeywords.split(",").map(k => k.trim()).filter(Boolean) : [],
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create competitor");
      }

      const data = await response.json();
      setCompetitors(prev => [data.data, ...prev]);
      setShowCreateModal(false);
      setNewCompetitor({
        projectId: "",
        domain: "",
        name: "",
        trackedKeywords: "",
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create competitor");
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <DashboardShell title="Competitors" description="Track and analyze competitor SEO performance">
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
      <DashboardShell title="Competitors" description="Track and analyze competitor SEO performance">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading competitors: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Competitors" description="Track and analyze competitor SEO performance">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Competitors</h2>
            <p className="text-muted-foreground">{competitors.length} competitor{competitors.length === 1 ? "" : "s"}</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Competitor
          </button>
        </div>

        {competitors.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <Globe className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No competitors yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Add competitor domains to track their keyword rankings, compare technical SEO,
              and identify content gaps.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Your First Competitor
            </button>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Competitor</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Project</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Tracked Keywords</th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Last Analyzed</th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {competitors.map((competitor) => (
                  <tr key={competitor.id} className="hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <div>
                        <Link href={`https://${competitor.domain}`} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline flex items-center gap-1">
                          {competitor.name || competitor.domain}
                          <Search className="h-3 w-3 text-muted-foreground" />
                        </Link>
                        <p className="text-sm text-muted-foreground">{competitor.domain}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {competitor.project ? (
                        <span className="text-sm">{competitor.project.name}</span>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full ${
                        competitor.isActive ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"
                      }`}>
                        {competitor.isActive ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                        {competitor.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {competitor.trackedKeywords.length > 0 ? (
                        <span>{competitor.trackedKeywords.length} keywords</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {competitor.lastAnalyzedAt ? new Date(competitor.lastAnalyzedAt).toLocaleDateString() : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button className="p-2 hover:bg-accent rounded-lg" title="Analyze">
                          <Target className="h-4 w-4" />
                        </button>
                        <button className="p-2 hover:bg-accent rounded-lg" title="Edit">
                          <Edit className="h-4 w-4" />
                        </button>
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
            <div className="rounded-lg bg-card p-6 w-full max-w-md">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Add Competitor</h2>
                <button onClick={() => setShowCreateModal(false)} className="p-2 hover:bg-accent rounded-lg">
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreateCompetitor} className="space-y-4">
                {createError && (
                  <div className="rounded-lg border bg-destructive/10 p-4 text-destructive text-sm">
                    {createError}
                  </div>
                )}
                <div>
                  <label htmlFor="projectId" className="block text-sm font-medium mb-1">Project *</label>
                  <select
                    id="projectId"
                    value={newCompetitor.projectId}
                    onChange={(e) => setNewCompetitor({...newCompetitor, projectId: e.target.value})}
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  >
                    <option value="">Select a project</option>
                    {/* Projects would be loaded from API */}
                  </select>
                </div>
                <div>
                  <label htmlFor="domain" className="block text-sm font-medium mb-1">Domain *</label>
                  <input
                    id="domain"
                    type="text"
                    value={newCompetitor.domain}
                    onChange={(e) => setNewCompetitor({...newCompetitor, domain: e.target.value})}
                    placeholder="competitor.com"
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="name" className="block text-sm font-medium mb-1">Name (optional)</label>
                  <input
                    id="name"
                    type="text"
                    value={newCompetitor.name}
                    onChange={(e) => setNewCompetitor({...newCompetitor, name: e.target.value})}
                    placeholder="Competitor Name"
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label htmlFor="trackedKeywords" className="block text-sm font-medium mb-1">Tracked Keywords (comma-separated)</label>
                  <input
                    id="trackedKeywords"
                    type="text"
                    value={newCompetitor.trackedKeywords}
                    onChange={(e) => setNewCompetitor({...newCompetitor, trackedKeywords: e.target.value})}
                    placeholder="keyword1, keyword2, keyword3"
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex gap-4 justify-end pt-4">
                  <button type="button" onClick={() => setShowCreateModal(false)} className="rounded-lg border px-6 py-2 hover:bg-accent/50">
                    Cancel
                  </button>
                  <button type="submit" disabled={creating} className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {creating ? "Adding..." : "Add Competitor"}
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
