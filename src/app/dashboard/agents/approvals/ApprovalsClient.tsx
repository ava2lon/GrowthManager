"use client";

import { useState, useEffect } from "react";
import { ArrowLeft, Filter, Search, ChevronDown, Eye, CheckCircle, XCircle, AlertTriangle, Clock, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";

interface ApprovalsClientProps {
  workspaceId: string;
  userId: string;
  userRole: string;
  canManage: boolean;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-red-50 text-red-700",
  EXPIRED: "bg-slate-50 text-slate-700",
  CANCELLED: "bg-slate-50 text-slate-700",
};

type ApprovalItem = Prisma.AIAgentApprovalGetPayload<{ include: { agent: { select: { id: true; name: true } }; execution: { select: { id: true; input: true; status: true } }; step: { select: { id: true; stepNumber: true; name: true } } } }>;

export default function ApprovalsClient({ workspaceId, userId, userRole, canManage }: ApprovalsClientProps) {
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [deciding, setDeciding] = useState<string | null>(null);

  const fetchApprovals = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
      });
      if (statusFilter) params.set("status", statusFilter);
      
      const response = await fetch(`/api/v1/agents/approvals?${params}`);
      const data = await response.json();
      if (response.ok) {
        setApprovals(data.data);
        setTotalPages(data.meta.totalPages);
        setTotal(data.meta.total);
      }
    } catch (err) {
      console.error("Failed to fetch approvals:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApprovals();
  }, [page, statusFilter]);

  const handleDecision = async (approvalId: string, decision: "APPROVED" | "REJECTED") => {
    setDeciding(approvalId);
    try {
      const response = await fetch(`/api/v1/agents/approvals/${approvalId}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Failed to decide");
      fetchApprovals();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to process decision");
    } finally {
      setDeciding(null);
    }
  };

  const isAssigned = (approval: ApprovalItem) => {
    return approval.assignedTo.includes(userId) || 
           approval.assignedRoles.includes(userRole) || 
           userRole === "OWNER" || 
           userRole === "ADMIN";
  };

  const getStatusColor = (status: string) => STATUS_COLORS[status] || "bg-slate-50 text-slate-700";

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Agent Approvals</h1>
          <p className="mt-1 text-sm text-slate-500">Review and decide on pending agent action approvals</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={fetchApprovals} disabled={loading} className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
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
                placeholder="Search approvals..."
                className="w-64 pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="EXPIRED">Expired</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>Page {page} of {totalPages} ({total} total)</span>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50"><ChevronDown size={16} className="rotate-180" /></button>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="p-2 text-slate-400 hover:text-slate-600 disabled:opacity-50"><ChevronDown size={16} /></button>
          </div>
        </div>
      </div>

      {/* Approvals Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading approvals...</div>
        ) : approvals.length > 0 ? (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Approval</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Agent</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Action</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Status</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Requested</th>
                <th className="px-5 py-3 text-left text-xs font-bold tracking-widest uppercase text-slate-500">Expires</th>
                <th className="px-5 py-3 text-right text-xs font-bold tracking-widest uppercase text-slate-500 pr-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {approvals.map((approval) => {
                const assigned = isAssigned(approval);
                const canDecide = approval.status === "PENDING" && assigned && !approval.expiresAt || (approval.expiresAt && new Date(approval.expiresAt) > new Date());
                
                return (
                  <tr key={approval.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <p className="font-mono text-sm text-slate-900">{approval.id.slice(0, 12)}...</p>
                      <p className="text-xs text-slate-500 truncate max-w-xs">{approval.title}</p>
                    </td>
                    <td className="px-5 py-4">
                      <Link href={`/dashboard/agents/${approval.agent.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{approval.agent.name}</Link>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">{approval.actionType}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(approval.status)}`}>
                        {approval.status === "PENDING" && <Clock size={12} className="animate-pulse" />}
                        {approval.status === "APPROVED" && <CheckCircle size={12} />}
                        {approval.status === "REJECTED" && <XCircle size={12} />}
                        {approval.status === "EXPIRED" && <AlertTriangle size={12} />}
                        {approval.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-500">{new Date(approval.createdAt).toLocaleString()}</td>
                    <td className="px-5 py-4 text-sm text-slate-500">{approval.expiresAt ? new Date(approval.expiresAt).toLocaleString() : "Never"}</td>
                    <td className="px-5 py-4 text-right pr-5">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/dashboard/agents/approvals/${approval.id}`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">View</Link>
                        {canDecide && (
                          <>
                            <button
                              onClick={() => handleDecision(approval.id, "APPROVED")}
                              disabled={deciding === approval.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                            >
                              <CheckCircle size={12} /> Approve
                            </button>
                            <button
                              onClick={() => handleDecision(approval.id, "REJECTED")}
                              disabled={deciding === approval.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition"
                            >
                              <XCircle size={12} /> Reject
                            </button>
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
            <p className="text-slate-500">No approvals found</p>
            <p className="text-sm text-slate-400 mt-1">Agent approval requests will appear here</p>
          </div>
        )}
      </div>
    </div>
  );
}
