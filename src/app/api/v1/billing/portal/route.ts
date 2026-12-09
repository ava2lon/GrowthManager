import {NextResponse} from "next/server";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {createBillingPortalSession} from "@/lib/billing/billing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const portalSchema = z.object({
  returnUrl: z.string().url(),
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = portalSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const result = await createBillingPortalSession(auth.context.workspaceId, parsed.data.returnUrl);

    if ("error" in result) {
      return apiErrorResponse("INTERNAL_ERROR", result.error, 400, requestId);
    }

    return NextResponse.json(
      {data: {url: result.url}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
