"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";

interface InboxItem {
  id: string;
  type: string;
  status: string;
  direction: string;
  content: string;
  contentPreview: string;
  providerItemId: string;
  providerConversationId: string | null;
  providerParentItemId: string | null;
  providerPostId: string | null;
  providerAuthorId: string | null;
  providerAuthorName: string | null;
  providerAuthorHandle: string | null;
  providerAuthorImage: string | null;
  providerCreatedAt: string;
  providerUpdatedAt: string | null;
  mediaUrls: string[];
  socialAccount: {
    id: string;
    accountName: string;
    provider: string;
    metadata: Record<string, unknown>;
  };
  assignedToUser: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
  assignedByUser: {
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
  replies: Array<{
    id: string;
    content: string;
    mediaAssetIds: string[];
    providerReplyId: string | null;
    status: string;
    errorCode: string | null;
    createdByUser: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
    createdAt: string;
  }>;
  moderationActions: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    providerActionId: string | null;
    status: string;
    errorCode: string | null;
    actorUser: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
    performedAt: string;
  }>;
  notes: Array<{
    id: string;
    content: string;
    isInternal: boolean;
    createdByUser: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    previousValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    actorUser: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
    createdAt: string;
  }>;
}

interface Conversation {
  id: string;
  status: string;
  subject: string | null;
  participantCount: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  socialAccount: {
    id: string;
    accountName: string;
    provider: string;
    metadata: Record<string, unknown>;
  };
  assignedToUser: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
  items: InboxItem[];
  notes: Array<{
    id: string;
    content: string;
    isInternal: boolean;
    createdByUser: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    previousValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    actorUser: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
    createdAt: string;
  }>;
}

