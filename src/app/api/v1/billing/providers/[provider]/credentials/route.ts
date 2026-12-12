import {NextResponse} from "next/server";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import type { PaymentProvider } from "@/lib/billing/providers/types";
import {
  saveProviderCredentials,
  getProviderCredentials,
} from "@/lib/billing/billing-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paystackSchema = z.object({
  secretKey: z.string().min(1),
  publicKey: z.string().min(1),
  webhookSecret: z.string().min(1),
});

const flutterwaveSchema = z.object({
  secretKey: z.string().min(1),
  publicKey: z.string().min(1),
  webhookSecret: z.string().min(1),
  encryptionKey: z.string().optional(),
});

const stripeSchema = z.object({
  secretKey: z.string().min(1),
  publishableKey: z.string().min(1),
  webhookSecret: z.string().min(1),
  apiVersion: z.string().optional(),
});

export async function PUT(
  request: Request,
  {params}: {params: Promise<{provider: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const {provider} = await params;
    const providerResult = z.enum(["PAYSTACK", "FLUTTERWAVE", "STRIPE"]).safeParse(provider.toUpperCase());
    if (!providerResult.success) {
      return apiErrorResponse("NOT_FOUND", "Unknown provider.", 404, requestId);
    }
    const providerUpper = providerResult.data;

    const body = await request.json();

    let parsed;
    switch (providerUpper) {
      case "PAYSTACK":
        parsed = paystackSchema.safeParse(body);
        break;
      case "FLUTTERWAVE":
        parsed = flutterwaveSchema.safeParse(body);
        break;
      case "STRIPE":
        parsed = stripeSchema.safeParse(body);
        break;
    }

    if (!parsed?.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid credentials format.", 400, requestId);

    await saveProviderCredentials(auth.context.workspaceId, providerResult.data as PaymentProvider, parsed.data);

    return NextResponse.json(
      {success: true, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function GET(
  request: Request,
  {params}: {params: Promise<{provider: string}>}
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const {provider} = await params;
    const providerResult = z.enum(["PAYSTACK", "FLUTTERWAVE", "STRIPE"]).safeParse(provider.toUpperCase());

    if (!providerResult.success) {
      return apiErrorResponse("NOT_FOUND", "Unknown provider.", 404, requestId);
    }

    const credentials = await getProviderCredentials(auth.context.workspaceId, providerResult.data as PaymentProvider);

    if (!credentials) {
      return apiErrorResponse("NOT_FOUND", "Provider credentials not configured.", 404, requestId);
    }

    // Return masked credentials (only show last 4 chars of secret keys)
    const masked: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      if (typeof value === "string") {
        if (key.toLowerCase().includes("key") || key.toLowerCase().includes("secret")) {
          masked[key] = value.length > 4 ? `****${value.slice(-4)}` : "****";
        } else {
          masked[key] = value;
        }
      }
    }

    return NextResponse.json(
      {data: masked, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
