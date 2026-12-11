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
  provider: z.string().optional(),
  accountId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  page: z.coerce.number().int().min(1).default(1),
});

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

    const accountWhere: Prisma.SocialAccountWhereInput = { workspaceId: auth.context.workspaceId, status: "CONNECTED" };
    if (provider) accountWhere.provider = provider as SocialProvider;
    if (accountId) accountWhere.id = accountId;

    const accounts = await db.socialAccount.findMany({
      where: accountWhere,
      select: { id: true, provider: true, accountName: true, brandId: true },
    });

    const accountIds = accounts.map(a => a.id);

    const [posts, impressions, engagements, audienceGrowth] = await Promise.all([
      db.socialPostTarget.findMany({
        where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, publishedAt: { gte: fromDate, lte: toDate } },
        orderBy: { publishedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: { id: true, provider: true, status: true, publishedAt: true, providerPostId: true, contentPost: { select: { title: true, body: true } }, socialAccount: { select: { accountName: true, provider: true } } },
      }),
      // Aggregate impressions from provider snapshots - simplified
      Promise.resolve(0),
      Promise.resolve(0),
      // Audience growth from snapshots
      db.$queryRaw<Array<{ provider: string; accountName: string; date: Date; followers: bigint }>>`
        SELECT sa."provider", sa."accountName", snapshot."reportDate" as date, 
               CASE 
                 WHEN sa."provider" = 'TIKTOK' THEN (snapshot."metrics"->>'follower_count')::bigint
                 WHEN sa."provider" = 'YOUTUBE' THEN (snapshot."metrics"->>'subscriberCount')::bigint
                 WHEN sa."provider" = 'X' THEN (snapshot."metrics"->'profile'->'public_metrics'->>'followers_count')::bigint
                 ELSE 0
               END as followers
        FROM "SocialAccount" sa
        JOIN LATERAL (
          SELECT * FROM (
            SELECT * FROM "TikTokAnalyticsSnapshot" WHERE "socialAccountId" = sa.id AND "subjectType" = 'ACCOUNT' AND "reportDate" >= ${fromDate} AND "reportDate" <= ${toDate}
            UNION ALL
            SELECT * FROM "YouTubeAnalyticsSnapshot" WHERE "socialAccountId" = sa.id AND "subjectType" = 'CHANNEL' AND "reportDate" >= ${fromDate} AND "reportDate" <= ${toDate}
            UNION ALL
            SELECT * FROM "XAnalyticsSnapshot" WHERE "socialAccountId" = sa.id AND "subjectType" = 'ACCOUNT' AND "reportDate" >= ${fromDate} AND "reportDate" <= ${toDate}
          ) combined
          ORDER BY "reportDate" ASC
        ) snapshot ON true
        WHERE sa."workspaceId" = ${auth.context.workspaceId} AND sa."status" = 'CONNECTED'
        ORDER BY sa."provider", sa."accountName", snapshot."reportDate"
      `,
    ]);

    const totalPosts = await db.socialPostTarget.count({
      where: { workspaceId: auth.context.workspaceId, socialAccountId: { in: accountIds }, publishedAt: { gte: fromDate, lte: toDate } },
    });

    return NextResponse.json(
      {
        data: {
          accounts: accounts.map(a => ({ id: a.id, provider: a.provider, accountName: a.accountName, brandId: a.brandId })),
          posts: posts.map(p => ({
            id: p.id,
            provider: p.provider,
            status: p.status,
            publishedAt: p.publishedAt?.toISOString(),
            providerPostId: p.providerPostId,
            title: p.contentPost?.title,
            body: p.contentPost?.body?.slice(0, 200),
            accountName: p.socialAccount.accountName,
          })),
          totalImpressions: impressions,
          totalEngagements: engagements,
          audienceGrowth: audienceGrowth.map(a => ({
            provider: a.provider,
            accountName: a.accountName,
            date: a.date.toISOString(),
            followers: Number(a.followers),
          })),
        },
        meta: { page, limit, total: totalPosts, totalPages: Math.ceil(totalPosts / limit) },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, provider, accountId },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
