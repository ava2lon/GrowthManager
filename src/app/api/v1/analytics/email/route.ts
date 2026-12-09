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
  campaignId: z.string().optional(),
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

    const { days, from, to, timezone, campaignId, limit, page } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const campaignWhere: Prisma.EmailCampaignWhereInput = { workspaceId: auth.context.workspaceId };
    if (campaignId) campaignWhere.id = campaignId;

    const [campaigns, deliveries, totals] = await Promise.all([
      db.emailCampaign.findMany({
        where: { ...campaignWhere, sentAt: { gte: fromDate, lte: toDate } },
        orderBy: { sentAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          subject: true,
          status: true,
          sentAt: true,
          totalRecipients: true,
          sentCount: true,
          deliveredCount: true,
          openedCount: true,
          clickedCount: true,
          bouncedCount: true,
          complainedCount: true,
          unsubscribedCount: true,
        },
      }),
      db.emailDelivery.findMany({
        where: { workspaceId: auth.context.workspaceId, sentAt: { gte: fromDate, lte: toDate } },
        orderBy: { sentAt: "desc" },
        take: 100,
        select: { id: true, campaignId: true, status: true, sentAt: true, deliveredAt: true, openedAt: true, clickedAt: true, bouncedAt: true, bounceType: true, unsubscribedAt: true },
      }),
      db.emailDelivery.aggregate({
        where: { workspaceId: auth.context.workspaceId, sentAt: { gte: fromDate, lte: toDate } },
        _count: { id: true },
      }),
    ]);

    const totalCampaigns = await db.emailCampaign.count({ where: campaignWhere });

    return NextResponse.json(
      {
        data: {
          campaigns: campaigns.map(c => ({
            ...c,
            openRate: c.sentCount > 0 ? c.openedCount / c.sentCount : 0,
            clickRate: c.sentCount > 0 ? c.clickedCount / c.sentCount : 0,
            bounceRate: c.sentCount > 0 ? c.bouncedCount / c.sentCount : 0,
            unsubscribeRate: c.sentCount > 0 ? c.unsubscribedCount / c.sentCount : 0,
          })),
          recentDeliveries: deliveries.map(d => ({
            id: d.id,
            campaignId: d.campaignId,
            status: d.status,
            sentAt: d.sentAt?.toISOString(),
            deliveredAt: d.deliveredAt?.toISOString(),
            openedAt: d.openedAt?.toISOString(),
            clickedAt: d.clickedAt?.toISOString(),
            bouncedAt: d.bouncedAt?.toISOString(),
            bounceType: d.bounceType,
            unsubscribedAt: d.unsubscribedAt?.toISOString(),
          })),
          totals: {
            totalDeliveries: totals._count.id,
            totalSent: campaigns.reduce((sum, c) => sum + c.sentCount, 0),
            totalDelivered: campaigns.reduce((sum, c) => sum + c.deliveredCount, 0),
            totalOpened: campaigns.reduce((sum, c) => sum + c.openedCount, 0),
            totalClicked: campaigns.reduce((sum, c) => sum + c.clickedCount, 0),
            totalBounced: campaigns.reduce((sum, c) => sum + c.bouncedCount, 0),
            totalUnsubscribed: campaigns.reduce((sum, c) => sum + c.unsubscribedCount, 0),
          },
        },
        meta: { page, limit, total: totalCampaigns, totalPages: Math.ceil(totalCampaigns / limit) },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, campaignId },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
