import {NextRequest, NextResponse} from "next/server";
import {db} from "@/lib/db";
import {getEmailProvider} from "@/lib/email/providers";
import {processEmailWebhook} from "@/lib/email/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 256 * 1024; // 256 KB

async function readBoundedBody(request: Request, maxBytes: number): Promise<string | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      await request.body?.cancel().catch(() => undefined);
      return null;
    }
  }

  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(body);
}

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();

  try {
    // Get signature from headers
    const signature = request.headers.get("resend-signature") || request.headers.get("x-resend-signature");
    const rawBody = await readBoundedBody(request, MAX_BODY_BYTES);

    if (rawBody === null) {
      return NextResponse.json({error: "Request body too large"}, {status: 413});
    }

    // Parse payload
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({error: "Invalid JSON"}, {status: 400});
    }

    // Find the Resend integration for this workspace
    // The webhook doesn't include workspace ID, so we need to find it
    // In a real implementation, you'd use the message ID or email to find the workspace
    // For now, we'll find the integration by checking all connected Resend integrations

    const integrations = await db.integration.findMany({
      where: {provider: "resend", status: "CONNECTED", credentialsEncrypted: {not: null}},
      select: {id: true, workspaceId: true, credentialsEncrypted: true},
    });

    if (integrations.length === 0) {
      return NextResponse.json({error: "No Resend integration configured"}, {status: 404});
    }

    // Process the webhook for all workspaces that have Resend connected
    // and match the email to a delivery record
    const events = Array.isArray(payload) ? payload : [payload];

    for (const event of events) {
      if (!event || typeof event !== "object") continue;

      const eventData = event as {
        type: string;
        data?: {
          email?: string;
          message_id?: string;
          from?: string;
          to?: string[];
          subject?: string;
        };
        created_at?: string;
      };

      const email = eventData.data?.email || eventData.data?.to?.[0];
      const messageId = eventData.data?.message_id;
      const timestamp = eventData.created_at ? new Date(eventData.created_at) : new Date();

      if (!email) continue;

      // Find the workspace by matching the email to a delivery
      const delivery = await db.emailDelivery.findFirst({
        where: {
          contact: {email: email.toLowerCase()},
          OR: [
            {providerMessageId: messageId},
            {status: {in: ["QUEUED", "SENDING", "SENT", "DELIVERED"]}},
          ],
        },
        select: {workspaceId: true, campaignId: true, contactId: true, id: true},
        orderBy: {createdAt: "desc"},
      });

      if (!delivery) continue;

      // Verify this workspace has a Resend integration
      const integration = await db.integration.findFirst({
        where: {workspaceId: delivery.workspaceId, provider: "resend", status: "CONNECTED"},
        select: {id: true},
      });

      if (!integration) continue;

      // Process the webhook event
      await processEmailWebhook(
        delivery.workspaceId,
        integration.id,
        eventData.type,
        email,
        messageId,
        timestamp,
        event
      );
    }

    return NextResponse.json({received: true}, {status: 200, headers: {"X-Request-Id": requestId}});
  } catch (error) {
    console.error("Resend webhook error:", error);
    return NextResponse.json({error: "Internal server error"}, {status: 500, headers: {"X-Request-Id": requestId}});
  }
}
