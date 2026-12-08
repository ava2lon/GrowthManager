"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface PublishingTarget {
  id: string;
  provider: string;
  status: string;
  providerPostId: string | null;
  errorCode: string | null;
  publishedAt: string | null;
  createdAt: string;
  contentPost: {
    id: string;
    title: string | null;
    body: string;
    contentType: string;
    workflowStatus: string;
    brandId: string;
  };
  socialAccount: {
    id: string;
    accountName: string;
    provider: string;
    brandId: string;
  };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface PublishingResponse {
  data: PublishingTarget[];
  pagination: Pagination;
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-800",
  SCHEDULED: "bg-blue-100 text-blue-800",
  PUBLISHING: "bg-amber-100 text-amber-800",
  PROCESSING: "bg-amber-100 text-amber-800",
  PUBLISHED: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
  UNKNOWN: "bg-purple-100 text-purple-800",
  SKIPPED: "bg-slate-100 text-slate-600",
};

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

export default function SocialPublishingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [targets, setTargets] = useState<PublishingTarget[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    provider: searchParams.get("provider") || "",
    status: searchParams.get("status") || "",
    brandId: searchParams.get("brandId") || "",
    search: searchParams.get("search") || "",
    dateFrom: searchParams.get("dateFrom") || "",
    dateTo: searchParams.get("dateTo") || "",
    sortBy: searchParams.get("sortBy") || "createdAt",
    sortOrder: searchParams.get("sortOrder") || "desc",
  });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  const fetchTargets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pagination.page));
      params.set("limit", String(pagination.limit));
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });

      const response = await fetch(`/api/v1/social/posts?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch publishing targets");
      const result: PublishingResponse = await response.json();
      setTargets(result.data);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load publishing queue");
    } finally {
      setLoading(false);
    }
  }, [pagination.page, filters]);

  useEffect(() => {
    fetchTargets();
  }, [fetchTargets]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.set("page", "1");
    router.push(`/dashboard/social/publishing?${params.toString()}`, { scroll: false });
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, page }));
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(page));
    router.push(`/dashboard/social/publishing?${params.toString()}`, { scroll: false });
  };

  const handleRetry = async (targetId: string) => {
    try {
      const response = await fetch(`/api/v1/social/posts/${targetId}/retry`, { method: "POST" });
      if (response.ok) {
        fetchTargets();
      }
    } catch {
      // Handle error
    }
  };

  const handleCancel = async (targetId: string) => {
    try {
      const response = await fetch(`/api/v1/social/posts/${targetId}/cancel`, { method: "POST" });
      if (response.ok) {
        fetchTargets();
      }
    } catch {
      // Handle error
    }
  };

  const handleDelete = async (targetId: string, provider: string) => {
    if (!confirm("Are you sure you want to delete this published post? This action cannot be undone.")) return;
    try {
      const response = await fetch(`/api/v1/social/posts/${targetId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      if (response.ok) {
        fetchTargets();
      }
    } catch {
      // Handle error
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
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

  const getStatusActions = (target: PublishingTarget) => {
    const actions = [];
    if (target.status === "FAILED") {
      actions.push({ label: "Retry", onClick: () => handleRetry(target.id) });
    }
    if (target.status === "SCHEDULED" || target.status === "DRAFT") {
      actions.push({ label: "Cancel", onClick: () => handleCancel(target.id) });
    }
    if (target.status === "PUBLISHED") {
      actions.push({ label: "Delete", onClick: () => handleDelete(target.id, target.provider) });
    }
    return actions;
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border-b border-slate-200 bg-white">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Publishing Queue</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage and monitor scheduled and published content across all platforms
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Create New Post
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-4">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Search</label>
          <input
            type="text"
            value={filters.search}
            onChange={e => handleFilterChange("search", e.target.value)}
            placeholder="Search content, brand..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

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
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="PUBLISHING">Publishing</option>
            <option value="PROCESSING">Processing</option>
            <option value="PUBLISHED">Published</option>
            <option value="FAILED">Failed</option>
            <option value="UNKNOWN">Unknown</option>
          </select>
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Sort</label>
          <select
            value={filters.sortBy}
            onChange={e => handleFilterChange("sortBy", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="createdAt">Newest first</option>
            <option value="publishedAt">Recently published</option>
            <option value="updatedAt">Recently updated</option>
          </select>
        </div>
      </div>

      {/* Publishing Queue */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-64 text-red-600">
            <p>{error}</p>
          </div>
        ) : targets.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-500">
            <svg className="w-16 h-16 mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-lg">No publishing targets found</p>
            <p className="text-sm">Create a new post or adjust your filters</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {targets.map(target => (
              <div key={target.id} className="p-4 hover:bg-slate-50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-2xl">
                    {PROVIDER_ICONS[target.provider] || "📱"}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${PROVIDER_COLORS[target.provider]}`}>
                        {PROVIDER_ICONS[target.provider]} {getProviderLabel(target.provider)}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[target.status]}`}>
                        {target.status}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                        {target.contentPost.contentType}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                        {target.contentPost.workflowStatus}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-2 text-sm text-slate-600">
                      <span className="font-medium text-slate-900">@{target.socialAccount.accountName}</span>
                      <span className="text-slate-400">·</span>
                      <time>{formatDate(target.createdAt)}</time>
                      {target.publishedAt && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="text-green-600">Published {formatDate(target.publishedAt)}</span>
                        </>
                      )}
                    </div>

                    <p className="text-slate-700 line-clamp-2">{target.contentPost.body.slice(0, 200)}</p>

                    {target.errorCode && (
                      <p className="mt-2 text-sm text-red-600">Error: {target.errorCode}</p>
                    )}

                    {target.providerPostId && (
                      <p className="mt-2 text-sm text-slate-500 font-mono">Post ID: {target.providerPostId}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {getStatusActions(target).map((action, idx) => (
                      <button
                        key={idx}
                        onClick={action.onClick}
                        className="px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 flex items-center justify-between">
            <p className="text-sm text-slate-600">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => handlePageChange(pagination.page - 1)}
                disabled={pagination.page === 1}
                className="px-3 py-1 text-sm border border-slate-300 rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Previous
              </button>
              <button
                onClick={() => handlePageChange(pagination.page + 1)}
                disabled={pagination.page === pagination.totalPages}
                className="px-3 py-1 text-sm border border-slate-300 rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Post Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl max-h-[90vh] overflow-auto">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Create New Post</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Provider</label>
                <select
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select provider...</option>
                  <option value="FACEBOOK">Facebook</option>
                  <option value="INSTAGRAM">Instagram</option>
                  <option value="LINKEDIN">LinkedIn</option>
                  <option value="X">X</option>
                  <option value="TIKTOK">TikTok</option>
                  <option value="YOUTUBE">YouTube</option>
                  <option value="PINTEREST">Pinterest</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Connected Account</label>
                <select
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select account...</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Content</label>
                <textarea
                  rows={5}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Write your post content..."
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                  disabled={creating}
                >
                  {creating ? "Creating..." : "Save as Draft"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
