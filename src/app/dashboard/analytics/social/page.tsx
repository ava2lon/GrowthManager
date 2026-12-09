import { requireWorkspaceContext } from "@/lib/workspace";
import { db } from "@/lib/db";
import { format } from "date-fns";

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ days?: string; provider?: string }> }) {
  const params = await searchParams;
  const allowedWindows = [7, 30, 90, 365] as const;
  const parsedDays = Number(params.days);
  const days = (allowedWindows as readonly number[]).includes(parsedDays) ? parsedDays : 30;
  const provider = params.provider;

  const { workspace } = await requireWorkspaceContext();
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const accountWhere: Record<string, unknown> = { workspaceId: workspace.id, status: "CONNECTED" };
  if (provider) accountWhere.provider = provider;

  const [accounts, posts] = await Promise.all([
    db.socialAccount.findMany({
      where: accountWhere,
      select: { id: true, provider: true, accountName: true, brandId: true },
    }),
    db.socialPostTarget.findMany({
      where: { workspaceId: workspace.id, publishedAt: { gte: since, lte: now } },
      orderBy: { publishedAt: "desc" },
      take: 50,
      select: { id: true, provider: true, status: true, publishedAt: true, providerPostId: true, contentPost: { select: { title: true, body: true } }, socialAccount: { select: { accountName: true, provider: true } } },
    }),
  ]);

  const providers = ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "TIKTOK", "YOUTUBE", "PINTEREST"] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Social Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">Published posts and audience metrics across platforms</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue={String(days)}
            onChange={e => window.location.href = `/dashboard/analytics/social?days=${e.target.value}${provider ? `&provider=${provider}` : ""}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            {allowedWindows.map(w => <option key={w} value={String(w)}>{w} days</option>)}
          </select>
          <select
            defaultValue={provider || ""}
            onChange={e => window.location.href = `/dashboard/analytics/social?days=${days}${e.target.value ? `&provider=${e.target.value}` : ""}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Platforms</option>
            {providers.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard label="Connected Accounts" value={accounts.length.toLocaleString()} />
        <MetricCard label="Published Posts" value={posts.length.toLocaleString()} />
        <MetricCard label="Platforms" value={new Set(accounts.map(a => a.provider)).size.toLocaleString()} />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Connected Accounts</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map(account => (
            <div key={account.id} className="rounded-lg border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center">
                  <span className="text-sm font-semibold text-slate-700">{account.provider.slice(0, 2)}</span>
                </div>
                <div>
                  <p className="font-medium text-slate-900">{account.accountName}</p>
                  <p className="text-xs text-slate-500 capitalize">{account.provider.toLowerCase()}</p>
                </div>
              </div>
            </div>
          ))}
          {accounts.length === 0 && (
            <div className="col-span-full text-center py-8 text-slate-500">No connected accounts</div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Recent Published Posts</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="pb-3 pr-4 font-medium">Platform</th>
                <th className="pb-3 pr-4 font-medium">Account</th>
                <th className="pb-3 pr-4 font-medium">Title</th>
                <th className="pb-3 pr-4 font-medium">Status</th>
                <th className="pb-3 pr-4 font-medium">Published</th>
                <th className="pb-3 font-medium">Post ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {posts.map(post => (
                <tr key={post.id}>
                  <td className="py-3 pr-4">
                    <span className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-700">
                      {post.provider}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-slate-700">{post.socialAccount.accountName}</td>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-slate-900 truncate max-w-md">{post.contentPost?.title || "Untitled"}</p>
                    {post.contentPost?.body && <p className="text-xs text-slate-500 truncate max-w-md">{post.contentPost.body.slice(0, 100)}</p>}
                  </td>
                  <td className="py-3 pr-4">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      post.status === "PUBLISHED" ? "bg-green-100 text-green-700" :
                      post.status === "FAILED" ? "bg-red-100 text-red-700" :
                      "bg-slate-100 text-slate-700"
                    }`}>
                      {post.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-sm text-slate-600">
                    {post.publishedAt ? format(post.publishedAt, "MMM d, HH:mm") : "—"}
                  </td>
                  <td className="py-3 text-xs text-slate-500 font-mono">{post.providerPostId || "—"}</td>
                </tr>
              ))}
              {posts.length === 0 && (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No published posts in this period</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Audience Growth</h2>
        <p className="mt-1 text-sm text-slate-500">Follower/subscriber trends from provider snapshots</p>
        <div className="mt-4">
          <p className="text-sm text-slate-500">Audience growth data requires provider analytics snapshots to be collected via cron jobs.</p>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
    </div>
  );
}
