"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface SocialAccount {
  id: string;
  provider: string;
  providerUserId: string | null;
  accountName: string;
  status: string;
  scopes: string[];
  tokenExpiresAt: string | null;
  connectedAt: string | null;
  lastValidatedAt: string | null;
  lastErrorCode: string | null;
  brand: { name: string } | null;
  metadata: Record<string, unknown> | null;
}

interface AccountsResponse {
  data: SocialAccount[];
  limit: number;
  request_id: string;
}

const PROVIDER_COLORS: Record<string, string> = {
  FACEBOOK: "bg-blue-100 text-blue-800",
  INSTAGRAM: "bg-pink-100 text-pink-800",
  LINKEDIN: "bg-sky-100 text-sky-800",
  X: "bg-slate-100 text-slate-800",
  TIKTOK: "bg-rose-100 text-rose-800",
  YOUTUBE: "bg-red-100 text-red-800",
  PINTEREST: "bg-red-100 text-red-800",
};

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
  CONNECTED: "bg-green-100 text-green-800",
  DISCONNECTED: "bg-slate-100 text-slate-600",
  ERROR: "bg-red-100 text-red-800",
  EXPIRED: "bg-amber-100 text-amber-800",
};

const STATUS_LABELS: Record<string, string> = {
  CONNECTED: "Connected",
  DISCONNECTED: "Disconnected",
  ERROR: "Error",
  EXPIRED: "Token Expired",
};

