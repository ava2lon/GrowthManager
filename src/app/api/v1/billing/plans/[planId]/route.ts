import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {Prisma} from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updatePlanSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(2000).optional().nullable(),
  monthlyPriceCents: z.number().int().min(0).optional(),
  annualPriceCents: z.number().int().min(0).optional(),
  currency: z.string().length(3).optional(),
  setupFeeCents: z.number().int().min(0).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  trialRequiresPayment: z.boolean().optional(),
  maxSocialAccounts: z.number().int().min(0).nullable().optional(),
  maxPublishedPosts: z.number().int().min(0).nullable().optional(),
  maxAIGenerations: z.number().int().min(0).nullable().optional(),
  maxTeamMembers: z.number().int().min(0).nullable().optional(),
  maxWebsites: z.number().int().min(0).nullable().optional(),
  maxTrackedEvents: z.number().int().min(0).nullable().optional(),
  maxCRMContacts: z.number().int().min(0).nullable().optional(),
  maxCRMLeads: z.number().int().min(0).nullable().optional(),
  maxEmailSends: z.number().int().min(0).nullable().optional(),
  maxAPIRequests: z.number().int().min(0).nullable().optional(),
  maxStorageGB: z.number().int().min(0).nullable().optional(),
  maxN8NIntegrations: z.number().int().min(0).nullable().optional(),
  maxN8NExecutions: z.number().int().min(0).nullable().optional(),
  features: z.record(z.string(), z.unknown()).optional(),
  sortOrder: z.number().int().optional(),
  isPopular: z.boolean().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED", "DRAFT"]).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(
  request: Request,
  {params}: {params: Promise<{planId: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const {planId} = await params;

    const where: Prisma.BillingPlanWhereInput = {
      id: planId,
      OR: [
        {workspaceId: null},
        {workspaceId: auth.context.workspaceId},
      ],
    };

    const plans = await db.billingPlan.findMany({
      where,
      take: 1,
      include: {
        _count: {select: {subscriptions: true}},
        subscriptions: {
          where: {workspaceId: auth.context.workspaceId},
          take: 1,
        },
      },
    });

    const plan = plans[0];
    if (!plan) {
      return apiErrorResponse("NOT_FOUND", "Billing plan not found.", 404, requestId);
    }

    return NextResponse.json(
      {data: plan, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PUT(
  request: Request,
  {params}: {params: Promise<{planId: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const {planId} = await params;
    const body = await request.json();
    const parsed = updatePlanSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const where: Prisma.BillingPlanWhereInput = {
      id: planId,
      OR: [
        {workspaceId: null},
        {workspaceId: auth.context.workspaceId},
      ],
    };

    const plans = await db.billingPlan.findMany({where, take: 1});
    const plan = plans[0];
    if (!plan) {
      return apiErrorResponse("NOT_FOUND", "Billing plan not found.", 404, requestId);
    }

    if (plan.workspaceId === null && auth.context.workspaceId) {
      return apiErrorResponse("FORBIDDEN", "Cannot modify global plans.", 403, requestId);
    }

    const updateData: Prisma.BillingPlanUpdateInput = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      if (value !== undefined) {
        if (key === "features" || key === "metadata") {
          (updateData as any)[key] = value as Prisma.InputJsonValue;
        } else {
          (updateData as any)[key] = value;
        }
      }
    }

    const updated = await db.billingPlan.update({
      where: {id: planId},
      data: updateData,
    });

    return NextResponse.json(
      {data: updated, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  {params}: {params: Promise<{planId: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const {planId} = await params;

    const where: Prisma.BillingPlanWhereInput = {
      id: planId,
      OR: [
        {workspaceId: null},
        {workspaceId: auth.context.workspaceId},
      ],
    };

    const plans = await db.billingPlan.findMany({where, take: 1});
    const plan = plans[0];
    if (!plan) {
      return apiErrorResponse("NOT_FOUND", "Billing plan not found.", 404, requestId);
    }

    if (plan.workspaceId === null) {
      return apiErrorResponse("FORBIDDEN", "Cannot delete global plans.", 403, requestId);
    }

    const activeSubs = await db.workspaceSubscription.count({
      where: {billingPlanId: planId, status: {in: ["TRIALING", "ACTIVE", "PAST_DUE", "PAUSED"]}},
    });

    if (activeSubs > 0) {
      return apiErrorResponse("CONFLICT", "Cannot delete plan with active subscriptions.", 409, requestId);
    }

    await db.billingPlan.delete({where: {id: planId}});

    return NextResponse.json(
      {success: true, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
