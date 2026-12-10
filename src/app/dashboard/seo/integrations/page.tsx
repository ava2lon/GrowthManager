"use client";

import {useEffect, useState} from "react";
import {DashboardShell} from "@/components/dashboard-shell";
import {Plus, Search, Globe, CheckCircle, AlertCircle, Clock, Loader2, RefreshCw, Link2, Settings, Zap, ExternalLink} from "lucide-react";
import Link from "next/link";

interface SearchConsoleConnection {
  id: string;
  propertyId: string;
  property: {id: string; name: string; domain: string} | null;
  googleAccountEmail: string;
  isActive: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  syncEnabled: boolean;
  syncFrequencyHours: number;
  permissionLevel: string;
  createdAt: string;
  updatedAt: string;
}

interface ConnectionsResponse {
  data: SearchConsoleConnection[];
  next_cursor: string | null;
}

export default function SEOIntegrationsPage() {
  const [connections, setConnections] = useState<SearchConsoleConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<string | null>(null);

  useEffect(() => {
    async function fetchConnections() {
      try {
        setLoading(true);
        const response = await fetch("/api/v1/seo/search-console");
        if (!response.ok) throw new Error("Failed to fetch connections");
        const data: ConnectionsResponse = await response.json();
        setConnections(data.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load connections");
      } finally {
        setLoading(false);
      }
    }
    fetchConnections();
  }, []);

  const handleConnect = async (propertyId: string) => {
    setConnecting(propertyId);
    try {
      const response = await fetch(`/api/integrations/search-console/connect?propertyId=${propertyId}`);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to initiate connection");
      }
      const data = await response.json();
      window.location.href = data.data.authUrl;
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to connect");
    } finally {
      setConnecting(null);
    }
  };

  const handleSync = async (connectionId: string) => {
    setSyncing(connectionId);
    try {
      const response = await fetch(`/api/v1/seo/search-console/${connectionId}/sync`, {
        method: "POST",
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to sync");
      }
      // Refresh connections
      const data = await fetch("/api/v1/seo/search-console").then(r => r.json());
      setConnections(data.data);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to sync");
    } finally {
      setSyncing(null);
    }
  };

  const getStatusBadge = (connection: SearchConsoleConnection) => {
    if (!connection.isActive) {
      return <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-800 rounded-full">Disconnected</span>;
    }
    if (connection.lastSyncError) {
      return <span className="px-2 py-0.5 text-xs bg-red-100 text-red-800 rounded-full">Error</span>;
    }
    if (connection.lastSyncAt) {
      const hoursSinceSync = (Date.now() - new Date(connection.lastSyncAt).getTime()) / (1000 * 60 * 60);
      if (hoursSinceSync > connection.syncFrequencyHours * 2) {
        return <span className="px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded-full">Stale</span>;
      }
      return <span className="px-2 py-0.5 text-xs bg-green-100 text-green-800 rounded-full">Connected</span>;
    }
    return <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded-full">Pending Sync</span>;
  };

  if (loading) {
    return (
      <DashboardShell title="SEO Integrations" description="Manage search engine integrations">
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
      <DashboardShell title="SEO Integrations" description="Manage search engine integrations">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading integrations: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="SEO Integrations" description="Manage search engine integrations">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Integrations</h2>
            <p className="text-muted-foreground">Connect search engines for automated data synchronization</p>
          </div>
        </div>

        {/* Google Search Console */}
        <div className="rounded-lg border bg-card">
          <div className="border-b p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-blue-100 p-3">
                <Zap className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Google Search Console</h3>
                <p className="text-sm text-muted-foreground">Search performance, indexing status, and coverage data</p>
              </div>
            </div>
            <span className="px-3 py-1 text-sm bg-blue-50 text-blue-700 rounded-full">Official API</span>
          </div>

          <div className="p-6">
            {connections.length === 0 ? (
              <div className="text-center py-12">
                <Link2 className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                <h4 className="text-lg font-medium mb-2">No Search Console connections</h4>
                <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                  Connect your properties to Google Search Console to automatically sync search performance data,
                  track keyword rankings, monitor indexing status, and receive coverage alerts.
                </p>
                <Link href="/dashboard/seo/sites/new" className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Add Property First
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {connections.map((connection) => (
                  <div key={connection.id} className="rounded-lg border p-4 hover:bg-accent/50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="rounded-lg bg-green-100 p-2">
                          <CheckCircle className="h-5 w-5 text-green-600" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Link href={`/dashboard/seo/sites/${connection.propertyId}`} className="font-medium hover:underline truncate">
                              {connection.property?.name || "Unknown Property"}
                            </Link>
                            {getStatusBadge(connection)}
                          </div>
                          <p className="text-sm text-muted-foreground truncate">{connection.property?.domain}</p>
                          <p className="text-xs text-muted-foreground">
                            Permission: {connection.permissionLevel} • Sync: Every {connection.syncFrequencyHours}h
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {connection.lastSyncAt && (
                          <span className="text-sm text-muted-foreground">
                            Last sync: {new Date(connection.lastSyncAt).toLocaleString()}
                          </span>
                        )}
                        <button
                          onClick={() => handleSync(connection.id)}
                          disabled={syncing === connection.id}
                          className="rounded-lg border px-3 py-1.5 text-sm hover:bg-accent/50 flex items-center gap-1 disabled:opacity-50"
                        >
                          {syncing === connection.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                          Sync Now
                        </button>
                        <button className="p-2 hover:bg-accent rounded-lg" title="Settings">
                          <Settings className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {connection.lastSyncError && (
                      <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200">
                        <div className="flex items-center gap-2 text-red-800">
                          <AlertCircle className="h-4 w-4" />
                          <span className="text-sm">Last sync error: {connection.lastSyncError}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Add new connection */}
            <div className="border-t pt-6">
              <h4 className="font-medium mb-4">Connect New Property</h4>
              <p className="text-sm text-muted-foreground mb-4">
                Select an SEO property to connect to Google Search Console. You'll need owner or full user
                permissions on the Search Console property.
              </p>
              <div className="flex flex-wrap gap-2">
                {/* Properties would be loaded from API */}
                <button className="rounded-lg border px-4 py-2 hover:bg-accent/50 text-sm text-muted-foreground">
                  No properties available — <Link href="/dashboard/seo/sites/new" className="text-primary hover:underline">Add one</Link>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bing Webmaster Tools (Placeholder) */}
        <div className="rounded-lg border bg-card">
          <div className="border-b p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-green-100 p-3">
                <Globe className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Bing Webmaster Tools</h3>
                <p className="text-sm text-muted-foreground">Bing search performance and indexing data</p>
              </div>
            </div>
            <span className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded-full">Coming Soon</span>
          </div>
          <div className="p-6 text-center text-muted-foreground">
            <p>Bing Webmaster Tools integration is planned for a future release.</p>
          </div>
        </div>

        {/* Other Integrations */}
        <div className="rounded-lg border bg-card">
          <div className="p-6">
            <h3 className="text-lg font-semibold mb-4">Other Integrations</h3>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                {name: "Ahrefs", description: "Backlink data and keyword research", icon: Link2, color: "bg-orange-100 text-orange-600"},
                {name: "SEMrush", description: "Keyword tracking and competitor analysis", icon: Search, color: "bg-purple-100 text-purple-600"},
                {name: "Moz", description: "Domain authority and link metrics", icon: Globe, color: "bg-blue-100 text-blue-600"},
              ].map((integration) => (
                <div key={integration.name} className="rounded-lg border p-4">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`rounded-lg p-2 ${integration.color}`}>
                      <integration.icon className="h-5 w-5" />
                    </div>
                    <h4 className="font-medium">{integration.name}</h4>
                  </div>
                  <p className="text-sm text-muted-foreground">{integration.description}</p>
                  <span className="inline-block mt-2 text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">Planned</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
