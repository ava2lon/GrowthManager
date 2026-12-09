import {NextResponse} from "next/server";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {checkEntitlement} from "@/lib/billing/billing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checkSchema = z.object({
  feature: z.enum([
    "social_accounts",
    "published_posts",
    "ai_generations",
    "team_members",
    "websites",
    "tracked_events",
    "crm_contacts",
    "crm_leads",
    "email_sends",
    "api_requests",
    "storage_gb",
    "n8n_integrations",
    "n8n_executions",
  ]),
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = checkSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const result = await checkEntitlement(auth.context.workspaceId, parsed.data.feature);

    return NextResponse.json(
      {data: result, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
