import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {getProvider} from "@/lib/billing/providers";
import {processFlutterwaveWebhook} from "@/lib/billing/webhook-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 256 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toIdentifier(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (isRecord(value)) return toIdentifier(value.id);
  return null;
}

async function readBoundedBody(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), total).toString("utf8");
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({error: "Unsupported content type"}, {status: 415});
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({error: "Payload too large"}, {status: 413});
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) return NextResponse.json({error: "Payload too large"}, {status: 413});

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({error: "Invalid payload"}, {status: 400});
  }

  const payloadObject = isRecord(payload) ? payload : {};
  const data = isRecord(payloadObject.data) ? payloadObject.data : {};
  const eventType = payloadObject.event;
  if (typeof eventType !== "string" || eventType.length === 0) {
    return NextResponse.json({error: "Invalid event"}, {status: 400});
  }

  const providerEventId = toIdentifier(data.id) ?? toIdentifier(data.flw_ref) ?? `flutterwave_${Date.now()}`;
  const signature = request.headers.get("verif-hash");

  // Verify signature if we can find the workspace
  let workspaceId: string | null = null;
  const customer = isRecord(data.customer) ? data.customer : {};
  const customerId = toIdentifier(customer.id) ?? toIdentifier(data.customer_id);
  if (customerId) {
    const customer = await db.billingCustomer.findFirst({
      where: {provider: "FLUTTERWAVE", providerCustomerId: customerId.toString()},
      select: {workspaceId: true},
    });
    workspaceId = customer?.workspaceId ?? null;
  }

  if (workspaceId && signature) {
    try {
      const provider = await getProvider(workspaceId, "FLUTTERWAVE");
      const verified = provider.verifyWebhookSignature(rawBody, signature);
      if (!verified) {
        return NextResponse.json({error: "Unauthorized"}, {status: 401});
      }
    } catch {
      console.warn("Flutterwave provider not configured for workspace, skipping signature verification");
    }
  }

  const result = await processFlutterwaveWebhook(workspaceId, eventType, payload, providerEventId);

  if (!result.success) {
    return NextResponse.json({error: result.error}, {status: 500});
  }

  return NextResponse.json({received: true});
}
