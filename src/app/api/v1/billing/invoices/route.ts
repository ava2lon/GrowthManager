import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["DRAFT", "OPEN", "PAID", "VOID", "UNCOLLECTIBLE", "PAST_DUE"]).optional(),
  subscriptionId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  page: z.coerce.number().int().min(1).default(1),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const {status, subscriptionId, limit, page} = query.data;

    const where: Record<string, unknown> = {
      workspaceId: auth.context.workspaceId,
    };

    if (status) where.status = status;
    if (subscriptionId) where.subscriptionId = subscriptionId;

    const [invoices, total] = await Promise.all([
      db.invoice.findMany({
        where,
        orderBy: {createdAt: "desc"},
        skip: (page - 1) * limit,
        take: limit,
        include: {
          lineItems: {orderBy: {sortOrder: "asc"}},
          subscription: {select: {id: true, billingPlan: {select: {name: true}}}},
        },
      }),
      db.invoice.count({where}),
    ]);

    return NextResponse.json(
      {
        data: invoices,
        meta: {page, limit, total, totalPages: Math.ceil(total / limit)},
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
