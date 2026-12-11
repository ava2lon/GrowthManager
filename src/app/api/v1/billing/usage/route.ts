import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {getUsageSummary, recordUsage, checkEntitlement} from "@/lib/billing/billing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  metric: z.string().optional(),
  period: z.enum(["current", "previous", "all"]).default("current"),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const summary = await getUsageSummary(auth.context.workspaceId);

    return NextResponse.json(
      {data: summary, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

const recordUsageSchema = z.object({
  metric: z.enum([
    "SOCIAL_ACCOUNTS",
    "PUBLISHED_POSTS",
    "AI_GENERATIONS",
    "TEAM_MEMBERS",
    "WEBSITES",
    "TRACKED_EVENTS",
    "CRM_CONTACTS",
    "CRM_LEADS",
    "EMAIL_SENDS",
    "API_REQUESTS",
    "STORAGE_GB",
    "N8N_INTEGRATIONS",
    "N8N_EXECUTIONS",
  ]),
  quantity: z.number().int().min(1).default(1),
  referenceId: z.string().optional(),
  referenceType: z.string().optional(),
  idempotencyKey: z.string().min(8).max(128),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = recordUsageSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const result = await recordUsage({
      workspaceId: auth.context.workspaceId,
      ...parsed.data,
    });

    if (!result.success) {
      return apiErrorResponse("INTERNAL_ERROR", result.error ?? "Failed to record usage", 400, requestId);
    }

    return NextResponse.json(
      {success: true, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
