import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deliveriesQuerySchema = {
  page: {coerce: {number: {int: {positive: true}}}, default: 1},
  limit: {coerce: {number: {int: {positive: true, max: 100}}}, default: 20},
  campaignId: {string: {cuid: true}},
  contactId: {string: {cuid: true}},
  status: {enum: ["QUEUED", "SENDING", "SENT", "DELIVERED", "BOUNCED", "COMPLAINED", "DEFERRED", "FAILED", "SUPPRESSED"]},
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
    const contactId = url.searchParams.get("contactId") || undefined;
    const status = url.searchParams.get("status") || undefined;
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

    const where: Record<string, unknown> = {workspaceId};
    if (campaignId) where.campaignId = campaignId;
    if (contactId) where.contactId = contactId;
    if (status) where.status = status;
    if (startDate || endDate) where.createdAt = dateFilter.createdAt;

    const orderBy = {createdAt: "desc" as const};

    const [deliveries, total] = await Promise.all([
      db.emailDelivery.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          campaignId: true,
          contactId: true,
          subscriptionId: true,
          status: true,
          providerMessageId: true,
          sentAt: true,
          deliveredAt: true,
          bouncedAt: true,
          bounceType: true,
          bounceReason: true,
          complainedAt: true,
          openedAt: true,
          clickedAt: true,
          unsubscribedAt: true,
          retryCount: true,
          nextRetryAt: true,
          lastErrorCode: true,
          lastErrorMessage: true,
          idempotencyKey: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      db.emailDelivery.count({where}),
    ]);

    return NextResponse.json(
      {data: deliveries, meta: {page, limit, total, totalPages: Math.ceil(total / limit)}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
