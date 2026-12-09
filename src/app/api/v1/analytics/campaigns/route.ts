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
  status: z.string().optional(),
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

    const { days, from, to, timezone, status, limit, page } = query.data;

    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - days * 24 * 60 * 60 * 1000);

    const campaignWhere: Prisma.CampaignWhereInput = { workspaceId: auth.context.workspaceId };
    if (status) campaignWhere.status = status as Prisma.CampaignStatus;

    const campaigns = await db.campaign.findMany({
      where: campaignWhere,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        brandId: true,
        name: true,
        objective: true,
        description: true,
        budget: true,
        targetAudience: true,
        status: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { contents: true, socialAccounts: true } },
      },
    });

    const campaignIds = campaigns.map(c => c.id);
    
    const [analyticsEvents, socialTargets, contentPosts] = await Promise.all([
      db.analyticsEvent.groupBy({
        by: ["utmCampaign"],
        where: { workspaceId: auth.context.workspaceId, occurredAt: { gte: fromDate, lte: toDate }, utmCampaign: { in: campaignIds } },
        _count: { id: true },
      }),
      db.socialPostTarget.groupBy({
        by: ["campaignId"],
        where: { workspaceId: auth.context.workspaceId, campaignId: { in: campaignIds }, publishedAt: { gte: fromDate, lte: toDate } },
        _count: { id: true },
      }),
      db.contentPost.groupBy({
        by: ["campaignId"],
        where: { workspaceId: auth.context.workspaceId, campaignId: { in: campaignIds }, publishedAt: { gte: fromDate, lte: toDate } },
        _count: { id: true },
      }),
    ]);

    const eventsByCampaign = new Map(analyticsEvents.map(e => [e.utmCampaign, e._count.id]));
    const socialByCampaign = new Map(socialTargets.map(s => [s.campaignId!, s._count.id]));
    const contentByCampaign = new Map(contentPosts.map(c => [c.campaignId!, c._count.id]));

    const total = await db.campaign.count({ where: campaignWhere });

    return NextResponse.json(
      {
        data: campaigns.map(c => ({
          ...c,
          budget: c.budget?.toString() || null,
          analyticsEvents: eventsByCampaign.get(c.id) || 0,
          socialPosts: socialByCampaign.get(c.id) || 0,
          contentPosts: contentByCampaign.get(c.id) || 0,
        })),
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
        filters: { days, from: fromDate.toISOString(), to: toDate.toISOString(), timezone, status },
        request_id: requestId,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
