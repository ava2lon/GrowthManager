import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {
  createSubscription,
  getSubscriptionStatus,
  cancelSubscription,
  resumeSubscription,
  changeSubscriptionPlan,
} from "@/lib/billing/billing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "PAUSED", "EXPIRED", "INCOMPLETE"]).optional(),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const status = await getSubscriptionStatus(auth.context.workspaceId);

    return NextResponse.json(
      {data: status, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

const createSubscriptionSchema = z.object({
  billingPlanId: z.string(),
  billingInterval: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  trialDays: z.number().int().min(0).max(365).optional(),
  paymentMethodId: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = createSubscriptionSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const result = await createSubscription({
      workspaceId: auth.context.workspaceId,
      ...parsed.data,
    });

    if (!result.success) {
      return apiErrorResponse("INTERNAL_ERROR", result.error ?? "Failed to create subscription", 400, requestId);
    }

    return NextResponse.json(
      {data: result.subscription, request_id: requestId},
      {status: 201, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