export default function SocialAccountsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    provider: searchParams.get("provider") || "",
    status: searchParams.get("status") || "",
    brandId: searchParams.get("brandId") || "",
  });
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });

      const response = await fetch(`/api/v1/social/accounts?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch accounts");
      const result: AccountsResponse = await response.json();
      setAccounts(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`/dashboard/social/accounts?${params.toString()}`, { scroll: false });
  };

  const handleHealthCheck = async (accountId: string, provider: string) => {
    // This would call the health check action
    try {
      const response = await fetch(`/api/dashboard/social/health`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, provider }),
      });
      if (response.ok) {
        fetchAccounts();
      }
    } catch {
      // Handle error
    }
  };

  const handleReconnect = async (accountId: string, provider: string) => {
    setConnecting(accountId);
    try {
      // Redirect to OAuth flow
      window.location.href = `/api/integrations/${provider.toLowerCase()}/connect?accountId=${accountId}`;
    } catch {
      setConnecting(null);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    if (!confirm("Are you sure you want to disconnect this account? This will revoke access tokens and remove the account from your workspace.")) return;
    try {
      const response = await fetch(`/api/dashboard/social/disconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId }),
      });
      if (response.ok) {
        fetchAccounts();
      }
    } catch {
      // Handle error
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "Never";
    const date = new Date(dateStr);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getProviderLabel = (provider: string) => {
    const labels: Record<string, string> = {
      FACEBOOK: "Facebook",
      INSTAGRAM: "Instagram",
      LINKEDIN: "LinkedIn",
      X: "X",
      TIKTOK: "TikTok",
      YOUTUBE: "YouTube",
      PINTEREST: "Pinterest",
    };
    return labels[provider] || provider;
  };

  const getStatusConfig = (status: string) => {
    const configs: Record<string, { color: string; label: string; action?: string }> = {
      CONNECTED: { color: "bg-green-100 text-green-800", label: "Connected" },
      DISCONNECTED: { color: "bg-slate-100 text-slate-600", label: "Disconnected", action: "Connect" },
      ERROR: { color: "bg-red-100 text-red-800", label: "Error", action: "Reconnect" },
      EXPIRED: { color: "bg-amber-100 text-amber-800", label: "Token Expired", action: "Refresh" },
    };
    return configs[status] || { color: "bg-slate-100 text-slate-600", label: status };
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border-b border-slate-200 bg-white">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Connected Accounts</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage social media accounts connected to this workspace
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowConnectModal(true)}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Connect Account
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-4">
        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Provider</label>
          <select
            value={filters.provider}
            onChange={e => handleFilterChange("provider", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="">All providers</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="LINKEDIN">LinkedIn</option>
            <option value="X">X</option>
            <option value="TIKTOK">TikTok</option>
            <option value="YOUTUBE">YouTube</option>
            <option value="PINTEREST">Pinterest</option>
          </select>
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
          <select
            value={filters.status}
            onChange={e => handleFilterChange("status", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="">All statuses</option>
            <option value="CONNECTED">Connected</option>
            <option value="DISCONNECTED">Disconnected</option>
            <option value="ERROR">Error</option>
            <option value="EXPIRED">Expired</option>
          </select>
        </div>
      </div>

      {/* Accounts List */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-64 text-red-600">
            <p>{error}</p>
          </div>
        ) : accounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-500">
            <svg className="w-16 h-16 mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <p className="text-lg">No connected accounts</p>
            <p className="text-sm">Connect your first social media account to get started</p>
            <button
              onClick={() => setShowConnectModal(true)}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Connect Account
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {accounts.map(account => (
              <div key={account.id} className="p-4 hover:bg-slate-50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-2xl">
                    {PROVIDER_ICONS[account.provider] || "📱"}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${PROVIDER_COLORS[account.provider]}`}>
                        {PROVIDER_ICONS[account.provider]} {getProviderLabel(account.provider)}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusConfig(account.status).color}`}>
                        {STATUS_LABELS[account.status] || account.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-2 text-sm text-slate-600">
                      <span className="font-medium text-slate-900">{account.accountName}</span>
                      {account.brand && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">{account.brand.name}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                      {account.scopes.length > 0 && (
                        <span className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 rounded">
                          Scopes: {account.scopes.join(", ")}
                        </span>
                      )}
                      {account.connectedAt && (
                        <span>Connected: {formatDate(account.connectedAt)}</span>
                      )}
                      {account.lastValidatedAt && (
                        <span>Last validated: {formatDate(account.lastValidatedAt)}</span>
                      )}
                      {account.tokenExpiresAt && (
                        <span className={new Date(account.tokenExpiresAt) < new Date() ? "text-red-600" : "text-green-600"}>
                          Token expires: {formatDate(account.tokenExpiresAt)}
                        </span>
                      )}
                      {account.lastErrorCode && (
                        <span className="text-red-600">Error: {account.lastErrorCode}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {account.status === "CONNECTED" && (
                      <button
                        onClick={() => handleHealthCheck(account.id, account.provider)}
                        disabled={connecting === account.id}
                        className="px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                      >
                        {connecting === account.id ? "Checking..." : "Health Check"}
                      </button>
                    )}
                    {(account.status === "ERROR" || account.status === "EXPIRED" || account.status === "DISCONNECTED") && (
                      <button
                        onClick={() => handleReconnect(account.id, account.provider)}
                        disabled={connecting === account.id}
                        className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                      >
                        {connecting === account.id ? "Connecting..." : getStatusConfig(account.status).action || "Reconnect"}
                      </button>
                    )}
                    {account.status === "CONNECTED" && (
                      <button
                        onClick={() => handleDisconnect(account.id)}
                        className="px-3 py-1.5 text-sm font-medium text-red-600 bg-white border border-red-300 rounded-lg hover:bg-red-50"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connect Account Modal */}
      {showConnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Connect Social Account</h2>
              <button
                onClick={() => setShowConnectModal(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-slate-600">Select a platform to connect. You will be redirected to authorize the connection.</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: "facebook", label: "Facebook Pages", icon: "📘", color: "bg-blue-100 text-blue-700" },
                  { id: "instagram", label: "Instagram", icon: "📷", color: "bg-pink-100 text-pink-700" },
                  { id: "linkedin", label: "LinkedIn", icon: "💼", color: "bg-sky-100 text-sky-700" },
                  { id: "x", label: "X (Twitter)", icon: "🐦", color: "bg-slate-100 text-slate-700" },
                  { id: "tiktok", label: "TikTok", icon: "🎵", color: "bg-rose-100 text-rose-700" },
                  { id: "youtube", label: "YouTube", icon: "📺", color: "bg-red-100 text-red-700" },
                  { id: "pinterest", label: "Pinterest", icon: "📌", color: "bg-red-100 text-red-700" },
                ].map(provider => (
                  <button
                    key={provider.id}
                    onClick={() => {
                      setShowConnectModal(false);
                      window.location.href = `/api/integrations/${provider.id}/connect`;
                    }}
                    className="p-4 border-2 border-slate-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-colors text-left"
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl mb-2 ${provider.color}`}>
                      {provider.icon}
                    </div>
                    <span className="font-medium text-slate-900">{provider.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
