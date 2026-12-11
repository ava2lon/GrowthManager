import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  provider: z.enum(["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "TIKTOK", "YOUTUBE", "PINTEREST", "THREADS", "SNAPCHAT", "REDDIT", "TELEGRAM"]).optional(),
  accountId: z.string().trim().max(128).optional(),
  period: z.enum(["1d", "7d", "30d", "90d"]).default("7d"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "social:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters", 400, requestId);
    }

    const { provider, accountId, period, page, limit } = parsed.data;
    
    // Calculate date range
    const now = new Date();
    const daysBack = period === "1d" ? 1 : period === "7d" ? 7 : period === "30d" ? 30 : 90;
    const startDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);

    const selectedProvider = provider ? Object.values(SocialProvider).find((candidate) => candidate === provider) : undefined;
    if (provider && !selectedProvider) return apiErrorResponse("VALIDATION_ERROR", "Invalid social provider filter.", 400, requestId);

    // Get connected accounts for this workspace
    const accounts = await db.socialAccount.findMany({
      where: {
        workspaceId: auth.context.workspaceId,
        status: "CONNECTED",
        ...(selectedProvider ? { provider: selectedProvider } : {}),
        ...(accountId ? { id: accountId } : {}),
      },
      select: {
        id: true,
        provider: true,
        accountName: true,
        providerUserId: true,
        metadata: true,
      },
    });

    // For each account, fetch or compute analytics
    const analyticsData = accounts.map(account => {
      const metadata = account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
        ? account.metadata as Record<string, unknown>
        : {};

      const metrics = getProviderMetrics(account.provider);
      const metricValues: Record<string, number> = {};
      metrics.forEach(m => {
        metricValues[m] = 0; // Placeholder - would be fetched from provider
      });

      return {
        provider: account.provider,
        accountName: account.accountName,
        accountId: account.id,
        metrics: metricValues,
        period,
        fetchedAt: now.toISOString(),
      };
    });

    return NextResponse.json(
      { data: analyticsData, pagination: { page, limit, total: analyticsData.length, totalPages: 1 }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

function getProviderMetrics(provider: string): string[] {
  const metrics: Record<string, string[]> = {
    FACEBOOK: ["impressions", "reach", "engagement", "video_views", "profile_visits", "link_clicks"],
    INSTAGRAM: ["impressions", "reach", "engagement", "video_views", "profile_visits"],
    LINKEDIN: ["impressions", "clicks", "likes", "comments", "shares", "engagement_rate", "follower_gains"],
    X: ["impressions", "engagements", "retweets", "likes", "replies", "video_views"],
    TIKTOK: ["views", "likes", "comments", "shares", "engagement_rate", "follower_growth"],
    YOUTUBE: ["views", "watch_time", "subscribers", "engagement"],
    PINTEREST: ["impressions", "saves", "clicks", "engagement_rate", "video_views"],
  };
  return metrics[provider] || [];
}