const STATUS_COLORS: Record<string, string> = {
  UNREAD: "bg-blue-100 text-blue-800",
  READ: "bg-green-100 text-green-800",
  OPEN: "bg-amber-100 text-amber-800",
  RESOLVED: "bg-purple-100 text-purple-800",
  ARCHIVED: "bg-slate-100 text-slate-600",
  OPEN_CONV: "bg-blue-100 text-blue-800",
  PENDING: "bg-amber-100 text-amber-800",
  RESOLVED_CONV: "bg-purple-100 text-purple-800",
  ARCHIVED_CONV: "bg-slate-100 text-slate-600",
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

const CONV_STATUS_MAP: Record<string, string> = {
  OPEN: "OPEN_CONV",
  PENDING: "PENDING",
  RESOLVED: "RESOLVED_CONV",
  ARCHIVED: "ARCHIVED_CONV",
};

export default function ConversationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const conversationId = params.conversationId as string;

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"messages" | "notes" | "audit">("messages");
  const [replyContent, setReplyContent] = useState("");
  const [replyMedia, setReplyMedia] = useState<string[]>([]);
  const [sendingReply, setSendingReply] = useState(false);
  const [noteContent, setNoteContent] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const fetchConversation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/social/conversations/${conversationId}`);
      if (!response.ok) throw new Error("Failed to fetch conversation");
      const result = await response.json();
      setConversation(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load conversation");
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    fetchConversation();
  }, [fetchConversation]);

  const handleStatusChange = async (itemId: string, newStatus: string) => {
    try {
      const response = await fetch(`/api/v1/social/inbox/${itemId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.ok) {
        setConversation(prev => prev ? {
          ...prev,
          items: prev.items.map(item =>
            item.id === itemId ? { ...item, status: newStatus } : item
          )
        } : null);
      }
    } catch {
      // Handle error
    }
  };

  const handleConversationStatusChange = async (newStatus: string) => {
    try {
      const response = await fetch(`/api/v1/social/conversations/${conversationId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.ok && conversation) {
        setConversation({ ...conversation, status: newStatus });
      }
    } catch {
      // Handle error
    }
  };

  const handleSendReply = async () => {
    if (!replyContent.trim() || !selectedItemId || sendingReply) return;
    setSendingReply(true);
    try {
      const response = await fetch(`/api/v1/social/inbox/${selectedItemId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: replyContent, mediaAssetIds: replyMedia }),
      });
      if (response.ok) {
        const result = await response.json();
        setConversation(prev => prev ? {
          ...prev,
          items: prev.items.map(item =>
            item.id === selectedItemId
              ? { ...item, replies: [...item.replies, result.data] }
              : item
          )
        } : null);
        setReplyContent("");
        setReplyMedia([]);
      }
    } catch {
      // Handle error
    } finally {
      setSendingReply(false);
    }
  };

  const handleAddNote = async () => {
    if (!noteContent.trim() || addingNote) return;
    setAddingNote(true);
    try {
      const response = await fetch(`/api/v1/social/conversations/${conversationId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: noteContent, isInternal: true }),
      });
      if (response.ok) {
        const result = await response.json();
        setConversation(prev => prev ? {
          ...prev,
          notes: [result.data, ...prev.notes]
        } : null);
        setNoteContent("");
      }
    } catch {
      // Handle error
    } finally {
      setAddingNote(false);
    }
  };

  const handleAddItemNote = async (itemId: string, content: string) => {
    try {
      const response = await fetch(`/api/v1/social/inbox/${itemId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, isInternal: true }),
      });
      if (response.ok) {
        const result = await response.json();
        setConversation(prev => prev ? {
          ...prev,
          items: prev.items.map(item =>
            item.id === itemId
              ? { ...item, notes: [result.data, ...item.notes] }
              : item
          )
        } : null);
      }
    } catch {
      // Handle error
    }
  };

  const handleModerationAction = async (itemId: string, action: string, targetType: string, targetId: string) => {
    if (!conversation) return;
    try {
      const response = await fetch(`/api/v1/social/inbox/${itemId}/moderate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          socialAccountId: conversation.socialAccount.id,
          action,
          targetType,
          targetId,
        }),
      });
      if (response.ok) {
        const result = await response.json();
        setConversation(prev => prev ? {
          ...prev,
          items: prev.items.map(item =>
            item.id === itemId
              ? { ...item, moderationActions: [result.data, ...item.moderationActions] }
              : item
          )
        } : null);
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

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center text-red-600">
        <p>{error}</p>
      </div>
    );
  }

  if (!conversation) {
    return (
      <div className="h-full flex items-center justify-center text-slate-500">
        <p>Conversation not found</p>
      </div>
    );
  }

  // Flatten all items from all conversation items for timeline view
  const allItems = conversation.items.flatMap(item => [
    { ...item, isParent: true },
    ...item.replies.map(reply => ({ ...reply, isReply: true, parentItemId: item.id }))
  ]).sort((a, b) => {
    const dateA = "createdAt" in a ? a.createdAt : a.providerCreatedAt;
    const dateB = "createdAt" in b ? b.createdAt : b.providerCreatedAt;
    return new Date(dateA).getTime() - new Date(dateB).getTime();
  });

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
            aria-label="Back to inbox"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {conversation.subject || `Conversation ${conversation.id.slice(0, 8)}`}
            </h1>
            <div className="flex items-center gap-2 mt-1 text-sm text-slate-500">
              <span className={`px-2 py-0.5 rounded text-xs font-medium ${PROVIDER_COLORS[conversation.socialAccount.provider]}`}>
                {getProviderLabel(conversation.socialAccount.provider)}
              </span>
              <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[CONV_STATUS_MAP[conversation.status] || conversation.status]}`}>
                {conversation.status}
              </span>
              <span>@{conversation.socialAccount.accountName}</span>
              {conversation.unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                  {conversation.unreadCount} unread
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={conversation.status}
            onChange={e => handleConversationStatusChange(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="OPEN">Open</option>
            <option value="PENDING">Pending</option>
            <option value="RESOLVED">Resolved</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 bg-white">
        <nav className="flex gap-4 p-4" aria-label="Conversation tabs">
          <button
            onClick={() => setActiveTab("messages")}
            className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === "messages"
                ? "bg-blue-50 text-blue-700 border-b-2 border-blue-500"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Messages ({conversation.items.reduce((sum, item) => sum + 1 + item.replies.length, 0)})
          </button>
          <button
            onClick={() => setActiveTab("notes")}
            className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === "notes"
                ? "bg-blue-50 text-blue-700 border-b-2 border-blue-500"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Notes ({conversation.notes.length})
          </button>
          <button
            onClick={() => setActiveTab("audit")}
            className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === "audit"
                ? "bg-blue-50 text-blue-700 border-b-2 border-blue-500"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Audit Log ({conversation.auditLogs.length})
          </button>
        </nav>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {activeTab === "messages" && (
          <div className="p-4 space-y-4">
            {conversation.items.map(item => (
              <div key={item.id} className="space-y-3">
                {/* Parent Item */}
                <div className={`p-4 rounded-xl border ${
                  item.status === "UNREAD" ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-white"
                }`}>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                      {item.providerAuthorImage ? (
                        <img src={item.providerAuthorImage} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-lg">{TYPE_ICONS[item.type] || "💬"}</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="font-medium text-slate-900">{item.providerAuthorName || "Unknown"}</span>
                        {item.providerAuthorHandle && <span className="text-slate-500">@{item.providerAuthorHandle}</span>}
                        <span className="text-slate-400">·</span>
                        <time className="text-sm text-slate-500">{formatDate(item.providerCreatedAt)}</time>
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status]}`}>
                          {item.status}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${PROVIDER_COLORS[item.socialAccount.provider]}`}>
                          {getProviderLabel(item.socialAccount.provider)}
                        </span>
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap">{item.content}</p>
                      {item.mediaUrls.length > 0 && (
                        <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
                          {item.mediaUrls.map((url, idx) => (
                            <img key={idx} src={url} alt="" className="w-20 h-20 rounded-lg object-cover" />
                          ))}
                        </div>
                      )}
                      <div className="mt-3 flex items-center gap-4">
                        <button
                          onClick={() => setSelectedItemId(item.id)}
                          className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                        >
                          Reply
                        </button>
                        <button
                          onClick={() => handleStatusChange(item.id, item.status === "UNREAD" ? "READ" : "OPEN")}
                          className="text-sm text-slate-600 hover:text-slate-700 font-medium"
                        >
                          {item.status === "UNREAD" ? "Mark read" : "Mark open"}
                        </button>
                        <button
                          onClick={() => handleStatusChange(item.id, "RESOLVED")}
                          className="text-sm text-purple-600 hover:text-purple-700 font-medium"
                        >
                          Resolve
                        </button>
                        <select
                          onChange={e => handleModerationAction(item.id, e.target.value, "comment", item.providerItemId)}
                          className="text-sm border border-slate-300 rounded px-2 py-1 bg-white"
                          defaultValue=""
                        >
                          <option value="">Moderate...</option>
                          <option value="HIDE">Hide</option>
                          <option value="DELETE">Delete</option>
                          <option value="BLOCK_USER">Block user</option>
                          <option value="REPORT">Report</option>
                          <option value="MARK_SPAM">Mark spam</option>
                          <option value="LIKE">Like</option>
                          <option value="UNLIKE">Unlike</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Replies */}
                {item.replies.length > 0 && (
                  <div className="ml-10 space-y-2 border-l-2 border-slate-200 pl-4">
                    {item.replies.map(reply => (
                      <div key={reply.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="flex gap-2 mb-1">
                          <span className="text-sm font-medium text-slate-900">{reply.createdByUser.name || "You"}</span>
                          <span className="text-sm text-slate-500">{formatDate(reply.createdAt)}</span>
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${reply.status === "PUBLISHED" ? "bg-green-100 text-green-800" : reply.status === "FAILED" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                            {reply.status}
                          </span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap">{reply.content}</p>
                        {reply.errorCode && (
                          <p className="text-sm text-red-600 mt-1">Error: {reply.errorCode}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Reply Form */}
                {selectedItemId === item.id && (
                  <div className="ml-10 mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <textarea
                      value={replyContent}
                      onChange={e => setReplyContent(e.target.value)}
                      placeholder="Write a reply..."
                      rows={3}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={handleSendReply}
                        disabled={sendingReply || !replyContent.trim()}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {sendingReply ? "Sending..." : "Send Reply"}
                      </button>
                      <button
                        onClick={() => { setSelectedItemId(null); setReplyContent(""); }}
                        className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Item Notes */}
                {item.notes.length > 0 && (
                  <div className="ml-10 mt-2 space-y-2">
                    {item.notes.map(note => (
                      <div key={note.id} className="p-3 bg-purple-50 border border-purple-100 rounded-lg">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium text-purple-800">📝 Internal Note</span>
                          <span className="text-xs text-purple-600">{note.createdByUser.name || "Unknown"}</span>
                          <span className="text-xs text-purple-500">{formatDate(note.createdAt)}</span>
                        </div>
                        <p className="text-sm text-purple-700">{note.content}</p>
                      </div>
                    ))}
                    <details className="group">
                      <summary className="text-sm text-purple-600 hover:text-purple-700 font-medium cursor-pointer flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Add note
                      </summary>
                      <div className="mt-2 p-3 bg-white border border-purple-100 rounded-lg">
                        <textarea
                          value={noteContent}
                          onChange={e => setNoteContent(e.target.value)}
                          placeholder="Add internal note..."
                          rows={2}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                        <button
                          onClick={() => { handleAddItemNote(item.id, noteContent); setNoteContent(""); }}
                          className="mt-2 px-3 py-1.5 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700"
                        >
                          Add Note
                        </button>
                      </div>
                    </details>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === "notes" && (
          <div className="p-4 space-y-4">
            {/* Add Note Form */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <h3 className="font-medium text-slate-900 mb-2">Add Internal Note</h3>
              <textarea
                value={noteContent}
                onChange={e => setNoteContent(e.target.value)}
                placeholder="Add a note for your team..."
                rows={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2"
              />
              <button
                onClick={handleAddNote}
                disabled={addingNote || !noteContent.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {addingNote ? "Adding..." : "Add Note"}
              </button>
            </div>

            {/* Notes List */}
            {conversation.notes.length === 0 ? (
              <div className="text-center py-12 text-slate-500">
                <svg className="w-12 h-12 mx-auto mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                <p>No notes yet. Add your first internal note above.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {conversation.notes.map(note => (
                  <div key={note.id} className="p-4 bg-white border border-slate-200 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-sm font-medium text-purple-800">📝 Internal Note</span>
                      <span className="text-sm text-slate-500">{note.createdByUser.name || "Unknown"}</span>
                      <span className="text-sm text-slate-400">·</span>
                      <time className="text-sm text-slate-500">{formatDate(note.createdAt)}</time>
                    </div>
                    <p className="text-slate-700">{note.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "audit" && (
          <div className="p-4 space-y-3">
            {conversation.auditLogs.length === 0 ? (
              <div className="text-center py-12 text-slate-500">
                <p>No audit logs for this conversation.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {conversation.auditLogs.map(log => (
                  <div key={log.id} className="p-4 bg-white border border-slate-200 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-sm font-medium text-slate-900">{log.action.replace(/_/g, " ")}</span>
                      <span className="text-sm text-slate-500">{log.actorUser.name || "System"}</span>
                      <span className="text-sm text-slate-400">·</span>
                      <time className="text-sm text-slate-500">{formatDate(log.createdAt)}</time>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-slate-500">Previous:</span>
                        <pre className="mt-1 text-slate-700 bg-slate-50 p-2 rounded text-xs overflow-auto max-h-32">
                          {JSON.stringify(log.previousValue, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <span className="text-slate-500">New:</span>
                        <pre className="mt-1 text-slate-700 bg-slate-50 p-2 rounded text-xs overflow-auto max-h-32">
                          {JSON.stringify(log.newValue, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
