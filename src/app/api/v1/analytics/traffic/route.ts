import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().default("UTC"),
  groupBy: z.enum(["hour", "day", "week", "month"]).default("day"),
  channel: z.string().optional(),
  medium: z.string().optional(),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { days, from, to, timezone, groupBy, channel, medium } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const where: Prisma.AnalyticsEventWhereInput = {
      workspaceId: auth.context.workspaceId,
      occurredAt: { gte: fromDate, lte: toDate },
    };

    if (channel) where.channel = channel;
    if (medium) where.medium = medium;

    const [
      totalEvents,
      uniqueVisitors,
      sessions,
      pageViews,
      eventsByType,
      eventsByChannel,
      eventsByMedium,
      topPages,
      topReferrers,
    ] = await Promise.all([
      db.analyticsEvent.count({ where }),
      db.analyticsEvent.groupBy({ by: ["anonymousId"], where: { ...where, anonymousId: { not: null } } }),
      db.analyticsEvent.groupBy({ by: ["sessionId"], where: { ...where, sessionId: { not: null } } }),
      db.analyticsEvent.count({ where: { ...where, eventType: "PAGE_VIEW" } }),
      db.analyticsEvent.groupBy({ by: ["eventType"], where, _count: { id: true } }),
      db.analyticsEvent.groupBy({ by: ["channel"], where: { ...where, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      db.analyticsEvent.groupBy({ by: ["medium"], where: { ...where, medium: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      db.analyticsEvent.groupBy({ by: ["pagePath"], where: { ...where, eventType: "PAGE_VIEW", pagePath: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
      db.analyticsEvent.groupBy({ by: ["referrerUrl"], where: { ...where, referrerUrl: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 20 }),
    ]);

    // Time series data
    const timeFormat = groupBy === "hour" ? "YYYY-MM-DD HH24" : groupBy === "day" ? "YYYY-MM-DD" : groupBy === "week" ? "YYYY-WW" : "YYYY-MM";
    const timeSeries = await db.$queryRaw<Array<{ period: string; count: bigint }>>`
      SELECT to_char("occurredAt" AT TIME ZONE ${timezone}, ${timeFormat}) as period, count(*)::bigint as count
      FROM "AnalyticsEvent"
      WHERE "workspaceId" = ${auth.context.workspaceId} AND "occurredAt" >= ${fromDate} AND "occurredAt" <= ${toDate}
      GROUP BY period
      ORDER BY period ASC
    `;

    return NextResponse.json(
      {
        data: {
          overview: {
            totalEvents,
            uniqueVisitors: uniqueVisitors.length,
            sessions: sessions.length,
            pageViews,
          },
          byEventType: eventsByType.map(e => ({ eventType: e.eventType, count: e._count.id })),
          byChannel: eventsByChannel.map(c => ({ channel: c.channel, count: c._count.id })),
          byMedium: eventsByMedium.map(m => ({ medium: m.medium, count: m._count.id })),
          topPages: topPages.map(p => ({ pagePath: p.pagePath, views: p._count.id })),
          topReferrers: topReferrers.map(r => ({ referrerUrl: r.referrerUrl, visits: r._count.id })),
          timeSeries: timeSeries.map(t => ({ period: t.period, count: Number(t.count) })),
        },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, groupBy, channel, medium },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
