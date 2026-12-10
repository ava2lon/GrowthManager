"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import {DashboardShell} from "@/components/dashboard-shell";
import {ArrowLeft, Globe, CheckCircle, AlertCircle, Loader2} from "lucide-react";
import Link from "next/link";

interface SEOProject {
  id: string;
  name: string;
}

interface Website {
  id: string;
  name: string;
  domain: string;
}

export default function NewSEOSitePage() {
  const router = useRouter();
  const [projects, setProjects] = useState<SEOProject[]>([]);
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    projectId: "",
    websiteId: "",
    type: "WEBSITE",
    name: "",
    domain: "",
    preferredProtocol: "https",
    preferredDomain: "",
    subdomain: "",
    pathPrefix: "",
    crawlSettings: {
      maxPages: 1000,
      maxDepth: 10,
      respectRobotsTxt: true,
      crawlDelayMs: 1000,
      userAgent: "GrowthManagerBot/1.0",
      allowSubdomains: false,
      allowExternalLinks: false,
      sitemapUrls: [] as string[],
      startUrls: [] as string[],
    },
  });

  useEffect(() => {
    async function fetchData() {
      try {
        const [projectsRes, websitesRes] = await Promise.all([
          fetch("/api/dashboard/seo/projects"),
          fetch("/api/dashboard/websites"),
        ]);
        const projectsData = await projectsRes.json();
        const websitesData = await websitesRes.json();
        setProjects(projectsData.data || []);
        setWebsites(websitesData.data || []);
      } catch {
        setError("Failed to load data");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/seo/properties", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create property");
      }

      const data = await response.json();
      router.push(`/dashboard/seo/sites/${data.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create property");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <DashboardShell title="Add SEO Property" description="Connect a new website or property">
        <div className="animate-pulse space-y-6 max-w-2xl">
          <div className="rounded-lg border bg-card p-6">
            <div className="h-4 w-1/4 bg-muted rounded mb-4"></div>
            <div className="space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Add SEO Property" description="Connect a new website or property for SEO tracking">
      <div className="max-w-2xl">
        <div className="mb-6 flex items-center gap-4">
          <Link href="/dashboard/seo/sites" className="p-2 hover:bg-accent rounded-lg">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Add Property</h1>
            <p className="text-muted-foreground">Configure a new website or property for SEO monitoring</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="rounded-lg border bg-destructive/10 p-4 text-destructive flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-lg border bg-card p-6 space-y-6">
            <h2 className="text-lg font-semibold">Basic Information</h2>

            <div className="space-y-4">
              <div>
                <label htmlFor="projectId" className="block text-sm font-medium mb-1">Project *</label>
                <select
                  id="projectId"
                  value={formData.projectId}
                  onChange={(e) => setFormData({...formData, projectId: e.target.value})}
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  required
                >
                  <option value="">Select a project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="name" className="block text-sm font-medium mb-1">Property Name *</label>
                <input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="My Website"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  required
                />
              </div>

              <div>
                <label htmlFor="domain" className="block text-sm font-medium mb-1">Domain *</label>
                <input
                  id="domain"
                  type="text"
                  value={formData.domain}
                  onChange={(e) => setFormData({...formData, domain: e.target.value})}
                  placeholder="example.com"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  required
                />
                <p className="text-sm text-muted-foreground mt-1">Root domain without protocol (e.g., example.com)</p>
              </div>

              <div>
                <label htmlFor="websiteId" className="block text-sm font-medium mb-1">Link to Existing Website (Optional)</label>
                <select
                  id="websiteId"
                  value={formData.websiteId}
                  onChange={(e) => setFormData({...formData, websiteId: e.target.value})}
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Don't link to existing website</option>
                  {websites.map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.domain})</option>
                  ))}
                </select>
                <p className="text-sm text-muted-foreground mt-1">Connect to an existing GrowthManager website for unified tracking</p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6 space-y-6">
            <h2 className="text-lg font-semibold">Domain Configuration</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="preferredProtocol" className="block text-sm font-medium mb-1">Preferred Protocol</label>
                <select
                  id="preferredProtocol"
                  value={formData.preferredProtocol}
                  onChange={(e) => setFormData({...formData, preferredProtocol: e.target.value})}
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="https">HTTPS</option>
                  <option value="http">HTTP</option>
                </select>
              </div>

              <div>
                <label htmlFor="preferredDomain" className="block text-sm font-medium mb-1">Preferred Domain</label>
                <select
                  id="preferredDomain"
                  value={formData.preferredDomain}
                  onChange={(e) => setFormData({...formData, preferredDomain: e.target.value})}
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">No preference</option>
                  <option value="www">www.example.com</option>
                  <option value="non-www">example.com</option>
                </select>
              </div>

              <div>
                <label htmlFor="subdomain" className="block text-sm font-medium mb-1">Subdomain (Optional)</label>
                <input
                  id="subdomain"
                  type="text"
                  value={formData.subdomain}
                  onChange={(e) => setFormData({...formData, subdomain: e.target.value})}
                  placeholder="blog"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="text-sm text-muted-foreground mt-1">For subdomain properties (e.g., blog.example.com)</p>
              </div>

              <div>
                <label htmlFor="pathPrefix" className="block text-sm font-medium mb-1">Path Prefix (Optional)</label>
                <input
                  id="pathPrefix"
                  type="text"
                  value={formData.pathPrefix}
                  onChange={(e) => setFormData({...formData, pathPrefix: e.target.value})}
                  placeholder="/blog"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="text-sm text-muted-foreground mt-1">For path-prefix properties (e.g., example.com/blog)</p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6 space-y-6">
            <h2 className="text-lg font-semibold">Crawl Settings</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="maxPages" className="block text-sm font-medium mb-1">Max Pages</label>
                <input
                  id="maxPages"
                  type="number"
                  value={formData.crawlSettings.maxPages}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, maxPages: parseInt(e.target.value)}})}
                  min="1"
                  max="100000"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label htmlFor="maxDepth" className="block text-sm font-medium mb-1">Max Depth</label>
                <input
                  id="maxDepth"
                  type="number"
                  value={formData.crawlSettings.maxDepth}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, maxDepth: parseInt(e.target.value)}})}
                  min="1"
                  max="50"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label htmlFor="crawlDelayMs" className="block text-sm font-medium mb-1">Crawl Delay (ms)</label>
                <input
                  id="crawlDelayMs"
                  type="number"
                  value={formData.crawlSettings.crawlDelayMs}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, crawlDelayMs: parseInt(e.target.value)}})}
                  min="100"
                  max="60000"
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label htmlFor="userAgent" className="block text-sm font-medium mb-1">User Agent</label>
                <input
                  id="userAgent"
                  type="text"
                  value={formData.crawlSettings.userAgent}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, userAgent: e.target.value}})}
                  className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.crawlSettings.respectRobotsTxt}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, respectRobotsTxt: e.target.checked}})}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm">Respect robots.txt</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.crawlSettings.allowSubdomains}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, allowSubdomains: e.target.checked}})}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm">Allow subdomains</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.crawlSettings.allowExternalLinks}
                  onChange={(e) => setFormData({...formData, crawlSettings: {...formData.crawlSettings, allowExternalLinks: e.target.checked}})}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                <span className="text-sm">Follow external links</span>
              </label>
            </div>
          </div>

          <div className="flex gap-4 justify-end">
            <Link href="/dashboard/seo/sites" className="rounded-lg border px-6 py-2 hover:bg-accent/50">
              Cancel
            </Link>
            <button type="submit" disabled={submitting} className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
              {submitting ? "Creating..." : "Create Property"}
            </button>
          </div>
        </form>
      </div>
    </DashboardShell>
  );
}
