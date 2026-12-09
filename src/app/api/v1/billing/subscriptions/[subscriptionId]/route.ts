import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {
  cancelSubscription,
  resumeSubscription,
  changeSubscriptionPlan,
} from "@/lib/billing/billing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cancelSchema = z.object({
  atPeriodEnd: z.boolean().default(true),
});

const changePlanSchema = z.object({
  newPlanId: z.string(),
  newInterval: z.enum(["MONTHLY", "ANNUAL"]).optional(),
  prorate: z.boolean().default(true),
});

export async function GET(
  request: Request,
  {params}: {params: Promise<{subscriptionId: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const {subscriptionId} = await params;

    const subscription = await db.workspaceSubscription.findFirst({
      where: {
        id: subscriptionId,
        workspaceId: auth.context.workspaceId,
      },
      include: {
        billingPlan: true,
        invoices: {orderBy: {createdAt: "desc"}, take: 10},
        transactions: {orderBy: {initiatedAt: "desc"}, take: 10},
        usageRecords: {orderBy: {recordedAt: "desc"}, take: 50},
      },
    });

    if (!subscription) {
      return apiErrorResponse("NOT_FOUND", "Subscription not found.", 404, requestId);
    }

    return NextResponse.json(
      {data: subscription, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PATCH(
  request: Request,
  {params}: {params: Promise<{subscriptionId: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const {subscriptionId} = await params;
    const body = await request.json();

    const subscription = await db.workspaceSubscription.findFirst({
      where: {id: subscriptionId, workspaceId: auth.context.workspaceId},
    });

    if (!subscription) {
      return apiErrorResponse("NOT_FOUND", "Subscription not found.", 404, requestId);
    }

    const action = body.action as string;

    switch (action) {
      case "cancel": {
        const parsed = cancelSchema.safeParse(body);
        if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

        const result = await cancelSubscription(
          auth.context.workspaceId,
          subscriptionId,
          parsed.data.atPeriodEnd,
        );

        if (!result.success) {
          return apiErrorResponse("INTERNAL_ERROR", result.error ?? "Failed to cancel subscription", 400, requestId);
        }

        return NextResponse.json(
          {data: result.subscription, request_id: requestId},
          {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
        );
      }

      case "resume": {
        const result = await resumeSubscription(auth.context.workspaceId, subscriptionId);

        if (!result.success) {
          return apiErrorResponse("INTERNAL_ERROR", result.error ?? "Failed to resume subscription", 400, requestId);
        }

        return NextResponse.json(
          {data: result.subscription, request_id: requestId},
          {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
        );
      }

      case "change_plan": {
        const parsed = changePlanSchema.safeParse(body);
        if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

        const result = await changeSubscriptionPlan(
          auth.context.workspaceId,
          subscriptionId,
          parsed.data.newPlanId,
          parsed.data.newInterval,
          parsed.data.prorate,
        );

        if (!result.success) {
          return apiErrorResponse("INTERNAL_ERROR", result.error ?? "Failed to change plan", 400, requestId);
        }

        return NextResponse.json(
          {data: result.subscription, request_id: requestId},
          {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
        );
      }

      default:
        return apiErrorResponse("VALIDATION_ERROR", "Invalid action. Use cancel, resume, or change_plan.", 400, requestId);
    }
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
