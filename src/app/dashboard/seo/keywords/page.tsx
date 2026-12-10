"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, Search, Target, Tag, ArrowUp, ArrowDown, Minus, Download, Filter, Loader2} from "lucide-react";

interface SEOKeyword {
  id: string;
  projectId: string;
  project: {id: string; name: string} | null;
  propertyId: string | null;
  property: {id: string; name: string; domain: string} | null;
  groupId: string | null;
  group: {id: string; name: string; color: string} | null;
  keyword: string;
  normalizedKeyword: string;
  intent: string | null;
  language: string | null;
  country: string | null;
  searchVolume: number | null;
  difficulty: number | null;
  cpc: number | null;
  targetUrl: string | null;
  tags: string[];
  notes: string | null;
  isTracked: boolean;
  lastObservedAt: string | null;
  currentPosition: number | null;
  bestPosition: number | null;
  latestObservation: {
    date: string;
    position: number | null;
    clicks: number | null;
    impressions: number | null;
    ctr: number | null;
    source: string;
  } | null;
  landingPage: {id: string; url: string; title: string} | null;
  createdAt: string;
  updatedAt: string;
}

interface KeywordsResponse {
  data: SEOKeyword[];
  next_cursor: string | null;
}

export default function SEOKeywordsPage() {
  const [keywords, setKeywords] = useState<SEOKeyword[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [filters, setFilters] = useState({
    projectId: "",
    propertyId: "",
    groupId: "",
    intent: "",
    isTracked: "",
  });
  const [sortBy, setSortBy] = useState<keyof SEOKeyword>("lastObservedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newKeyword, setNewKeyword] = useState({
    projectId: "",
    propertyId: "",
    groupId: "",
    keyword: "",
    intent: "",
    language: "en",
    country: "US",
    searchVolume: "",
    difficulty: "",
    cpc: "",
    targetUrl: "",
    tags: "",
    notes: "",
    isTracked: true,
  });

  useEffect(() => {
    async function fetchKeywords() {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (filters.projectId) params.set("projectId", filters.projectId);
        if (filters.propertyId) params.set("propertyId", filters.propertyId);
        if (filters.groupId) params.set("groupId", filters.groupId);
        if (filters.intent) params.set("intent", filters.intent);
        if (filters.isTracked) params.set("isTracked", filters.isTracked);
        params.set("sortBy", sortBy);
        params.set("sortDir", sortDir);
        params.set("limit", "100");

        const response = await fetch(`/api/v1/seo/keywords?${params.toString()}`);
        if (!response.ok) throw new Error("Failed to fetch keywords");
        const data: KeywordsResponse = await response.json();
        setKeywords(data.data);
        setCursor(data.next_cursor);
        setHasMore(!!data.next_cursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load keywords");
      } finally {
        setLoading(false);
      }
    }
    fetchKeywords();
  }, [filters, sortBy, sortDir]);

  const handleSort = (field: keyof SEOKeyword) => {
    if (sortBy === field) {
      setSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  };

  const handleCreateKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);

    try {
      const response = await fetch("/api/v1/seo/keywords", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          projectId: newKeyword.projectId,
          propertyId: newKeyword.propertyId || undefined,
          groupId: newKeyword.groupId || undefined,
          keyword: newKeyword.keyword,
          intent: newKeyword.intent || undefined,
          language: newKeyword.language,
          country: newKeyword.country,
          searchVolume: newKeyword.searchVolume ? parseInt(newKeyword.searchVolume) : undefined,
          difficulty: newKeyword.difficulty ? parseFloat(newKeyword.difficulty) : undefined,
          cpc: newKeyword.cpc ? parseFloat(newKeyword.cpc) : undefined,
          targetUrl: newKeyword.targetUrl || undefined,
          tags: newKeyword.tags ? newKeyword.tags.split(",").map(t => t.trim()).filter(Boolean) : [],
          notes: newKeyword.notes || undefined,
          isTracked: newKeyword.isTracked,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create keyword");
      }

      const data = await response.json();
      setKeywords(prev => [data.data, ...prev]);
      setShowCreateModal(false);
      setNewKeyword({
        projectId: "",
        propertyId: "",
        groupId: "",
        keyword: "",
        intent: "",
        language: "en",
        country: "US",
        searchVolume: "",
        difficulty: "",
        cpc: "",
        targetUrl: "",
        tags: "",
        notes: "",
        isTracked: true,
      });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create keyword");
    } finally {
      setCreating(false);
    }
  };

  const getIntentBadge = (intent: string | null) => {
    if (!intent) return null;
    const colors: Record<string, string> = {
      INFORMATIONAL: "bg-blue-100 text-blue-800",
      NAVIGATIONAL: "bg-purple-100 text-purple-800",
      TRANSACTIONAL: "bg-green-100 text-green-800",
      COMMERCIAL: "bg-orange-100 text-orange-800",
      LOCAL: "bg-teal-100 text-teal-800",
    };
    return (
      <span className={`px-2 py-0.5 text-xs rounded-full ${colors[intent] || "bg-gray-100 text-gray-800"}`}>
        {intent.charAt(0) + intent.slice(1).toLowerCase()}
      </span>
    );
  };

  const getPositionChange = (current: number | null, best: number | null) => {
    if (current === null || best === null) return null;
    const diff = best - current;
    if (diff > 0) return {diff, direction: "up" as const, label: `Improved by ${diff}`};
    if (diff < 0) return {diff: Math.abs(diff), direction: "down" as const, label: `Dropped by ${Math.abs(diff)}`};
    return {diff: 0, direction: "same" as const, label: "No change"};
  };

  if (loading) {
    return (
      <DashboardShell title="Keyword Tracking" description="Track keyword rankings and search visibility">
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
      <DashboardShell title="Keyword Tracking" description="Track keyword rankings and search visibility">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading keywords: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Keyword Tracking" description="Track keyword rankings and search visibility">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Keywords</h2>
            <p className="text-muted-foreground">{keywords.length} keyword{keywords.length === 1 ? "" : "s"}</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Keyword
          </button>
        </div>

        {/* Filters */}
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium mb-1">Project</label>
              <select
                value={filters.projectId}
                onChange={(e) => setFilters({...filters, projectId: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All Projects</option>
              </select>
            </div>
            <div className="min-w-[150px]">
              <label className="block text-sm font-medium mb-1">Intent</label>
              <select
                value={filters.intent}
                onChange={(e) => setFilters({...filters, intent: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All Intents</option>
                <option value="INFORMATIONAL">Informational</option>
                <option value="NAVIGATIONAL">Navigational</option>
                <option value="TRANSACTIONAL">Transactional</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="LOCAL">Local</option>
              </select>
            </div>
            <div className="min-w-[150px]">
              <label className="block text-sm font-medium mb-1">Tracking</label>
              <select
                value={filters.isTracked}
                onChange={(e) => setFilters({...filters, isTracked: e.target.value})}
                className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All</option>
                <option value="true">Tracked</option>
                <option value="false">Not Tracked</option>
              </select>
            </div>
            <button className="rounded-lg border px-4 py-2 hover:bg-accent/50 flex items-center gap-2">
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>
        </div>

        {keywords.length === 0 ? (
          <div className="rounded-lg border bg-card p-12 text-center">
            <Target className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No keywords yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Add keywords to track their search rankings, visibility, and performance over time.
              Connect Google Search Console for automatic position tracking.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Your First Keyword
            </button>
          </div>
        ) : (
          <div className="rounded-lg border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("keyword")}>
                      Keyword <span className={sortBy === "keyword" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Project</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Intent</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("searchVolume")}>
                      Volume <span className={sortBy === "searchVolume" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("currentPosition")}>
                      Position <span className={sortBy === "currentPosition" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Change</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground cursor-pointer hover:bg-accent/50" onClick={() => handleSort("lastObservedAt")}>
                      Last Checked <span className={sortBy === "lastObservedAt" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}></span>
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Source</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {keywords.map((keyword) => {
                    const change = getPositionChange(keyword.currentPosition, keyword.bestPosition);
                    return (
                      <tr key={keyword.id} className="hover:bg-accent/50">
                        <td className="px-4 py-3">
                          <div>
                            <p className="font-medium">{keyword.keyword}</p>
                            {keyword.targetUrl && (
                              <p className="text-xs text-muted-foreground truncate max-w-xs">{keyword.targetUrl}</p>
                            )}
                            {keyword.group && (
                              <span className="inline-block mt-1 px-2 py-0.5 text-xs rounded-full" style={{backgroundColor: `${keyword.group.color}20`, color: keyword.group.color}}>
                                {keyword.group.name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {keyword.project ? (
                            <span className="text-sm">{keyword.project.name}</span>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">{getIntentBadge(keyword.intent)}</td>
                        <td className="px-4 py-3">
                          {keyword.searchVolume !== null ? keyword.searchVolume.toLocaleString() : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          {keyword.currentPosition !== null ? (
                            <span className="font-mono font-semibold">{keyword.currentPosition}</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {change && change.direction !== "same" ? (
                            <span className={`flex items-center gap-1 text-sm ${change.direction === "up" ? "text-green-600" : "text-red-600"}`}>
                              {change.direction === "up" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                              {change.diff}
                            </span>
                          ) : change?.direction === "same" ? (
                            <Minus className="h-3 w-3 text-gray-400" />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {keyword.lastObservedAt ? new Date(keyword.lastObservedAt).toLocaleDateString() : "Never"}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">
                          {keyword.latestObservation?.source || "Manual"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button className="p-2 hover:bg-accent rounded-lg" title="View history">
                              <Search className="h-4 w-4" />
                            </button>
                            <button className="p-2 hover:bg-accent rounded-lg" title="Edit">
                              <Target className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Create Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="rounded-lg bg-card p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Add Keyword</h2>
                <button onClick={() => setShowCreateModal(false)} className="p-2 hover:bg-accent rounded-lg">
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreateKeyword} className="space-y-4">
                {createError && (
                  <div className="rounded-lg border bg-destructive/10 p-4 text-destructive text-sm">
                    {createError}
                  </div>
                )}
                <div>
                  <label htmlFor="projectId" className="block text-sm font-medium mb-1">Project *</label>
                  <select
                    id="projectId"
                    value={newKeyword.projectId}
                    onChange={(e) => setNewKeyword({...newKeyword, projectId: e.target.value})}
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  >
                    <option value="">Select a project</option>
                    {/* Projects would be loaded from API */}
                  </select>
                </div>
                <div>
                  <label htmlFor="keyword" className="block text-sm font-medium mb-1">Keyword *</label>
                  <input
                    id="keyword"
                    type="text"
                    value={newKeyword.keyword}
                    onChange={(e) => setNewKeyword({...newKeyword, keyword: e.target.value})}
                    placeholder="e.g., best running shoes"
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    required
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="intent" className="block text-sm font-medium mb-1">Search Intent</label>
                    <select
                      id="intent"
                      value={newKeyword.intent}
                      onChange={(e) => setNewKeyword({...newKeyword, intent: e.target.value})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="">Select intent</option>
                      <option value="INFORMATIONAL">Informational</option>
                      <option value="NAVIGATIONAL">Navigational</option>
                      <option value="TRANSACTIONAL">Transactional</option>
                      <option value="COMMERCIAL">Commercial</option>
                      <option value="LOCAL">Local</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="country" className="block text-sm font-medium mb-1">Country</label>
                    <input
                      id="country"
                      type="text"
                      value={newKeyword.country}
                      onChange={(e) => setNewKeyword({...newKeyword, country: e.target.value})}
                      placeholder="US"
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="searchVolume" className="block text-sm font-medium mb-1">Search Volume</label>
                    <input
                      id="searchVolume"
                      type="number"
                      value={newKeyword.searchVolume}
                      onChange={(e) => setNewKeyword({...newKeyword, searchVolume: e.target.value})}
                      placeholder="1000"
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="difficulty" className="block text-sm font-medium mb-1">Difficulty</label>
                    <input
                      id="difficulty"
                      type="number"
                      step="0.1"
                      value={newKeyword.difficulty}
                      onChange={(e) => setNewKeyword({...newKeyword, difficulty: e.target.value})}
                      placeholder="45.5"
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpc" className="block text-sm font-medium mb-1">CPC</label>
                    <input
                      id="cpc"
                      type="number"
                      step="0.01"
                      value={newKeyword.cpc}
                      onChange={(e) => setNewKeyword({...newKeyword, cpc: e.target.value})}
                      placeholder="1.50"
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="tags" className="block text-sm font-medium mb-1">Tags (comma-separated)</label>
                  <input
                    id="tags"
                    type="text"
                    value={newKeyword.tags}
                    onChange={(e) => setNewKeyword({...newKeyword, tags: e.target.value})}
                    placeholder="blog, product, seasonal"
                    className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="flex gap-4 justify-end pt-4">
                  <button type="button" onClick={() => setShowCreateModal(false)} className="rounded-lg border px-6 py-2 hover:bg-accent/50">
                    Cancel
                  </button>
                  <button type="submit" disabled={creating} className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {creating ? "Adding..." : "Add Keyword"}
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
