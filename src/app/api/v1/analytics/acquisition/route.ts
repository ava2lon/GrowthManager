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
  channel: z.string().optional(),
  medium: z.string().optional(),
  campaign: z.string().optional(),
  source: z.string().optional(),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { days, from, to, timezone, channel, medium, campaign, source } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const where: Prisma.AnalyticsEventWhereInput = {
      workspaceId: auth.context.workspaceId,
      occurredAt: { gte: fromDate, lte: toDate },
    };

    if (channel) where.channel = channel;
    if (medium) where.medium = medium;
    if (campaign) where.utmCampaign = campaign;
    if (source) where.utmSource = source;

    const [
      byChannel,
      byMedium,
      byCampaign,
      bySource,
      byContent,
      byTerm,
      newLeads,
      newContacts,
      signups,
      formSubmissions,
      firstTouchChannels,
      lastTouchChannels,
    ] = await Promise.all([
      db.analyticsEvent.groupBy({ by: ["channel"], where: { ...where, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      db.analyticsEvent.groupBy({ by: ["medium"], where: { ...where, medium: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      db.analyticsEvent.groupBy({ by: ["utmCampaign"], where: { ...where, utmCampaign: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 50 }),
      db.analyticsEvent.groupBy({ by: ["utmSource"], where: { ...where, utmSource: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 50 }),
      db.analyticsEvent.groupBy({ by: ["utmContent"], where: { ...where, utmContent: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 50 }),
      db.analyticsEvent.groupBy({ by: ["utmTerm"], where: { ...where, utmTerm: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 50 }),
      db.analyticsEvent.count({ where: { ...where, eventType: "LEAD_CREATED" } }),
      db.analyticsEvent.count({ where: { ...where, eventType: "CONTACT_CREATED" } }),
      db.analyticsEvent.count({ where: { ...where, eventType: "SIGNUP" } }),
      db.analyticsEvent.count({ where: { ...where, eventType: "FORM_SUBMIT" } }),
      // First touch per visitor/session
      db.$queryRaw<Array<{ channel: string; count: bigint }>>`
        SELECT "channel", count(*)::bigint as count
        FROM (
          SELECT DISTINCT ON ("anonymousId", "sessionId") "channel"
          FROM "AnalyticsEvent"
          WHERE "workspaceId" = ${auth.context.workspaceId} 
            AND "occurredAt" >= ${fromDate} AND "occurredAt" <= ${toDate}
            AND "channel" IS NOT NULL
            AND "trackingAllowed" = true
          ORDER BY "anonymousId", "sessionId", "occurredAt" ASC
        ) first_touches
        GROUP BY "channel"
        ORDER BY count DESC
      `,
      db.$queryRaw<Array<{ channel: string; count: bigint }>>`
        SELECT "channel", count(*)::bigint as count
        FROM (
          SELECT DISTINCT ON ("anonymousId", "sessionId") "channel"
          FROM "AnalyticsEvent"
          WHERE "workspaceId" = ${auth.context.workspaceId} 
            AND "occurredAt" >= ${fromDate} AND "occurredAt" <= ${toDate}
            AND "channel" IS NOT NULL
            AND "trackingAllowed" = true
          ORDER BY "anonymousId", "sessionId", "occurredAt" DESC
        ) last_touches
        GROUP BY "channel"
        ORDER BY count DESC
      `,
    ]);

    return NextResponse.json(
      {
        data: {
          byChannel: byChannel.map(c => ({ channel: c.channel, events: c._count.id })),
          byMedium: byMedium.map(m => ({ medium: m.medium, events: m._count.id })),
          byCampaign: byCampaign.map(c => ({ campaign: c.utmCampaign, events: c._count.id })),
          bySource: bySource.map(s => ({ source: s.utmSource, events: s._count.id })),
          byContent: byContent.map(c => ({ content: c.utmContent, events: c._count.id })),
          byTerm: byTerm.map(t => ({ term: t.utmTerm, events: t._count.id })),
          conversions: {
            newLeads,
            newContacts,
            signups,
            formSubmissions,
          },
          firstTouch: firstTouchChannels.map(c => ({ channel: c.channel, count: Number(c.count) })),
          lastTouch: lastTouchChannels.map(c => ({ channel: c.channel, count: Number(c.count) })),
        },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, channel, medium, campaign, source },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
