"use client";

import { useState, useEffect } from "react";
import { ArrowLeft, Plus, Search, Filter, ChevronDown, FileText, Upload, Database, Globe, Zap, BarChart3, Settings, MoreHorizontal, Edit, Trash2, Eye, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";

const TYPE_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>> = {
  DOCUMENT: FileText,
  UPLOAD: Upload,
  CRM_RECORD: Database,
  WEBSITE_CONTENT: Globe,
  SEO_DATA: Zap,
  ANALYTICS_REPORT: BarChart3,
  CUSTOM: Settings,
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  PROCESSING: "bg-blue-50 text-blue-700",
  INDEXED: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-red-50 text-red-700",
  DELETED: "bg-slate-50 text-slate-700",
};

interface KnowledgeClientProps {
  workspaceId: string;
  canManage: boolean;
}

type KnowledgeSourceItem = Prisma.AIAgentKnowledgeSourceGetPayload<{ include: { agent: { select: { id: true; name: true } }; _count: { select: { documents: true; chunks: true } } } }>;

export default function KnowledgeClient({ workspaceId, canManage }: KnowledgeClientProps) {
  const [sources, setSources] = useState<KnowledgeSourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    type: "DOCUMENT",
    agentId: "",
    sourceConfig: {},
    chunkSize: 1000,
    chunkOverlap: 200,
    embeddingModel: "text-embedding-3-small",
    embeddingDimensions: 1536,
    topK: 5,
    similarityThreshold: 0.7,
    isShared: false,
  });

  const fetchSources = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
      });
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      
      const response = await fetch(`/api/v1/agents/knowledge?${params}`);
      const data = await response.json();
      if (response.ok) {
        setSources(data.data);
        setTotalPages(data.meta.totalPages);
        setTotal(data.meta.total);
      }
    } catch (err) {
      console.error("Failed to fetch knowledge sources:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSources();
  }, [page, typeFilter, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const response = await fetch("/api/v1/agents/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Failed to create");
      setShowCreateModal(false);
      setFormData({ name: "", description: "", type: "DOCUMENT", agentId: "", sourceConfig: {}, chunkSize: 1000, chunkOverlap: 200, embeddingModel: "text-embedding-3-small", embeddingDimensions: 1536, topK: 5, similarityThreshold: 0.7, isShared: false });
      fetchSources();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to create knowledge source");
    } finally {
      setCreating(false);
    }
  };

  const getStatusColor = (status: string) => STATUS_COLORS[status] || "bg-slate-50 text-slate-700";

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Knowledge Sources</h1>
          <p className="mt-1 text-sm text-slate-500">Manage knowledge sources for AI agents</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={fetchSources} disabled={loading} className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
          {canManage && (
            <button onClick={() => setShowCreateModal(true)} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition">
              <Plus size={16} /> New Source
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search knowledge sources..."
                className="w-64 pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              />
            </div>
            <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setPage(1); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none">
              <option value="">All Types</option>
              <option value="DOCUMENT">Document</option>
              <option value="UPLOAD">Upload</option>
              <option value="CRM_RECORD">CRM Record</option>
              <option value="WEBSITE_CONTENT">Website Content</option>
              <option value="SEO_DATA">SEO Data</option>
              <option value="ANALYTICS_REPORT">Analytics Report</option>
              <option value="CUSTOM">Custom</option>
            </select>
            <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none">
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PROCESSING">Processing</option>
              <option value="INDEXED">Indexed</option>
              <option value="FAILED">Failed</option>
              <option value="DELETED">Deleted</option>
            </select>
          </div>
          <div className="text-sm text-slate-500">Page {page} of {totalPages} ({total} total)</div>
        </div>
      </div>

      {/* Sources Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading knowledge sources...</div>
        ) : sources.length > 0 ? (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Source</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Type</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Agent</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Documents</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Chunks</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Last Indexed</th>
                <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500 pr-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sources.map((source) => {
                const Icon = TYPE_ICONS[source.type] || Settings;
                return (
                  <tr key={source.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Icon size={18} /></span>
                        <div>
                          <p className="font-medium text-slate-900">{source.name}</p>
                          <p className="text-xs text-slate-500 truncate max-w-xs">{source.description || "No description"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium text-indigo-700 bg-indigo-50">{source.type.replace(/_/g, " ")}</span>
                    </td>
                    <td className="px-5 py-4">
                      {source.agent ? (
                        <Link href={`/dashboard/agents/${source.agent.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{source.agent.name}</Link>
                      ) : (
                        <span className="text-slate-400">Not assigned</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(source.status)}`}>{source.status}</span>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-500">{source._count?.documents || 0}</td>
                    <td className="px-5 py-4 text-sm text-slate-500">{source._count?.chunks || 0}</td>
                    <td className="px-5 py-4 text-sm text-slate-500">{source.lastIndexedAt ? new Date(source.lastIndexedAt).toLocaleString() : "Never"}</td>
                    <td className="px-5 py-4 text-right pr-5">
                      <div className="flex items-center justify-end gap-2">
                        <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition" title="View"><Eye size={16} /></button>
                        {canManage && (
                          <>
                            <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition" title="Edit"><Edit size={16} /></button>
                            <button className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition" title="Delete"><Trash2 size={16} /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center">
            <p className="text-slate-500">No knowledge sources found</p>
            <p className="text-sm text-slate-400 mt-1">Create a knowledge source to get started</p>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-slate-900">Create Knowledge Source</h2>
              <button onClick={() => setShowCreateModal(false)} className="p-2 text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
                <input type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Type *</label>
                <select value={formData.type} onChange={e => setFormData({...formData, type: e.target.value})} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none">
                  <option value="DOCUMENT">Document</option>
                  <option value="UPLOAD">Upload</option>
                  <option value="CRM_RECORD">CRM Record</option>
                  <option value="WEBSITE_CONTENT">Website Content</option>
                  <option value="SEO_DATA">SEO Data</option>
                  <option value="ANALYTICS_REPORT">Analytics Report</option>
                  <option value="CUSTOM">Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Agent (Optional)</label>
                <input type="text" value={formData.agentId} onChange={e => setFormData({...formData, agentId: e.target.value})} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" placeholder="Agent ID to associate" />
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="isShared" checked={formData.isShared} onChange={e => setFormData({...formData, isShared: e.target.checked})} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                <label htmlFor="isShared" className="text-sm text-slate-700">Share with other agents</label>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={creating} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50">{creating ? "Creating..." : "Create Source"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
