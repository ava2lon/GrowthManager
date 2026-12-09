import {NextResponse} from "next/server";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {createCheckoutSession} from "@/lib/billing/billing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  planId: z.string(),
  interval: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  successUrl: z.string().url(),
  cancelUrl: z.string().url(),
  trialDays: z.number().int().min(0).max(365).optional(),
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const result = await createCheckoutSession(
      auth.context.workspaceId,
      parsed.data.planId,
      parsed.data.interval,
      parsed.data.successUrl,
      parsed.data.cancelUrl,
      parsed.data.trialDays,
    );

    if (!result.success) {
      return apiErrorResponse("INTERNAL_ERROR", result.error ?? "Failed to create checkout session", 400, requestId);
    }

    return NextResponse.json(
      {data: {checkoutUrl: result.checkoutUrl, sessionId: result.sessionId}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
