import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().default("UTC"),
  eventType: z.string().optional(),
  source: z.string().optional(),
  channel: z.string().optional(),
  medium: z.string().optional(),
  campaign: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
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

    const { days, from, to, timezone, eventType, source, channel, medium, campaign, limit, page } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const where: Record<string, unknown> = {
      workspaceId: auth.context.workspaceId,
      occurredAt: { gte: fromDate, lte: toDate },
    };

    if (eventType) where.eventType = eventType;
    if (source) where.source = source;
    if (channel) where.channel = channel;
    if (medium) where.medium = medium;
    if (campaign) where.utmCampaign = campaign;

    const [events, total] = await Promise.all([
      db.analyticsEvent.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          eventType: true,
          source: true,
          sourceEventId: true,
          anonymousId: true,
          sessionId: true,
          contactId: true,
          utmSource: true,
          utmMedium: true,
          utmCampaign: true,
          utmTerm: true,
          utmContent: true,
          channel: true,
          medium: true,
          eventName: true,
          pageUrl: true,
          pagePath: true,
          revenueAmount: true,
          revenueCurrency: true,
          conversionValue: true,
          conversionCurrency: true,
          occurredAt: true,
          ingestedAt: true,
        },
      }),
      db.analyticsEvent.count({ where }),
    ]);

    return NextResponse.json(
      {
        data: events,
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, eventType, source, channel, medium, campaign },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
