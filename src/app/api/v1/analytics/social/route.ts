import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";
import { Prisma, SocialProvider } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().default("UTC"),
  provider: z.nativeEnum(SocialProvider).optional(),
  accountId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  page: z.coerce.number().int().min(1).default(1),
}).superRefine((value, context) => {
  if (value.from && value.to && new Date(value.from) > new Date(value.to)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["from"], message: "'from' must not be later than 'to'." });
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value.timezone });
  } catch {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["timezone"], message: "Invalid IANA timezone." });
  }
});

type JsonObject = Record<string, unknown>;
type Snapshot = { subjectId: string; subjectType: string; reportDate: Date; metrics: Prisma.JsonValue; provider: string; accountName: string };

const asObject = (value: unknown): JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};

const normalizeMetricName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function numericMetric(value: unknown, aliases: ReadonlySet<string>): number {
  if (Array.isArray(value)) return value.reduce((total, item) => total + numericMetric(item, aliases), 0);
  if (value === null || typeof value !== "object") return 0;

  const object = value as JsonObject;
  const namedMetric = typeof object.name === "string" ? normalizeMetricName(object.name) : null;
  if (namedMetric && aliases.has(namedMetric)) {
    return numericMetric(object.values ?? object.value ?? object.totalValue, new Set(["value", "count", "totalvalue"]));
  }
  const headers = Array.isArray(object.columnHeaders) ? object.columnHeaders : null;
  const rows = Array.isArray(object.rows) ? object.rows : null;
  if (headers && rows) {
    const indexes = headers.flatMap((header, index) => {
      const name = asObject(header).name;
      return typeof name === "string" && aliases.has(normalizeMetricName(name)) ? [index] : [];
    });
    if (indexes.length) {
      return rows.reduce((sum, row) => {
        if (!Array.isArray(row)) return sum;
        return sum + indexes.reduce((rowSum, index) => {
          const cell = row[index];
          const number = typeof cell === "number" ? cell : typeof cell === "string" && cell.trim() ? Number(cell) : 0;
          return rowSum + (Number.isFinite(number) ? number : 0);
        }, 0);
      }, 0);
    }
  }
  let total = 0;
  for (const [key, child] of Object.entries(object)) {
    if (aliases.has(normalizeMetricName(key))) {
      if (typeof child === "number" && Number.isFinite(child)) total += child;
      else if (typeof child === "string" && child.trim() !== "" && Number.isFinite(Number(child))) total += Number(child);
      else if (Array.isArray(child)) total += numericMetric(child, new Set(["value", "count", "totalvalue"]));
      else if (child !== null && typeof child === "object") total += numericMetric(child, new Set(["value", "count", "totalvalue"]));
      continue;
    }
    total += numericMetric(child, aliases);
  }
  return total;
}

function latestPerSubject(snapshots: Snapshot[]): Snapshot[] {
  const latest = new Map<string, Snapshot>();
  for (const snapshot of snapshots) {
    const key = snapshot.provider + ":" + snapshot.subjectType + ":" + snapshot.subjectId;
    const previous = latest.get(key);
    if (!previous || snapshot.reportDate > previous.reportDate) latest.set(key, snapshot);
  }
  return [...latest.values()];
}

function sumSnapshots(snapshots: Snapshot[], aliases: string[]): number {
  const keys = new Set(aliases.map(normalizeMetricName));
  return latestPerSubject(snapshots).reduce((total, snapshot) => total + numericMetric(snapshot.metrics, keys), 0);
}

function latestPerSubjectAndDate(snapshots: Snapshot[]): Snapshot[] {
  const unique = new Map<string, Snapshot>();
  for (const snapshot of snapshots) {
    const date = snapshot.reportDate.toISOString().slice(0, 10);
    const key = snapshot.provider + ":" + snapshot.subjectType + ":" + snapshot.subjectId + ":" + date;
    if (!unique.has(key)) unique.set(key, snapshot);
  }
  return [...unique.values()];
}

