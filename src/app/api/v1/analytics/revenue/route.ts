import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { calculateRevenueMetrics, getRevenueByChannel, getRevenueByCampaign } from "@/lib/analytics/revenue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  timezone: z.string().default("UTC"),
  currency: z.string().length(3).default("USD"),
  channel: z.string().optional(),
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

    const { days, from, to, timezone, currency, channel, campaign } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const where: Prisma.RevenueEventWhereInput = {
      workspaceId: auth.context.workspaceId,
      status: "VERIFIED",
      occurredAt: { gte: fromDate, lte: toDate },
    };

    // Note: channel/campaign filtering would need to join with attribution results
    // For now, we filter by the basic revenue event fields

    const [
      metrics,
      byChannel,
      byCampaign,
      revenueEvents,
      dealsWon,
      pipelineDeals,
    ] = await Promise.all([
      calculateRevenueMetrics(auth.context.workspaceId, fromDate, toDate, currency),
      getRevenueByChannel(auth.context.workspaceId, fromDate, toDate, currency),
      getRevenueByCampaign(auth.context.workspaceId, fromDate, toDate, currency),
      db.revenueEvent.findMany({
        where,
        select: {
          id: true,
          eventType: true,
          amount: true,
          currency: true,
          amountUsd: true,
          exchangeRate: true,
          attributedAmount: true,
          attributedAmountUsd: true,
          attributionResultId: true,
          contactId: true,
          dealId: true,
          occurredAt: true,
          verifiedAt: true,
        },
        orderBy: { occurredAt: "desc" },
        take: 100,
      }),
      db.deal.count({ where: { workspaceId: auth.context.workspaceId, status: "WON", actualCloseAt: { gte: fromDate, lte: toDate }, isDeleted: false } }),
      db.deal.findMany({
        where: { workspaceId: auth.context.workspaceId, status: "OPEN", isDeleted: false },
        select: { id: true, value: true, currency: true, probability: true, expectedCloseAt: true, contactId: true },
      }),
    ]);

    const pipelineByStage = await db.deal.groupBy({
      by: ["stageId"],
      where: { workspaceId: auth.context.workspaceId, status: "OPEN", isDeleted: false },
      _sum: { value: true },
      _count: { id: true },
    });

    const stages = await db.pipelineStage.findMany({
      where: { id: { in: pipelineByStage.map(p => p.stageId) } },
      select: { id: true, name: true, type: true },
    });

    const stageMap = new Map(stages.map(s => [s.id, s]));

    return NextResponse.json(
      {
        data: {
          overview: {
            totalRevenue: metrics.totalRevenue.toString(),
            attributedRevenue: metrics.attributedRevenue.toString(),
            pipelineValue: metrics.pipelineValue.toString(),
            conversionRate: metrics.conversionRate,
            customerAcquisitionCost: metrics.customerAcquisitionCost?.toString() || null,
            returnOnAdSpend: metrics.returnOnAdSpend?.toString() || null,
            currency: metrics.currency,
            dealsWon,
            pipelineDealsCount: pipelineDeals.length,
          },
          byChannel: byChannel.map(c => ({
            channel: c.channel,
            revenue: c.revenue.toString(),
            attributedRevenue: c.attributedRevenue.toString(),
            count: c.count,
          })),
          byCampaign: byCampaign.map(c => ({
            campaign: c.campaign,
            revenue: c.revenue.toString(),
            attributedRevenue: c.attributedRevenue.toString(),
            conversions: c.conversions,
          })),
          pipelineByStage: pipelineByStage.map(p => ({
            stageId: p.stageId,
            stageName: stageMap.get(p.stageId)?.name,
            stageType: stageMap.get(p.stageId)?.type,
            totalValue: p._sum.value?.toString() || "0",
            dealCount: p._count.id,
          })),
          recentRevenue: revenueEvents.map(r => ({
            id: r.id,
            eventType: r.eventType,
            amount: r.amount.toString(),
            currency: r.currency,
            amountUsd: r.amountUsd?.toString(),
            exchangeRate: r.exchangeRate?.toString(),
            attributedAmount: r.attributedAmount?.toString(),
            attributedAmountUsd: r.attributedAmountUsd?.toString(),
            attributionResultId: r.attributionResultId,
            contactId: r.contactId,
            dealId: r.dealId,
            occurredAt: r.occurredAt.toISOString(),
            verifiedAt: r.verifiedAt?.toISOString(),
          })),
        },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, currency, channel, campaign },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
