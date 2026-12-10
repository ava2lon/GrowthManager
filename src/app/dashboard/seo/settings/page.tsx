"use client";

import {useEffect, useState} from "react";
import {DashboardShell} from "@/components/dashboard-shell";
import {Save, Loader2, Globe, Shield, Bell, Database, Key, Trash2, AlertTriangle, CheckCircle} from "lucide-react";

interface SEOProject {
  id: string;
  name: string;
  description: string | null;
  status: string;
  defaultCrawlSettings: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface SEOProperty {
  id: string;
  projectId: string;
  name: string;
  domain: string;
  verificationStatus: string;
  isPrimary: boolean;
  preferredProtocol: string;
  preferredDomain: string | null;
  crawlSettings: Record<string, unknown>;
}

export default function SEOSettingsPage() {
  const [activeTab, setActiveTab] = useState<"general" | "crawling" | "notifications" | "integrations" | "danger">("general");
  const [projects, setProjects] = useState<SEOProject[]>([]);
  const [properties, setProperties] = useState<SEOProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [generalSettings, setGeneralSettings] = useState({
    defaultProjectId: "",
    timezone: "UTC",
    dateFormat: "YYYY-MM-DD",
  });

  const [crawlSettings, setCrawlSettings] = useState({
    defaultMaxPages: 1000,
    defaultMaxDepth: 10,
    defaultCrawlDelay: 1000,
    defaultUserAgent: "GrowthManagerBot/1.0",
    respectRobotsTxt: true,
    allowSubdomains: false,
    allowExternalLinks: false,
    timeoutSeconds: 30,
    maxResponseSizeMB: 10,
  });

  const [notificationSettings, setNotificationSettings] = useState({
    auditCompleted: true,
    auditFailed: true,
    keywordRankChange: true,
    verificationStatusChange: true,
    syncErrors: true,
    weeklySummary: false,
  });

  useEffect(() => {
    async function fetchData() {
      try {
        const [projectsRes, propertiesRes] = await Promise.all([
          fetch("/api/dashboard/seo/projects"),
          fetch("/api/dashboard/seo/sites"),
        ]);
        const projectsData = await projectsRes.json();
        const propertiesData = await propertiesRes.json();
        setProjects(projectsData.data || []);
        setProperties(propertiesData.data || []);
      } catch {
        // Ignore errors
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const handleSave = async (settings: Record<string, unknown>, tab: string) => {
    setSaving(true);
    setSaveSuccess(false);
    try {
      // In a real implementation, this would call an API to save settings
      await new Promise(resolve => setTimeout(resolve, 500));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      // Handle error
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    {id: "general", label: "General", icon: Globe},
    {id: "crawling", label: "Crawling", icon: Database},
    {id: "notifications", label: "Notifications", icon: Bell},
    {id: "integrations", label: "Integrations", icon: Key},
    {id: "danger", label: "Danger Zone", icon: AlertTriangle},
  ];

  if (loading) {
    return (
      <DashboardShell title="SEO Settings" description="Configure SEO project and crawling settings">
        <div className="animate-pulse space-y-6 max-w-4xl">
          <div className="rounded-lg border bg-card p-6">
            <div className="h-4 w-1/4 bg-muted rounded mb-4"></div>
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="SEO Settings" description="Configure SEO project and crawling settings">
      <div className="max-w-4xl space-y-6">
        {/* Tab Navigation */}
        <div className="rounded-lg border bg-card">
          <nav className="flex overflow-x-auto" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted"
                }`}
                role="tab"
                aria-selected={activeTab === tab.id}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="rounded-lg border bg-card p-6">
          {saveSuccess && (
            <div className="mb-6 rounded-lg bg-green-50 border border-green-200 p-4 flex items-center gap-2 text-green-800">
              <CheckCircle className="h-5 w-5" />
              <span>Settings saved successfully</span>
            </div>
          )}

          {/* General Tab */}
          {activeTab === "general" && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold">General Settings</h3>
              <div className="space-y-4">
                <div>
                  <label htmlFor="defaultProjectId" className="block text-sm font-medium mb-1">Default SEO Project</label>
                  <select
                    id="defaultProjectId"
                    value={generalSettings.defaultProjectId}
                    onChange={(e) => setGeneralSettings({...generalSettings, defaultProjectId: e.target.value})}
                    className="w-full max-w-md rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Select a default project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="timezone" className="block text-sm font-medium mb-1">Timezone</label>
                    <select
                      id="timezone"
                      value={generalSettings.timezone}
                      onChange={(e) => setGeneralSettings({...generalSettings, timezone: e.target.value})}
                      className="w-full max-w-md rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="UTC">UTC</option>
                      <option value="America/New_York">Eastern Time</option>
                      <option value="America/Chicago">Central Time</option>
                      <option value="America/Denver">Mountain Time</option>
                      <option value="America/Los_Angeles">Pacific Time</option>
                      <option value="Europe/London">London</option>
                      <option value="Europe/Paris">Paris</option>
                      <option value="Asia/Tokyo">Tokyo</option>
                      <option value="Australia/Sydney">Sydney</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="dateFormat" className="block text-sm font-medium mb-1">Date Format</label>
                    <select
                      id="dateFormat"
                      value={generalSettings.dateFormat}
                      onChange={(e) => setGeneralSettings({...generalSettings, dateFormat: e.target.value})}
                      className="w-full max-w-md rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="YYYY-MM-DD">YYYY-MM-DD (2024-01-15)</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY (01/15/2024)</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY (15/01/2024)</option>
                      <option value="MMM D, YYYY">MMM D, YYYY (Jan 15, 2024)</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="pt-4 border-t flex justify-end">
                <button
                  onClick={() => handleSave(generalSettings, "general")}
                  disabled={saving}
                  className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {saving ? "Saving..." : "Save General Settings"}
                </button>
              </div>
            </div>
          )}

          {/* Crawling Tab */}
          {activeTab === "crawling" && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold">Default Crawl Settings</h3>
              <p className="text-sm text-muted-foreground">
                These settings are used as defaults when creating new crawl jobs. They can be overridden per job.
              </p>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="defaultMaxPages" className="block text-sm font-medium mb-1">Max Pages per Crawl</label>
                    <input
                      id="defaultMaxPages"
                      type="number"
                      min="1"
                      max="100000"
                      value={crawlSettings.defaultMaxPages}
                      onChange={(e) => setCrawlSettings({...crawlSettings, defaultMaxPages: parseInt(e.target.value)})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="defaultMaxDepth" className="block text-sm font-medium mb-1">Max Crawl Depth</label>
                    <input
                      id="defaultMaxDepth"
                      type="number"
                      min="1"
                      max="50"
                      value={crawlSettings.defaultMaxDepth}
                      onChange={(e) => setCrawlSettings({...crawlSettings, defaultMaxDepth: parseInt(e.target.value)})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="defaultCrawlDelay" className="block text-sm font-medium mb-1">Crawl Delay (ms)</label>
                    <input
                      id="defaultCrawlDelay"
                      type="number"
                      min="100"
                      max="60000"
                      value={crawlSettings.defaultCrawlDelay}
                      onChange={(e) => setCrawlSettings({...crawlSettings, defaultCrawlDelay: parseInt(e.target.value)})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="defaultUserAgent" className="block text-sm font-medium mb-1">User Agent</label>
                    <input
                      id="defaultUserAgent"
                      type="text"
                      value={crawlSettings.defaultUserAgent}
                      onChange={(e) => setCrawlSettings({...crawlSettings, defaultUserAgent: e.target.value})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="timeoutSeconds" className="block text-sm font-medium mb-1">Request Timeout (seconds)</label>
                    <input
                      id="timeoutSeconds"
                      type="number"
                      min="5"
                      max="120"
                      value={crawlSettings.timeoutSeconds}
                      onChange={(e) => setCrawlSettings({...crawlSettings, timeoutSeconds: parseInt(e.target.value)})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="maxResponseSizeMB" className="block text-sm font-medium mb-1">Max Response Size (MB)</label>
                    <input
                      id="maxResponseSizeMB"
                      type="number"
                      min="1"
                      max="100"
                      value={crawlSettings.maxResponseSizeMB}
                      onChange={(e) => setCrawlSettings({...crawlSettings, maxResponseSizeMB: parseInt(e.target.value)})}
                      className="w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crawlSettings.respectRobotsTxt}
                      onChange={(e) => setCrawlSettings({...crawlSettings, respectRobotsTxt: e.target.checked})}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="text-sm">Respect robots.txt</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crawlSettings.allowSubdomains}
                      onChange={(e) => setCrawlSettings({...crawlSettings, allowSubdomains: e.target.checked})}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="text-sm">Allow subdomains by default</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crawlSettings.allowExternalLinks}
                      onChange={(e) => setCrawlSettings({...crawlSettings, allowExternalLinks: e.target.checked})}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="text-sm">Follow external links by default</span>
                  </label>
                </div>
              </div>
              <div className="pt-4 border-t flex justify-end">
                <button
                  onClick={() => handleSave(crawlSettings, "crawling")}
                  disabled={saving}
                  className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {saving ? "Saving..." : "Save Crawl Settings"}
                </button>
              </div>
            </div>
          )}

          {/* Notifications Tab */}
          {activeTab === "notifications" && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold">Notification Preferences</h3>
              <p className="text-sm text-muted-foreground">
                Choose which SEO events trigger notifications. These respect your global workspace notification settings.
              </p>
              <div className="space-y-4">
                {[
                  {key: "auditCompleted", label: "Audit Completed", description: "Notify when a scheduled or manual audit finishes"},
                  {key: "auditFailed", label: "Audit Failed", description: "Notify when an audit encounters an error"},
                  {key: "keywordRankChange", label: "Keyword Rank Changes", description: "Notify on significant position changes (top 10, big moves)"},
                  {key: "verificationStatusChange", label: "Verification Status Changes", description: "Notify when property verification status changes"},
                  {key: "syncErrors", label: "Sync Errors", description: "Notify when Search Console or other integrations fail to sync"},
                  {key: "weeklySummary", label: "Weekly SEO Summary", description: "Receive a weekly digest of SEO metrics and changes"},
                ].map(({key, label, description}) => (
                  <div key={key} className="flex items-center justify-between p-4 rounded-lg border hover:bg-accent/50">
                    <div>
                      <p className="font-medium">{label}</p>
                      <p className="text-sm text-muted-foreground">{description}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notificationSettings[key as keyof typeof notificationSettings]}
                        onChange={(e) => setNotificationSettings({...notificationSettings, [key]: e.target.checked})}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                    </label>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t flex justify-end">
                <button
                  onClick={() => handleSave(notificationSettings, "notifications")}
                  disabled={saving}
                  className="rounded-lg bg-primary px-6 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {saving ? "Saving..." : "Save Notification Settings"}
                </button>
              </div>
            </div>
          )}

          {/* Integrations Tab */}
          {activeTab === "integrations" && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold">API Integrations</h3>
              <p className="text-sm text-muted-foreground">
                Configure API credentials for third-party SEO tools. Credentials are encrypted at rest.
              </p>
              <div className="space-y-4">
                {[
                  {name: "Google Search Console", description: "OAuth connection managed per property", status: "connected", icon: Globe},
                  {name: "Bing Webmaster Tools", description: "API key authentication", status: "not_configured", icon: Globe},
                  {name: "Ahrefs", description: "API token for backlink and keyword data", status: "not_configured", icon: Link2},
                  {name: "SEMrush", description: "API key for keyword and competitor data", status: "not_configured", icon: Search},
                  {name: "Moz", description: "API access ID and secret for link metrics", status: "not_configured", icon: Shield},
                ].map((integration) => (
                  <div key={integration.name} className="flex items-center justify-between p-4 rounded-lg border">
                    <div className="flex items-center gap-4">
                      <div className="rounded-lg bg-muted p-2">
                        <integration.icon className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="font-medium">{integration.name}</p>
                        <p className="text-sm text-muted-foreground">{integration.description}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-1 text-xs rounded-full ${
                        integration.status === "connected" ? "bg-green-100 text-green-800" :
                        integration.status === "not_configured" ? "bg-gray-100 text-gray-800" :
                        "bg-yellow-100 text-yellow-800"
                      }`}>
                        {integration.status === "connected" ? "Connected" : "Not Configured"}
                      </span>
                      <button className="rounded-lg border px-3 py-1.5 text-sm hover:bg-accent/50">
                        {integration.status === "connected" ? "Manage" : "Configure"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Danger Zone Tab */}
          {activeTab === "danger" && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-destructive">Danger Zone</h3>
              <p className="text-sm text-muted-foreground">
                These actions are irreversible. Please be certain before proceeding.
              </p>
              <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 space-y-6">
                <div>
                  <h4 className="font-medium mb-2">Delete All SEO Data</h4>
                  <p className="text-sm text-muted-foreground mb-4">
                    This will permanently delete all SEO projects, properties, keywords, audits, crawl jobs,
                    backlinks, competitors, reports, and Search Console connections for this workspace.
                    This action cannot be undone.
                  </p>
                  <button className="rounded-lg bg-destructive px-6 py-2 text-destructive-foreground hover:bg-destructive/90 flex items-center gap-2">
                    <Trash2 className="h-4 w-4" />
                    Delete All SEO Data
                  </button>
                </div>
                <div className="border-t border-destructive/20 pt-6">
                  <h4 className="font-medium mb-2">Reset Crawl Settings</h4>
                  <p className="text-sm text-muted-foreground mb-4">
                    Reset all crawl settings to their default values. This does not delete any data.
                  </p>
                  <button className="rounded-lg border border-destructive px-6 py-2 text-destructive hover:bg-destructive/10 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    Reset Crawl Settings
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}

