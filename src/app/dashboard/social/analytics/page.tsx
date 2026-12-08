"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface AnalyticsMetric {
  provider: string;
  accountName: string;
  accountId: string;
  metrics: Record<string, number>;
  period: string;
  fetchedAt: string;
}

interface AnalyticsResponse {
  data: AnalyticsMetric[];
}

const PROVIDER_COLORS: Record<string, string> = {
  FACEBOOK: "#1877F2",
  INSTAGRAM: "#E4405F",
  LINKEDIN: "#0A66C2",
  X: "#1DA1F2",
  TIKTOK: "#000000",
  YOUTUBE: "#FF0000",
  PINTEREST: "#E60023",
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

const METRIC_LABELS: Record<string, string> = {
  impressions: "Impressions",
  reach: "Reach",
  engagement: "Engagement",
  video_views: "Video Views",
  profile_visits: "Profile Visits",
  link_clicks: "Link Clicks",
  clicks: "Clicks",
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  engagement_rate: "Engagement Rate",
  follower_gains: "Follower Gains",
  retweets: "Retweets",
  replies: "Replies",
  watch_time: "Watch Time",
  subscribers: "Subscribers",
  traffic_sources: "Traffic Sources",
  demographics: "Demographics",
  views: "Views",
  saves: "Saves",
  follower_growth: "Follower Growth",
};

export default function SocialAnalyticsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [analytics, setAnalytics] = useState<AnalyticsMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [selectedAccount, setSelectedAccount] = useState<string>("");
  const [period, setPeriod] = useState(searchParams.get("period") || "7d");
  const [filters, setFilters] = useState({
    provider: searchParams.get("provider") || "",
    accountId: searchParams.get("accountId") || "",
  });

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("period", period);
      if (filters.provider) params.set("provider", filters.provider);
      if (filters.accountId) params.set("accountId", filters.accountId);

      const response = await fetch(`/api/v1/social/analytics?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch analytics");
      const result: AnalyticsResponse = await response.json();
      setAnalytics(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [period, filters]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`/dashboard/social/analytics?${params.toString()}`, { scroll: false });
  };

  const handlePeriodChange = (newPeriod: string) => {
    setPeriod(newPeriod);
    const params = new URLSearchParams(searchParams.toString());
    params.set("period", newPeriod);
    router.push(`/dashboard/social/analytics?${params.toString()}`, { scroll: false });
  };

  const formatNumber = (num: number): string => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
    if (num >= 1000) return (num / 1000).toFixed(1) + "K";
    return num.toString();
  };

  const formatRate = (rate: number): string => {
    return (rate * 100).toFixed(2) + "%";
  };

  const accountsByProvider = analytics.reduce((acc, item) => {
    if (!acc[item.provider]) acc[item.provider] = [];
    const exists = acc[item.provider].find(a => a.accountId === item.accountId);
    if (!exists) {
      acc[item.provider].push({ accountId: item.accountId, accountName: item.accountName });
    }
    return acc;
  }, {} as Record<string, Array<{ accountId: string; accountName: string }>>);

  const filteredAnalytics = analytics.filter(item => {
    if (selectedProvider && item.provider !== selectedProvider) return false;
    if (selectedAccount && item.accountId !== selectedAccount) return false;
    return true;
  });

  const getAllMetrics = () => {
    const metrics = new Set<string>();
    filteredAnalytics.forEach(item => {
      Object.keys(item.metrics).forEach(key => metrics.add(key));
    });
    return Array.from(metrics).sort();
  };

  const metrics = getAllMetrics();

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Social Analytics</h1>
          <p className="text-slate-500 mt-1">Track performance across all connected social accounts</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={period}
            onChange={e => handlePeriodChange(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="1d">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
          <button
            onClick={() => fetchAnalytics()}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4 p-4 bg-white border border-slate-200 rounded-xl">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-slate-700">Provider:</label>
          <select
            value={filters.provider}
            onChange={e => handleFilterChange("provider", e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Providers</option>
            {Object.entries(PROVIDER_ICONS).map(([key, icon]) => (
              <option key={key} value={key}>{icon} {key}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-slate-700">Account:</label>
          <select
            value={filters.accountId}
            onChange={e => handleFilterChange("accountId", e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={!filters.provider}
          >
            <option value="">All Accounts</option>
            {filters.provider && accountsByProvider[filters.provider]?.map(acc => (
              <option key={acc.accountId} value={acc.accountId}>{acc.accountName}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
          {error}
        </div>
      )}

      {/* Overview Cards */}
      {filteredAnalytics.length > 0 && metrics.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {metrics.slice(0, 6).map(metric => {
            const total = filteredAnalytics.reduce((sum, item) => sum + (item.metrics[metric] || 0), 0);
            const isRate = metric.includes("rate");
            return (
              <div key={metric} className="p-4 bg-white border border-slate-200 rounded-xl">
                <p className="text-sm text-slate-500 capitalize">{METRIC_LABELS[metric] || metric.replace(/_/g, " ")}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {isRate ? formatRate(total / filteredAnalytics.length) : formatNumber(total)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Analytics Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading && analytics.length === 0 ? (
          <div className="p-12 text-center text-slate-500">Loading analytics...</div>
        ) : filteredAnalytics.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p>No analytics data available for the selected filters.</p>
            <p className="text-sm mt-1">Connect social accounts and wait for data collection to begin.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Account</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Provider</th>
                  {metrics.map(metric => (
                    <th key={metric} className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">
                      {METRIC_LABELS[metric] || metric.replace(/_/g, " ")}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Last Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredAnalytics.map(item => (
                  <tr key={item.accountId} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{PROVIDER_ICONS[item.provider] || "📱"}</span>
                        <span className="font-medium text-slate-900">{item.accountName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: PROVIDER_COLORS[item.provider] + "20", color: PROVIDER_COLORS[item.provider] }}>
                        {item.provider}
                      </span>
                    </td>
                    {metrics.map(metric => {
                      const value = item.metrics[metric] ?? 0;
                      const isRate = metric.includes("rate");
                      return (
                        <td key={metric} className="px-4 py-3 text-right font-medium text-slate-900">
                          {isRate ? formatRate(value) : formatNumber(value)}
                        </td>
                      );
                    })}
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {new Date(item.fetchedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Provider Capabilities */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Supported Analytics Metrics by Provider</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(PROVIDER_ICONS).map(([provider, icon]) => (
            <div key={provider} className="p-4 border border-slate-200 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">{icon}</span>
                <span className="font-medium text-slate-900">{provider}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {[
                  "impressions", "reach", "engagement", "video_views", "profile_visits",
                  "link_clicks", "clicks", "likes", "comments", "shares",
                  "engagement_rate", "follower_gains", "retweets", "replies",
                  "watch_time", "subscribers", "views", "saves", "follower_growth"
                ].filter(m => {
                  // Simple filter to show relevant metrics per provider
                  if (provider === "FACEBOOK") return ["impressions", "reach", "engagement", "video_views", "profile_visits", "link_clicks"].includes(m);
                  if (provider === "INSTAGRAM") return ["impressions", "reach", "engagement", "video_views", "profile_visits"].includes(m);
                  if (provider === "LINKEDIN") return ["impressions", "clicks", "likes", "comments", "shares", "engagement_rate", "follower_gains"].includes(m);
                  if (provider === "X") return ["impressions", "engagements", "retweets", "likes", "replies", "video_views"].includes(m);
                  if (provider === "TIKTOK") return ["views", "likes", "comments", "shares", "engagement_rate", "follower_growth"].includes(m);
                  if (provider === "YOUTUBE") return ["views", "watch_time", "subscribers", "engagement"].includes(m);
                  if (provider === "PINTEREST") return ["impressions", "saves", "clicks", "engagement_rate", "video_views"].includes(m);
                  return false;
                }).map(metric => (
                  <span key={metric} className="px-2 py-0.5 text-xs bg-slate-100 text-slate-600 rounded">
                    {METRIC_LABELS[metric] || metric}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
