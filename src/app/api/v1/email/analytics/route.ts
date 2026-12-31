import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const analyticsQuerySchema = {
  page: {coerce: {number: {int: {positive: true}}}, default: 1},
  limit: {coerce: {number: {int: {positive: true, max: 100}}}, default: 20},
  campaignId: {string: {cuid: true}},
  startDate: {string: {datetime: true}},
  endDate: {string: {datetime: true}},
};

async function getEmailWorkspaceContext() {
  const context = await getWebsiteWorkspaceContext();
  if (!context) return null;
  if (!hasMinimumWorkspaceRole(context.membership.role, "MEMBER")) return null;
  return context;
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "email:read");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getEmailWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId") || undefined;
    const startDate = url.searchParams.get("startDate") ? new Date(url.searchParams.get("startDate")!) : undefined;
    const endDate = url.searchParams.get("endDate") ? new Date(url.searchParams.get("endDate")!) : undefined;
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "20")));

    // Build date filter
    const dateFilter: { createdAt?: { gte?: Date; lte?: Date } } = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.gte = startDate;
      if (endDate) dateFilter.createdAt.lte = endDate;
    }

    // Overall metrics
    const [
      totalSent,
      totalDelivered,
      totalBounced,
      totalComplained,
      totalOpened,
      totalClicked,
      totalUnsubscribed,
    ] = await Promise.all([
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {sentCount: true},
      }),
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {deliveredCount: true},
      }),
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {bouncedCount: true},
      }),
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {complainedCount: true},
      }),
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {openedCount: true},
      }),
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {clickedCount: true},
      }),
      db.emailCampaign.aggregate({
        where: {workspaceId, ...(campaignId ? {id: campaignId} : {})},
        _sum: {unsubscribedCount: true},
      }),
    ]);

    const sent = totalSent._sum.sentCount || 0;
    const delivered = totalDelivered._sum.deliveredCount || 0;
    const bounced = totalBounced._sum.bouncedCount || 0;
    const complained = totalComplained._sum.complainedCount || 0;
    const opened = totalOpened._sum.openedCount || 0;
    const clicked = totalClicked._sum.clickedCount || 0;
    const unsubscribed = totalUnsubscribed._sum.unsubscribedCount || 0;

    // Delivery status breakdown
    const deliveryStatusBreakdown = await db.emailDelivery.groupBy({
      by: ["status"],
      where: {
        workspaceId,
        ...(campaignId ? {campaignId} : {}),
        ...(startDate || endDate ? {createdAt: dateFilter.createdAt} : {}),
      },
      _count: true,
    });

    // Top campaigns (if not filtering by campaign)
    let topCampaigns: Array<{
      id: string; name: string; subject: string; sentCount: number; deliveredCount: number;
      openedCount: number; clickedCount: number; unsubscribedCount: number; sentAt: Date | null;
    }> = [];
    if (!campaignId) {
      topCampaigns = await db.emailCampaign.findMany({
        where: {workspaceId, status: "SENT", sentCount: {gt: 0}},
        orderBy: {deliveredCount: "desc"},
        take: 10,
        select: {
          id: true,
          name: true,
          subject: true,
          sentCount: true,
          deliveredCount: true,
          openedCount: true,
          clickedCount: true,
          unsubscribedCount: true,
          sentAt: true,
        },
      });
    }

    // Time-series data (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dailyStats = await db.$queryRaw`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as deliveries,
        SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END) as delivered,
        SUM(CASE WHEN status = 'BOUNCED' THEN 1 ELSE 0 END) as bounced,
        SUM(CASE WHEN status = 'COMPLAINED' THEN 1 ELSE 0 END) as complained
      FROM "EmailDelivery"
      WHERE workspace_id = ${workspaceId}
        AND created_at >= ${thirtyDaysAgo}
        ${campaignId ? `AND campaign_id = ${campaignId}` : ''}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    return NextResponse.json(
      {
        data: {
          overview: {
            sent,
            delivered,
            bounced,
            complained,
            opened,
            clicked,
            unsubscribed,
            deliveryRate: sent > 0 ? parseFloat(((delivered / sent) * 100).toFixed(1)) : 0,
            bounceRate: sent > 0 ? parseFloat(((bounced / sent) * 100).toFixed(1)) : 0,
            complaintRate: sent > 0 ? parseFloat(((complained / sent) * 100).toFixed(2)) : 0,
            openRate: delivered > 0 ? parseFloat(((opened / delivered) * 100).toFixed(1)) : 0,
            clickRate: delivered > 0 ? parseFloat(((clicked / delivered) * 100).toFixed(1)) : 0,
            unsubscribeRate: delivered > 0 ? parseFloat(((unsubscribed / delivered) * 100).toFixed(2)) : 0,
            clickToOpenRate: opened > 0 ? parseFloat(((clicked / opened) * 100).toFixed(1)) : 0,
          },
          deliveryStatusBreakdown: deliveryStatusBreakdown.map((s) => ({
            status: s.status,
            count: s._count,
          })),
          topCampaigns: topCampaigns.map((c) => ({
            ...c,
            openRate: c.deliveredCount > 0 ? parseFloat(((c.openedCount / c.deliveredCount) * 100).toFixed(1)) : 0,
            clickRate: c.deliveredCount > 0 ? parseFloat(((c.clickedCount / c.deliveredCount) * 100).toFixed(1)) : 0,
          })),
          dailyStats,
        },
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
