"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface CreateWebhookInput {
  provider: string;
  targetUrl: string;
  events: string[];
  secret: string;
}

interface CreateApiKeyInput {
  name: string;
  scopes: string[];
  expiresAt?: string;
}

interface WebhookSubscription {
  id: string;
  provider: string;
  targetUrl: string;
  events: string[];
  status: string;
  secret: string;
  createdAt: string;
  updatedAt: string;
  lastDeliveryAt: string | null;
  lastDeliveryStatus: string | null;
}

interface WebhookResponse {
  data: WebhookSubscription[];
}

interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

interface ApiKeysResponse {
  data: ApiKey[];
}

const PROVIDER_ICONS: Record<string, string> = {
  FACEBOOK: "📘",
  INSTAGRAM: "📷",
  LINKEDIN: "💼",
  X: "🐦",
  TIKTOK: "🎵",
  YOUTUBE: "📺",
  PINTEREST: "📌",
};

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-800",
  INACTIVE: "bg-slate-100 text-slate-600",
  ERROR: "bg-red-100 text-red-800",
  PENDING: "bg-amber-100 text-amber-800",
};

export default function SocialSettingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<"webhooks" | "api-keys" | "integrations">("webhooks");
  const [webhooks, setWebhooks] = useState<WebhookSubscription[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateWebhook, setShowCreateWebhook] = useState(false);
  const [showCreateApiKey, setShowCreateApiKey] = useState(false);
  const [creating, setCreating] = useState(false);

  const fetchWebhooks = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/webhooks");
      if (response.ok) {
        const result: WebhookResponse = await response.json();
        setWebhooks(result.data);
      }
    } catch {
      // Ignore errors
    }
  }, []);

  const fetchApiKeys = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/keys");
      if (response.ok) {
        const result: ApiKeysResponse = await response.json();
        setApiKeys(result.data);
      }
    } catch {
      // Ignore errors
    }
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchWebhooks(), fetchApiKeys()]);
      setLoading(false);
    };
    loadData();
  }, [fetchWebhooks, fetchApiKeys]);

  const handleCreateWebhook = async (data: {
    provider: string;
    targetUrl: string;
    events: string[];
    secret: string;
  }) => {
    setCreating(true);
    try {
      const response = await fetch("/api/v1/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.ok) {
        setShowCreateWebhook(false);
        fetchWebhooks();
      } else {
        const err = await response.json();
        setError(err.error || "Failed to create webhook");
      }
    } catch {
      setError("Failed to create webhook");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteWebhook = async (webhookId: string) => {
    if (!confirm("Are you sure you want to delete this webhook subscription?")) return;
    try {
      const response = await fetch(`/api/v1/webhooks/${webhookId}`, { method: "DELETE" });
      if (response.ok) {
        fetchWebhooks();
      }
    } catch {
      setError("Failed to delete webhook");
    }
  };

  const handleCreateApiKey = async (data: { name: string; scopes: string[]; expiresAt?: string }) => {
    setCreating(true);
    try {
      const response = await fetch("/api/v1/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.ok) {
        const result = await response.json();
        setShowCreateApiKey(false);
        fetchApiKeys();
        // Show the key once
        alert(`API Key created! Save this key - it won't be shown again:\n\n${result.data.key}`);
      } else {
        const err = await response.json();
        setError(err.error || "Failed to create API key");
      }
    } catch {
      setError("Failed to create API key");
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeApiKey = async (keyId: string) => {
    if (!confirm("Are you sure you want to revoke this API key? This action cannot be undone.")) return;
    try {
      const response = await fetch(`/api/v1/keys/${keyId}`, { method: "DELETE" });
      if (response.ok) {
        fetchApiKeys();
      }
    } catch {
      setError("Failed to revoke API key");
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const availableEvents: Record<string, string[]> = {
    FACEBOOK: ["comments", "messages", "mentions", "reactions", "story_replies"],
    INSTAGRAM: ["comments", "messages", "mentions", "reactions", "story_replies"],
    LINKEDIN: ["comments", "messages", "mentions", "reactions"],
    X: ["tweets", "direct_messages", "likes", "retweets", "follows"],
    TIKTOK: ["comments", "messages", "mentions", "likes"],
    YOUTUBE: ["comments", "live_chat"],
    PINTEREST: ["comments", "messages"],
  };

  const availableScopes = [
    "social:read",
    "social:write",
    "social:analytics",
    "content:read",
    "content:write",
    "campaigns:read",
    "campaigns:write",
    "analytics:read",
    "workspace:read",
    "workspace:write",
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Social Settings</h1>
        <p className="text-slate-500 mt-1">Configure webhooks, API keys, and integration settings</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-8" aria-label="Settings tabs">
          {[
            { id: "webhooks", label: "Webhooks", icon: "🔗" },
            { id: "api-keys", label: "API Keys", icon: "🔑" },
            { id: "integrations", label: "Integrations", icon: "⚙️" },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
              }`}
            >
              <span className="flex items-center gap-2">{tab.icon} {tab.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
          {error}
        </div>
      )}

      {/* Webhooks Tab */}
      {activeTab === "webhooks" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Webhook Subscriptions</h2>
            <button
              onClick={() => setShowCreateWebhook(true)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Add Webhook
            </button>
          </div>

          {loading && webhooks.length === 0 ? (
            <div className="p-12 text-center text-slate-500">Loading webhooks...</div>
          ) : webhooks.length === 0 ? (
            <div className="p-12 text-center text-slate-500 border-2 border-dashed border-slate-300 rounded-xl">
              <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              <p>No webhook subscriptions configured.</p>
              <p className="text-sm mt-1">Add a webhook to receive real-time events from social platforms.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {webhooks.map(webhook => (
                <div key={webhook.id} className="p-4 bg-white border border-slate-200 rounded-xl">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-2xl">{PROVIDER_ICONS[webhook.provider] || "📱"}</span>
                        <div>
                          <h3 className="font-medium text-slate-900">{webhook.provider} Webhook</h3>
                          <p className="text-sm text-slate-500">{webhook.targetUrl}</p>
                        </div>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${STATUS_COLORS[webhook.status] || "bg-slate-100 text-slate-600"}`}>
                          {webhook.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-sm text-slate-600">
                        <span>Events: {webhook.events.join(", ")}</span>
                        <span className="text-slate-400">·</span>
                        <span>Created: {formatDate(webhook.createdAt)}</span>
                        {webhook.lastDeliveryAt && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span>Last delivery: {formatDate(webhook.lastDeliveryAt)} ({webhook.lastDeliveryStatus})</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDeleteWebhook(webhook.id)}
                        className="px-3 py-1.5 text-sm font-medium text-red-600 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Create Webhook Modal */}
          {showCreateWebhook && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
              <div className="w-full max-w-md bg-white rounded-2xl shadow-xl">
                <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900">Create Webhook Subscription</h2>
                  <button
                    onClick={() => setShowCreateWebhook(false)}
                    className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <CreateWebhookForm onSubmit={handleCreateWebhook} onCancel={() => setShowCreateWebhook(false)} loading={creating} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* API Keys Tab */}
      {activeTab === "api-keys" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">API Keys</h2>
            <button
              onClick={() => setShowCreateApiKey(true)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Create API Key
            </button>
          </div>

          {loading && apiKeys.length === 0 ? (
            <div className="p-12 text-center text-slate-500">Loading API keys...</div>
          ) : apiKeys.length === 0 ? (
            <div className="p-12 text-center text-slate-500 border-2 border-dashed border-slate-300 rounded-xl">
              <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
              <p>No API keys created.</p>
              <p className="text-sm mt-1">Create an API key to access the GrowthManager API programmatically.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Prefix</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Scopes</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Expires</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Last Used</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Created</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {apiKeys.map(key => (
                    <tr key={key.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{key.name}</td>
                      <td className="px-4 py-3 font-mono text-sm text-slate-600">{key.keyPrefix}••••••••</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {key.scopes.map(scope => (
                            <span key={scope} className="px-2 py-0.5 text-xs bg-blue-50 text-blue-700 rounded">{scope}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{key.expiresAt ? formatDate(key.expiresAt) : "Never"}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{key.lastUsedAt ? formatDate(key.lastUsedAt) : "Never"}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{formatDate(key.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleRevokeApiKey(key.id)}
                          className="px-3 py-1.5 text-sm font-medium text-red-600 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Create API Key Modal */}
          {showCreateApiKey && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
              <div className="w-full max-w-md bg-white rounded-2xl shadow-xl">
                <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900">Create API Key</h2>
                  <button
                    onClick={() => setShowCreateApiKey(false)}
                    className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <CreateApiKeyForm onSubmit={handleCreateApiKey} onCancel={() => setShowCreateApiKey(false)} loading={creating} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Integrations Tab */}
      {activeTab === "integrations" && (
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-slate-900">Connected Integrations</h2>
          <p className="text-slate-500">Manage OAuth connections and view integration health</p>
          
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Object.entries(PROVIDER_ICONS).map(([provider, icon]) => (
              <div key={provider} className="p-5 border border-slate-200 rounded-xl bg-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{icon}</span>
                    <div>
                      <h3 className="font-semibold text-slate-900">{provider}</h3>
                      <p className="text-sm text-slate-500">OAuth 2.0 Integration</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                    Configured
                  </span>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-100 flex gap-2">
                  <button className="flex-1 px-3 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
                    View Details
                  </button>
                  <button className="flex-1 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">
                    Connect Account
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 p-5 bg-slate-50 rounded-xl border border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-2">Environment Variables Required</h3>
            <p className="text-sm text-slate-600 mb-3">Configure these environment variables for each social integration:</p>
            <div className="grid gap-2 md:grid-cols-2 text-sm font-mono bg-white p-3 rounded border">
              <div><span className="text-slate-500">META_</span> APP_ID, APP_SECRET, REDIRECT_URI, GRAPH_API_VERSION, WEBHOOK_VERIFY_TOKEN</div>
              <div><span className="text-slate-500">X_</span> CLIENT_ID, CLIENT_SECRET, BEARER_TOKEN, REDIRECT_URI</div>
              <div><span className="text-slate-500">LINKEDIN_</span> CLIENT_ID, CLIENT_SECRET, REDIRECT_URI, API_VERSION</div>
              <div><span className="text-slate-500">TIKTOK_</span> CLIENT_KEY, CLIENT_SECRET, REDIRECT_URI</div>
              <div><span className="text-slate-500">YOUTUBE_</span> CHANNEL_SECRET, CLIENT_ID, CLIENT_SECRET, REDIRECT_URI</div>
              <div><span className="text-slate-500">PINTEREST_</span> APP_ID, APP_SECRET, REDIRECT_URI</div>
              <div><span className="text-slate-500">CRON_</span> SECRET</div>
              <div><span className="text-slate-500">SUPABASE_</span> URL, SERVICE_KEY, BUCKET</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateWebhookForm({ onSubmit, onCancel, loading }: { onSubmit: (data: CreateWebhookInput) => void; onCancel: () => void; loading: boolean }) {
  const [provider, setProvider] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");

  const availableEvents: Record<string, string[]> = {
    FACEBOOK: ["comments", "messages", "mentions", "reactions", "story_replies"],
    INSTAGRAM: ["comments", "messages", "mentions", "reactions", "story_replies"],
    LINKEDIN: ["comments", "messages", "mentions", "reactions"],
    X: ["tweets", "direct_messages", "likes", "retweets", "follows"],
    TIKTOK: ["comments", "messages", "mentions", "likes"],
    YOUTUBE: ["comments", "live_chat"],
    PINTEREST: ["comments", "messages"],
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!provider || !targetUrl || events.length === 0 || !secret) {
      setError("All fields are required");
      return;
    }
    try {
      new URL(targetUrl);
    } catch {
      setError("Invalid target URL");
      return;
    }
    onSubmit({ provider, targetUrl, events, secret });
  };

  const toggleEvent = (event: string) => {
    setEvents(prev => prev.includes(event) ? prev.filter(e => e !== event) : [...prev, event]);
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">{error}</div>}
      
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Provider</label>
        <select
          value={provider}
          onChange={e => { setProvider(e.target.value); setEvents([]); }}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Select provider...</option>
          {Object.keys(availableEvents).map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Target URL</label>
        <input
          type="url"
          value={targetUrl}
          onChange={e => setTargetUrl(e.target.value)}
          placeholder="https://your-domain.com/webhook"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Events</label>
        <div className="flex flex-wrap gap-2">
          {provider && availableEvents[provider]?.map(event => (
            <label key={event} className="inline-flex items-center gap-2 px-3 py-1.5 border rounded-lg cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={events.includes(event)}
                onChange={() => toggleEvent(event)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-slate-700">{event}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Secret (for signature verification)</label>
        <input
          type="text"
          value={secret}
          onChange={e => setSecret(e.target.value)}
          placeholder="Enter a secure random string"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="mt-1 text-xs text-slate-500">Used to verify webhook signatures. Generate a secure random string.</p>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
          Cancel
        </button>
        <button type="submit" disabled={loading} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
          {loading ? "Creating..." : "Create Webhook"}
        </button>
      </div>
    </form>
  );
}

function CreateApiKeyForm({ onSubmit, onCancel, loading }: { onSubmit: (data: CreateApiKeyInput) => void; onCancel: () => void; loading: boolean }) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState("");

  const availableScopes = [
    "social:read", "social:write", "social:analytics",
    "content:read", "content:write",
    "campaigns:read", "campaigns:write",
    "analytics:read",
    "workspace:read", "workspace:write",
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (scopes.length === 0) {
      setError("At least one scope is required");
      return;
    }
    onSubmit({ name: name.trim(), scopes, expiresAt: expiresAt || undefined });
  };

  const toggleScope = (scope: string) => {
    setScopes(prev => prev.includes(scope) ? prev.filter(s => s !== scope) : [...prev, scope]);
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">{error}</div>}
      
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Key Name</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g., Production API Key"
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Scopes</label>
        <div className="flex flex-wrap gap-2">
          {availableScopes.map(scope => (
            <label key={scope} className="inline-flex items-center gap-2 px-3 py-1.5 border rounded-lg cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={scopes.includes(scope)}
                onChange={() => toggleScope(scope)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-slate-700">{scope}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Expires At (optional)</label>
        <input
          type="datetime-local"
          value={expiresAt}
          onChange={e => setExpiresAt(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="mt-1 text-xs text-slate-500">Leave empty for no expiration.</p>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
          Cancel
        </button>
        <button type="submit" disabled={loading} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
          {loading ? "Creating..." : "Create API Key"}
        </button>
      </div>
    </form>
  );
}
