import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";
import { Prisma, AnalyticsEventType } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().default("UTC"),
  eventType: z.string().optional(),
  channel: z.string().optional(),
  medium: z.string().optional(),
  campaign: z.string().optional(),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { days, from, to, timezone, eventType, channel, medium, campaign } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const where: Prisma.AnalyticsEventWhereInput = {
      workspaceId: auth.context.workspaceId,
      occurredAt: { gte: fromDate, lte: toDate },
    };

    if (eventType) where.eventType = eventType as import("@prisma/client").AnalyticsEventType;
    if (channel) where.channel = channel;
    if (medium) where.medium = medium;
    if (campaign) where.utmCampaign = campaign;

    const conversionEventTypes: AnalyticsEventType[] = ["CONVERSION", "DEAL_WON", "LEAD_CONVERTED", "SIGNUP", "REVENUE"];

    const [
      totalConversions,
      byEventType,
      byChannel,
      byMedium,
      byCampaign,
      conversionValue,
      revenueEvents,
    ] = await Promise.all([
      db.analyticsEvent.count({ where: { ...where, eventType: { in: conversionEventTypes } } }),
      db.analyticsEvent.groupBy({ by: ["eventType"], where: { ...where, eventType: { in: conversionEventTypes } }, _count: { id: true } }),
      db.analyticsEvent.groupBy({ by: ["channel"], where: { ...where, eventType: { in: conversionEventTypes }, channel: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      db.analyticsEvent.groupBy({ by: ["medium"], where: { ...where, eventType: { in: conversionEventTypes }, medium: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      db.analyticsEvent.groupBy({ by: ["utmCampaign"], where: { ...where, eventType: { in: conversionEventTypes }, utmCampaign: { not: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: 50 }),
      db.analyticsEvent.aggregate({ where: { ...where, eventType: { in: conversionEventTypes } }, _sum: { conversionValue: true } }),
      db.revenueEvent.findMany({
        where: { workspaceId: auth.context.workspaceId, status: "VERIFIED", occurredAt: { gte: fromDate, lte: toDate } },
        select: { id: true, eventType: true, amount: true, currency: true, amountUsd: true, occurredAt: true, contactId: true, dealId: true },
        orderBy: { occurredAt: "desc" },
        take: 100,
      }),
    ]);

    // Funnel analysis - simplified
    const funnelSteps = [
      { step: "Page Views", count: await db.analyticsEvent.count({ where: { ...where, eventType: "PAGE_VIEW" as AnalyticsEventType } }) },
      { step: "Sessions", count: (await db.analyticsEvent.groupBy({ by: ["sessionId"], where: { ...where, sessionId: { not: null } } })).length },
      { step: "Form Submissions", count: await db.analyticsEvent.count({ where: { ...where, eventType: "FORM_SUBMIT" as AnalyticsEventType } }) },
      { step: "Signups", count: await db.analyticsEvent.count({ where: { ...where, eventType: "SIGNUP" as AnalyticsEventType } }) },
      { step: "Leads Created", count: await db.analyticsEvent.count({ where: { ...where, eventType: "LEAD_CREATED" as AnalyticsEventType } }) },
      { step: "Deals Won", count: await db.analyticsEvent.count({ where: { ...where, eventType: "DEAL_WON" as AnalyticsEventType } }) },
    ];

    return NextResponse.json(
      {
        data: {
          overview: {
            totalConversions,
            totalConversionValue: conversionValue._sum.conversionValue?.toString() || "0",
          },
          byEventType: byEventType.map(e => ({ eventType: e.eventType, count: e._count.id ?? 0 })),
          byChannel: byChannel.map(c => ({ channel: c.channel ?? "", count: c._count.id ?? 0 })),
          byMedium: byMedium.map(m => ({ medium: m.medium ?? "", count: m._count.id ?? 0 })),
          byCampaign: byCampaign.map(c => ({ campaign: c.utmCampaign ?? "", count: c._count.id ?? 0 })),
          funnel: funnelSteps,
          revenueEvents: revenueEvents.map(r => ({
            id: r.id,
            eventType: r.eventType,
            amount: r.amount.toString(),
            currency: r.currency,
            amountUsd: r.amountUsd?.toString(),
            occurredAt: r.occurredAt.toISOString(),
            contactId: r.contactId,
            dealId: r.dealId,
          })),
        },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, eventType, channel, medium, campaign },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
