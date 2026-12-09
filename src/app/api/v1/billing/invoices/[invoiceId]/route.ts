import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  {params}: {params: Promise<{invoiceId: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const {invoiceId} = await params;

    const invoice = await db.invoice.findFirst({
      where: {
        id: invoiceId,
        workspaceId: auth.context.workspaceId,
      },
      include: {
        lineItems: {orderBy: {sortOrder: "asc"}},
        subscription: {select: {id: true, billingPlan: {select: {name: true}}}},
        transactions: {orderBy: {initiatedAt: "desc"}},
        customer: true,
      },
    });

    if (!invoice) {
      return apiErrorResponse("NOT_FOUND", "Invoice not found.", 404, requestId);
    }

    return NextResponse.json(
      {data: invoice, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
