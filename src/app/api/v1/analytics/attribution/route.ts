import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";
import { Prisma, AttributionModel } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().default("UTC"),
  model: z.enum(["FIRST_TOUCH", "LAST_TOUCH", "LINEAR", "POSITION_BASED", "TIME_DECAY"]).default("LINEAR"),
  conversionType: z.string().optional(),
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

    const { days, from, to, timezone, model, conversionType, limit, page } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const where: Prisma.AttributionResultWhereInput = {
      workspaceId: auth.context.workspaceId,
      model,
      computedAt: { gte: fromDate, lte: toDate },
    };

    if (conversionType) where.conversionType = conversionType;

    const [results, total, byChannel, byMedium, byCampaign] = await Promise.all([
      db.attributionResult.findMany({
        where,
        orderBy: { computedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          model: true,
          attributionWindowDays: true,
          conversionType: true,
          conversionValue: true,
          conversionCurrency: true,
          attributedTouchpoints: true,
          channelAttribution: true,
          mediumAttribution: true,
          campaignAttribution: true,
          computedAt: true,
          contactId: true,
          dealId: true,
        },
      }),
      db.attributionResult.count({ where }),
      db.attributionResult.groupBy({
        by: ["model"],
        where: { workspaceId: auth.context.workspaceId, computedAt: { gte: fromDate, lte: toDate } },
        _count: { id: true },
        _sum: { conversionValue: true },
      }),
      // We'd need to aggregate from the JSON fields for channel/medium/campaign
      // For now, return empty arrays
      Promise.resolve([] as Array<{ channel: string; revenue: string; conversions: number }>),
      Promise.resolve([] as Array<{ medium: string; revenue: string; conversions: number }>),
      Promise.resolve([] as Array<{ campaign: string; revenue: string; conversions: number }>),
    ]);

    return NextResponse.json(
      {
        data: {
          results: results.map(r => ({
            id: r.id,
            model: r.model,
            attributionWindowDays: r.attributionWindowDays,
            conversionType: r.conversionType,
            conversionValue: r.conversionValue?.toString(),
            conversionCurrency: r.conversionCurrency,
            attributedTouchpoints: r.attributedTouchpoints,
            channelAttribution: r.channelAttribution,
            mediumAttribution: r.mediumAttribution,
            campaignAttribution: r.campaignAttribution,
            computedAt: r.computedAt.toISOString(),
            contactId: r.contactId,
            dealId: r.dealId,
          })),
          summary: {
            totalAttributions: total,
            byModel: byChannel.map(b => ({ model: b.model, count: b._count.id, totalValue: b._sum.conversionValue?.toString() })),
          },
          byChannel,
          byMedium,
          byCampaign,
        },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, model, conversionType, limit, page },
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:write");
    if (!auth.context) return auth.response;

    // Trigger attribution recomputation
    const body = await request.json().catch(() => ({}));
    const { model, since } = body as { model?: string; since?: string };

    const { recomputeAttributionForWorkspace } = await import("@/lib/analytics/attribution");
    const result = await recomputeAttributionForWorkspace(
      auth.context.workspaceId,
      model as AttributionModel | undefined,
      since ? new Date(since) : undefined
    );

    return NextResponse.json(
      { data: result, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
