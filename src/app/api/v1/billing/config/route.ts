import {NextResponse} from "next/server";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {
  getBillingConfiguration,
  upsertBillingConfiguration,
} from "@/lib/billing/billing-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const configSchema = z.object({
  billingEmail: z.string().email(),
  billingName: z.string().max(200).optional(),
  billingPhone: z.string().max(50).optional(),
  taxId: z.string().max(100).optional(),
  billingAddress: z.object({
    line1: z.string(),
    line2: z.string().optional(),
    city: z.string(),
    state: z.string().optional(),
    postalCode: z.string(),
    country: z.string().length(2),
  }).optional(),
  currency: z.string().length(3).default("USD"),
  taxExempt: z.boolean().default(false),
  taxExemptCertificate: z.string().optional(),
  taxCalculationEnabled: z.boolean().default(true),
  invoicePrefix: z.string().max(20).default("INV"),
  autoChargeInvoices: z.boolean().default(true),
  invoiceDueDays: z.number().int().min(1).max(365).default(30),
  paymentGracePeriodDays: z.number().int().min(0).max(90).default(7),
  cancellationGracePeriodDays: z.number().int().min(0).max(90).default(0),
  primaryProvider: z.enum(["PAYSTACK", "FLUTTERWAVE", "STRIPE"]).default("PAYSTACK"),
  paystackEnabled: z.boolean().default(false),
  flutterwaveEnabled: z.boolean().default(false),
  stripeEnabled: z.boolean().default(false),
  usageMeteringEnabled: z.boolean().default(true),
  usageRolloverEnabled: z.boolean().default(false),
  notifyOnPaymentFailure: z.boolean().default(true),
  notifyOnSubscriptionChange: z.boolean().default(true),
  notifyOnUsageLimit: z.boolean().default(true),
  notifyOnInvoiceDue: z.boolean().default(true),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const config = await getBillingConfiguration(auth.context.workspaceId);

    if (!config) {
      return apiErrorResponse("NOT_FOUND", "Billing configuration not found.", 404, requestId);
    }

    const {metadata, ...safeConfig} = config;

    return NextResponse.json(
      {data: safeConfig, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PUT(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = configSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const config = await upsertBillingConfiguration(auth.context.workspaceId, parsed.data);

    const {metadata, ...safeConfig} = config;

    return NextResponse.json(
      {data: safeConfig, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
