"use client";

import { useState, useEffect } from "react";
import { ArrowLeft, Search, Filter, ChevronDown, Settings, Shield, Zap, Mail, Users, BarChart3, Globe, CreditCard, Database, Brain, Globe2 } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

const CATEGORY_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>> = {
  CRM: Users,
  EMAIL: Mail,
  SOCIAL: Globe,
  ANALYTICS: BarChart3,
  SEO: Globe2,
  N8N: Zap,
  BILLING: CreditCard,
  KNOWLEDGE: Database,
  MEMORY: Brain,
  WEB: Globe2,
  CUSTOM: Settings,
};

const CATEGORY_COLORS: Record<string, string> = {
  CRM: "bg-blue-50 text-blue-700 border-blue-200",
  EMAIL: "bg-green-50 text-green-700 border-green-200",
  SOCIAL: "bg-purple-50 text-purple-700 border-purple-200",
  ANALYTICS: "bg-indigo-50 text-indigo-700 border-indigo-200",
  SEO: "bg-emerald-50 text-emerald-700 border-emerald-200",
  N8N: "bg-orange-50 text-orange-700 border-orange-200",
  BILLING: "bg-amber-50 text-amber-700 border-amber-200",
  KNOWLEDGE: "bg-violet-50 text-violet-700 border-violet-200",
  MEMORY: "bg-pink-50 text-pink-700 border-pink-200",
  WEB: "bg-cyan-50 text-cyan-700 border-cyan-200",
  CUSTOM: "bg-slate-50 text-slate-700 border-slate-200",
};

const toolListItemSchema = z.object({
  name: z.string(),
  displayName: z.string(),
  description: z.string(),
  category: z.string(),
  requiresApproval: z.boolean(),
  sensitiveAction: z.boolean(),
  idempotent: z.boolean(),
});

const toolResponseSchema = z.object({
  data: z.object({
    builtIn: z.array(toolListItemSchema),
    workspace: z.array(toolListItemSchema),
  }),
});

type ToolListItem = z.infer<typeof toolListItemSchema>;

interface ToolsClientProps {
  workspaceId: string;
  canManage: boolean;
}

export default function ToolsClient({ workspaceId, canManage }: ToolsClientProps) {
  const [tools, setTools] = useState<{ builtIn: ToolListItem[]; workspace: ToolListItem[] }>({ builtIn: [], workspace: [] });
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchTools = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/agents/tools");
      const parsed = toolResponseSchema.safeParse(await response.json());
      if (response.ok && parsed.success) {
        setTools(parsed.data.data);
      }
    } catch (err) {
      console.error("Failed to fetch tools:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTools();
  }, []);

  const allTools = [...tools.builtIn, ...tools.workspace];
  const filteredTools = allTools.filter((tool) => {
    if (categoryFilter && tool.category !== categoryFilter) return false;
    if (searchQuery && !tool.name.toLowerCase().includes(searchQuery.toLowerCase()) && 
        !tool.displayName.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !tool.description.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const categories = [...new Set(allTools.map((t) => t.category))].sort();

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard/agents" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Tool Registry</h1>
          <p className="mt-1 text-sm text-slate-500">Browse and manage available tools for AI agents</p>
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
                placeholder="Search tools..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-64 pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none"
            >
              <option value="">All Categories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <div className="text-sm text-slate-500">
            {filteredTools.length} of {allTools.length} tools
          </div>
        </div>
      </div>

      {/* Tools Grid */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">Loading tools...</div>
        ) : filteredTools.length > 0 ? (
          <div className="p-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredTools.map((tool) => {
                const Icon = CATEGORY_ICONS[tool.category] || Settings;
                const colorClass = CATEGORY_COLORS[tool.category] || CATEGORY_COLORS.CUSTOM;
                
                return (
                  <div key={tool.name} className="rounded-xl border border-slate-200 p-4 hover:border-indigo-300 hover:shadow-md transition-all">
                    <div className="flex items-start gap-3">
                      <span className={`flex-shrink-0 rounded-lg p-2 ${colorClass}`}>
                        <Icon size={20} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-slate-900 truncate">{tool.displayName}</h3>
                          <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${colorClass}`}>
                            {tool.category}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-500 line-clamp-2">{tool.description}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {tool.requiresApproval && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Approval Required</span>
                          )}
                          {tool.sensitiveAction && (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Sensitive</span>
                          )}
                          {tool.idempotent && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Idempotent</span>
                          )}
                        </div>
                        <div className="mt-2 text-xs text-slate-400 font-mono">{tool.name}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-8 text-center">
            <p className="text-slate-500">No tools found</p>
            <p className="text-sm text-slate-400 mt-1">Try adjusting your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
