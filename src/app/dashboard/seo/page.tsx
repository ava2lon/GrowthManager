"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {DashboardShell} from "@/components/dashboard-shell";
import {Search, BarChart2, Globe, FileText, Target, Zap, ExternalLink, Settings} from "lucide-react";

interface SEOProject {
  id: string;
  name: string;
  description: string | null;
  status: string;
  propertyCount: number;
  keywordCount: number;
  auditCount: number;
  createdAt: string;
  updatedAt: string;
}

interface SEOProperty {
  id: string;
  name: string;
  domain: string;
  verificationStatus: string;
  isPrimary: boolean;
  counts: {
    pages: number;
    crawlJobs: number;
    audits: number;
    keywords: number;
    backlinks: number;
  };
}

interface SEOOverview {
  projects: SEOProject[];
  totalProperties: number;
  totalKeywords: number;
  totalAudits: number;
  verifiedProperties: number;
}

export default function SEODashboard() {
  const [overview, setOverview] = useState<SEOOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchOverview() {
      try {
        const response = await fetch("/api/dashboard/seo/overview");
        if (!response.ok) throw new Error("Failed to fetch SEO overview");
        const data = await response.json();
        setOverview(data.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    }
    fetchOverview();
  }, []);

  if (loading) {
    return (
      <DashboardShell title="SEO Management" description="Search visibility and technical SEO">
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="rounded-lg border bg-card p-6 animate-pulse">
                <div className="h-4 w-1/4 bg-muted rounded mb-2"></div>
                <div className="h-8 w-1/2 bg-muted rounded"></div>
              </div>
            ))}
          </div>
        </div>
      </DashboardShell>
    );
  }

  if (error) {
    return (
      <DashboardShell title="SEO Management" description="Search visibility and technical SEO">
        <div className="rounded-lg border bg-destructive/10 p-6 text-destructive">
          <p>Error loading dashboard: {error}</p>
        </div>
      </DashboardShell>
    );
  }

  const stats = [
    {label: "Projects", value: overview?.projects.length || 0, icon: BarChart2, href: "/dashboard/seo/sites", color: "text-blue-600"},
    {label: "Properties", value: overview?.totalProperties || 0, icon: Globe, href: "/dashboard/seo/sites", color: "text-green-600"},
    {label: "Keywords Tracked", value: overview?.totalKeywords || 0, icon: Target, href: "/dashboard/seo/keywords", color: "text-purple-600"},
    {label: "Audits Completed", value: overview?.totalAudits || 0, icon: FileText, href: "/dashboard/seo/audits", color: "text-orange-600"},
  ];

  return (
    <DashboardShell title="SEO Management" description="Search visibility and technical SEO">
      <div className="space-y-6">
        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <Link key={stat.label} href={stat.href} className="rounded-lg border bg-card p-6 hover:bg-accent/50 transition-colors">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                  <p className="text-3xl font-bold {stat.color}">{stat.value}</p>
                </div>
                <stat.icon className="h-8 w-8 text-muted-foreground/50" />
              </div>
            </Link>
          ))}
        </div>

        {/* Quick Actions */}
        <div className="rounded-lg border bg-card p-6">
          <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/dashboard/seo/sites/new" className="rounded-lg border p-4 hover:bg-accent/50 transition-colors text-center">
              <Globe className="h-8 w-8 mx-auto text-blue-600 mb-2" />
              <p className="font-medium">Add Website</p>
              <p className="text-sm text-muted-foreground">Connect a new property</p>
            </Link>
            <Link href="/dashboard/seo/audits/new" className="rounded-lg border p-4 hover:bg-accent/50 transition-colors text-center">
              <Search className="h-8 w-8 mx-auto text-green-600 mb-2" />
              <p className="font-medium">Run Audit</p>
              <p className="text-sm text-muted-foreground">Start technical SEO crawl</p>
            </Link>
            <Link href="/dashboard/seo/keywords/new" className="rounded-lg border p-4 hover:bg-accent/50 transition-colors text-center">
              <Target className="h-8 w-8 mx-auto text-purple-600 mb-2" />
              <p className="font-medium">Track Keywords</p>
              <p className="text-sm text-muted-foreground">Add keywords to monitor</p>
            </Link>
            <Link href="/dashboard/seo/integrations" className="rounded-lg border p-4 hover:bg-accent/50 transition-colors text-center">
              <Zap className="h-8 w-8 mx-auto text-orange-600 mb-2" />
              <p className="font-medium">Connect GSC</p>
              <p className="text-sm text-muted-foreground">Google Search Console</p>
            </Link>
          </div>
        </div>

        {/* Recent Projects */}
        {overview && overview.projects.length > 0 && (
          <div className="rounded-lg border bg-card">
            <div className="border-b p-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Recent Projects</h2>
              <Link href="/dashboard/seo/sites" className="text-sm text-primary hover:underline">View all</Link>
            </div>
            <div className="divide-y">
              {overview.projects.slice(0, 5).map((project) => (
                <Link key={project.id} href={`/dashboard/seo/sites/${project.id}`} className="p-4 flex items-center justify-between hover:bg-accent/50 transition-colors">
                  <div>
                    <p className="font-medium">{project.name}</p>
                    <p className="text-sm text-muted-foreground">{project.propertyCount} properties • {project.keywordCount} keywords</p>
                  </div>
                  <span className={`px-2 py-1 text-xs rounded-full ${
                    project.status === "ACTIVE" ? "bg-green-100 text-green-800" :
                    project.status === "PAUSED" ? "bg-yellow-100 text-yellow-800" :
                    "bg-gray-100 text-gray-800"
                  }`}>
                    {project.status}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Getting Started */}
        {overview && overview.projects.length === 0 && (
          <div className="rounded-lg border bg-card p-8 text-center">
            <Search className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h2 className="text-xl font-semibold mb-2">Get started with SEO</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Connect your websites, run technical audits, track keywords, and monitor search performance
              with Google Search Console integration.
            </p>
            <div className="flex gap-4 justify-center">
              <Link href="/dashboard/seo/sites/new" className="rounded-lg bg-primary px-6 py-3 text-primary-foreground hover:bg-primary/90">
                Add Your First Website
              </Link>
              <Link href="/dashboard/seo/integrations" className="rounded-lg border px-6 py-3 hover:bg-accent/50">
                Connect Search Console
              </Link>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
