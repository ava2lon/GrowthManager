"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

interface InboxItem {
  id: string;
  type: string;
  status: string;
  direction: string;
  content: string;
  contentPreview: string;
  providerItemId: string;
  providerConversationId: string | null;
  providerAuthorName: string | null;
  providerAuthorHandle: string | null;
  providerAuthorImage: string | null;
  providerCreatedAt: string;
  mediaUrls: string[];
  socialAccount: {
    id: string;
    accountName: string;
    provider: string;
  };
  assignedToUser: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
  conversation: {
    id: string;
    subject: string | null;
    status: string;
  } | null;
  _count: {
    replies: number;
    notes: number;
    moderationActions: number;
  };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface InboxResponse {
  data: InboxItem[];
  pagination: Pagination;
}

interface UnreadCounts {
  totalUnread: number;
  byProvider: Record<string, number>;
  byAccount: Record<string, number>;
}

const STATUS_COLORS: Record<string, string> = {
  UNREAD: "bg-blue-100 text-blue-800",
  READ: "bg-green-100 text-green-800",
  OPEN: "bg-amber-100 text-amber-800",
  RESOLVED: "bg-purple-100 text-purple-800",
  ARCHIVED: "bg-slate-100 text-slate-600",
};

const TYPE_ICONS: Record<string, string> = {
  COMMENT: "💬",
  MENTION: "@",
  MESSAGE: "✉️",
  REACTION: "❤️",
  REVIEW: "⭐",
  STORY_REPLY: "📖",
  LIVE_CHAT: "📺",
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

export default function SocialInboxPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<InboxItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [unreadCounts, setUnreadCounts] = useState<UnreadCounts>({ totalUnread: 0, byProvider: {}, byAccount: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    provider: searchParams.get("provider") || "",
    status: searchParams.get("status") || "",
    type: searchParams.get("type") || "",
    assignedToUserId: searchParams.get("assignedToUserId") || "",
    search: searchParams.get("search") || "",
    dateFrom: searchParams.get("dateFrom") || "",
    dateTo: searchParams.get("dateTo") || "",
    sortBy: searchParams.get("sortBy") || "providerCreatedAt",
    sortOrder: searchParams.get("sortOrder") || "desc",
  });

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pagination.page));
      params.set("limit", String(pagination.limit));
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });

      const response = await fetch(`/api/v1/social/inbox?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch inbox items");
      const result: InboxResponse = await response.json();
      setItems(result.data);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inbox");
    } finally {
      setLoading(false);
    }
  }, [pagination.page, filters]);

  const fetchUnreadCounts = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/social/inbox/unread");
      if (response.ok) {
        const result = await response.json();
        setUnreadCounts(result.data);
      }
    } catch {
      // Ignore unread count errors
    }
  }, []);

  useEffect(() => {
    fetchItems();
    fetchUnreadCounts();
  }, [fetchItems, fetchUnreadCounts]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
    // Update URL
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.set("page", "1");
    router.push(`/dashboard/social/inbox?${params.toString()}`, { scroll: false });
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, page }));
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(page));
    router.push(`/dashboard/social/inbox?${params.toString()}`, { scroll: false });
  };

  const handleStatusChange = async (itemId: string, newStatus: string) => {
    try {
      const response = await fetch(`/api/v1/social/inbox/${itemId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.ok) {
        setItems(prev => prev.map(item => 
          item.id === itemId ? { ...item, status: newStatus } : item
        ));
        fetchUnreadCounts();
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

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border-b border-slate-200 bg-white">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Unified Social Inbox</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage comments, mentions, messages, and engagement across all connected accounts
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-sm font-medium">
            {unreadCounts.totalUnread} unread
          </span>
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
            placeholder="Search content, author, handle..."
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
            <option value="UNREAD">Unread</option>
            <option value="READ">Read</option>
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
          <select
            value={filters.type}
            onChange={e => handleFilterChange("type", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="">All types</option>
            <option value="COMMENT">Comment</option>
            <option value="MENTION">Mention</option>
            <option value="MESSAGE">Message</option>
            <option value="REACTION">Reaction</option>
            <option value="REVIEW">Review</option>
            <option value="STORY_REPLY">Story Reply</option>
            <option value="LIVE_CHAT">Live Chat</option>
          </select>
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Sort</label>
          <select
            value={filters.sortBy}
            onChange={e => handleFilterChange("sortBy", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="providerCreatedAt">Newest first</option>
            <option value="ingestedAt">Recently ingested</option>
            <option value="updatedAt">Recently updated</option>
          </select>
        </div>

        <div className="min-w-[100px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Order</label>
          <select
            value={filters.sortOrder}
            onChange={e => handleFilterChange("sortOrder", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>
      </div>

      {/* Inbox List */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-64 text-red-600">
            <p>{error}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-500">
            <svg className="w-16 h-16 mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <p className="text-lg">No inbox items found</p>
            <p className="text-sm">Adjust your filters or wait for new interactions</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {items.map(item => (
              <Link
                key={item.id}
                href={`/dashboard/social/inbox/${item.conversation?.id || item.id}`}
                className={`block p-4 hover:bg-slate-50 transition-colors ${
                  item.status === "UNREAD" ? "bg-blue-50 border-l-4 border-blue-500" : ""
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  {/* Avatar */}
                  <div className="flex-shrink-0 w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                    {item.providerAuthorImage ? (
                      <img src={item.providerAuthorImage} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xl">{TYPE_ICONS[item.type] || "💬"}</span>
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-start gap-2 mb-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${PROVIDER_COLORS[item.socialAccount.provider]}`}>
                        {getProviderLabel(item.socialAccount.provider)}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status]}`}>
                        {item.status}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                        {TYPE_ICONS[item.type] || ""} {item.type}
                      </span>
                      {item.direction === "OUTBOUND" && (
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                          Outbound
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 mb-2 text-sm text-slate-600">
                      <span className="font-medium text-slate-900">{item.providerAuthorName || "Unknown"}</span>
                      {item.providerAuthorHandle && (
                        <span>@{item.providerAuthorHandle}</span>
                      )}
                      <span className="text-slate-400">·</span>
                      <time>{formatDate(item.providerCreatedAt)}</time>
                      {item.socialAccount.accountName && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">via @{item.socialAccount.accountName}</span>
                        </>
                      )}
                    </div>

                    <p className="text-slate-700 line-clamp-2">{item.contentPreview || item.content.slice(0, 200)}</p>

                    {item.mediaUrls.length > 0 && (
                      <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
                        {item.mediaUrls.slice(0, 4).map((url, idx) => (
                          <img key={idx} src={url} alt="" className="w-16 h-16 rounded-lg object-cover" />
                        ))}
                        {item.mediaUrls.length > 4 && (
                          <div className="w-16 h-16 rounded-lg bg-slate-100 flex items-center justify-center text-sm text-slate-500">
                            +{item.mediaUrls.length - 4}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                      {item._count.replies > 0 && (
                        <span className="flex items-center gap-1">💬 {item._count.replies} replies</span>
                      )}
                      {item._count.notes > 0 && (
                        <span className="flex items-center gap-1">📝 {item._count.notes} notes</span>
                      )}
                      {item._count.moderationActions > 0 && (
                        <span className="flex items-center gap-1">⚡ {item._count.moderationActions} actions</span>
                      )}
                      {item.assignedToUser && (
                        <span className="flex items-center gap-1">
                          <img src={item.assignedToUser.image || ""} alt="" className="w-4 h-4 rounded-full" />
                          Assigned to {item.assignedToUser.name || item.assignedToUser.email}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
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
    </div>
  );
}