function followerCount(snapshot: Snapshot): number | null {
  const value = numericMetric(snapshot.metrics, new Set([
    "followercount", "followerscount", "followers", "subscribercount", "subscriberscount",
    "pagefollowers", "totalfollowers",
  ]));
  return value > 0 ? value : null;
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { days, from, to, timezone, provider, accountId, limit, page } = query.data;
    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);
    if (fromDate > toDate) return apiErrorResponse("VALIDATION_ERROR", "'from' must not be later than 'to'.", 400, requestId);

    const accountWhere: Prisma.SocialAccountWhereInput = {
      workspaceId: auth.context.workspaceId,
      status: "CONNECTED",
      ...(provider ? { provider } : {}),
      ...(accountId ? { id: accountId } : {}),
    };

    const accounts = await db.socialAccount.findMany({
      where: accountWhere,
      select: { id: true, provider: true, accountName: true, brandId: true },
      orderBy: [{ provider: "asc" }, { accountName: "asc" }],
    });
    const accountIds = accounts.map(account => account.id);
    const targetWhere: Prisma.SocialPostTargetWhereInput = {
      workspaceId: auth.context.workspaceId,
      socialAccountId: { in: accountIds },
      publishedAt: { gte: fromDate, lte: toDate },
    };

    const [posts, totalPosts, pinterestAccounts, pinterestPins, meta, linkedin, tiktok, youtube, xSnapshots] = await Promise.all([
      db.socialPostTarget.findMany({
        where: targetWhere,
        orderBy: { publishedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, provider: true, status: true, publishedAt: true, providerPostId: true,
          contentPost: { select: { title: true, body: true } },
          socialAccount: { select: { accountName: true, provider: true } },
        },
      }),
      db.socialPostTarget.count({ where: targetWhere }),
      db.pinterestAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, reportDate: { gte: fromDate, lte: toDate } },
        select: { socialAccountId: true, reportDate: true, metrics: true, socialAccount: { select: { accountName: true, provider: true } } },
        orderBy: { reportDate: "desc" },
      }),
      db.pinterestPinAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, reportDate: { gte: fromDate, lte: toDate }, target: { socialAccountId: { in: accountIds } } },
        select: { targetId: true, reportDate: true, metrics: true, target: { select: { socialAccount: { select: { accountName: true, provider: true } } } } },
        orderBy: { reportDate: "desc" },
      }),
      db.metaAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, reportDate: { gte: fromDate, lte: toDate } },
        select: { subjectId: true, subjectType: true, reportDate: true, metrics: true, socialAccount: { select: { accountName: true, provider: true } } },
        orderBy: { reportDate: "desc" },
      }),
      db.linkedInAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, reportDate: { gte: fromDate, lte: toDate } },
        select: { subjectId: true, subjectType: true, reportDate: true, metrics: true, socialAccount: { select: { accountName: true, provider: true } } },
        orderBy: { reportDate: "desc" },
      }),
      db.tikTokAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, reportDate: { gte: fromDate, lte: toDate } },
        select: { subjectId: true, subjectType: true, reportDate: true, metrics: true, socialAccount: { select: { accountName: true, provider: true } } },
        orderBy: { reportDate: "desc" },
      }),
      db.youTubeAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, reportDate: { gte: fromDate, lte: toDate } },
        select: { subjectId: true, subjectType: true, reportDate: true, metrics: true, socialAccount: { select: { accountName: true, provider: true } } },
        orderBy: { reportDate: "desc" },
      }),
      db.xAnalyticsSnapshot.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, reportDate: { gte: fromDate, lte: toDate } },
        select: { subjectId: true, subjectType: true, reportDate: true, metrics: true, socialAccount: { select: { accountName: true, provider: true } } },
        orderBy: { reportDate: "desc" },
      }),
    ]);

    const snapshots: Snapshot[] = [
      ...pinterestAccounts.map(row => ({ subjectId: row.socialAccountId, subjectType: "ACCOUNT", reportDate: row.reportDate, metrics: row.metrics, provider: row.socialAccount.provider, accountName: row.socialAccount.accountName })),
      ...pinterestPins.map(row => ({ subjectId: row.targetId, subjectType: "POST", reportDate: row.reportDate, metrics: row.metrics, provider: "PINTEREST", accountName: row.target.socialAccount.accountName })),
      ...meta.map(row => ({ subjectId: row.subjectId, subjectType: row.subjectType, reportDate: row.reportDate, metrics: row.metrics, provider: row.socialAccount.provider, accountName: row.socialAccount.accountName })),
      ...linkedin.map(row => ({ subjectId: row.subjectId, subjectType: row.subjectType, reportDate: row.reportDate, metrics: row.metrics, provider: "LINKEDIN", accountName: row.socialAccount.accountName })),
      ...tiktok.map(row => ({ subjectId: row.subjectId, subjectType: row.subjectType, reportDate: row.reportDate, metrics: row.metrics, provider: "TIKTOK", accountName: row.socialAccount.accountName })),
      ...youtube.map(row => ({ subjectId: row.subjectId, subjectType: row.subjectType, reportDate: row.reportDate, metrics: row.metrics, provider: "YOUTUBE", accountName: row.socialAccount.accountName })),
      ...xSnapshots.map(row => ({ subjectId: row.subjectId, subjectType: row.subjectType, reportDate: row.reportDate, metrics: row.metrics, provider: "X", accountName: row.socialAccount.accountName })),
    ];

    const mediaSnapshots = snapshots.filter(snapshot => snapshot.subjectType !== "ACCOUNT");
    const accountSnapshots = snapshots.filter(snapshot => snapshot.subjectType === "ACCOUNT");
    const audienceGrowth = latestPerSubjectAndDate(accountSnapshots)
      .map(snapshot => ({ provider: snapshot.provider, accountName: snapshot.accountName, date: snapshot.reportDate.toISOString(), followers: followerCount(snapshot) }))
      .filter((point): point is typeof point & { followers: number } => point.followers !== null)
      .sort((a, b) => a.date.localeCompare(b.date));

    const totalImpressions = sumSnapshots(mediaSnapshots, [
      "impressions", "impression", "impression_count", "impressions_count", "views", "page_media_view", "page_total_media_view_unique",
      "post_media_view", "video_views", "view_count",
    ]);
    const totalEngagements = sumSnapshots(mediaSnapshots, [
      "engagements", "engagement", "total_interactions", "post_engagements", "likes",
      "like_count", "comments", "comments_count", "comment_count", "shares", "share_count",
      "saves", "saved", "save",
    ]);

    return NextResponse.json(
      {
        data: {
          accounts: accounts.map(account => ({ id: account.id, provider: account.provider, accountName: account.accountName, brandId: account.brandId })),
          posts: posts.map(post => ({
            id: post.id, provider: post.provider, status: post.status,
            publishedAt: post.publishedAt?.toISOString(), providerPostId: post.providerPostId,
            title: post.contentPost?.title, body: post.contentPost?.body?.slice(0, 200),
            accountName: post.socialAccount.accountName,
          })),
          totalImpressions,
          totalEngagements,
          audienceGrowth,
          analytics: {
            snapshotCount: snapshots.length,
            mediaSnapshotCount: mediaSnapshots.length,
            accountSnapshotCount: accountSnapshots.length,
            providersWithSnapshots: [...new Set(snapshots.map(snapshot => snapshot.provider))].sort(),
          },
        },
        meta: { page, limit, total: totalPosts, totalPages: Math.ceil(totalPosts / limit) },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, provider, accountId },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
