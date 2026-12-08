import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { processWebhookPayload, ingestInboxEvents } from "@/lib/social-inbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;

async function readBoundedBody(request: Request): Promise<string | null> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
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
  return Buffer.concat(chunks).toString("utf8");
}

export async function GET(request: Request) {
  // X CRC check for webhook registration
  const url = new URL(request.url);
  const crcToken = url.searchParams.get("crc_token");
  
  if (crcToken && process.env.X_CONSUMER_SECRET) {
    const crypto = await import("node:crypto");
    const hmac = crypto.createHmac("sha256", process.env.X_CONSUMER_SECRET);
    hmac.update(crcToken);
    const responseToken = "sha256=" + hmac.digest("base64");
    return NextResponse.json({ response_token: responseToken });
  }
  
  return NextResponse.json({ error: "CRC check failed" }, { status: 400 });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "unsupported_media_type" }, { status: 415 });
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) return NextResponse.json({ error: "payload_too_large" }, { status: 413 });

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });

  try {
    const events = await processWebhookPayload("x", rawBody, headers);
    
    // Group events by social account (user ID)
    const eventsByAccount = new Map<string, typeof events>();
    for (const event of events) {
      const accountId = event.socialAccountId;
      const existing = eventsByAccount.get(accountId) ?? [];
      existing.push(event);
      eventsByAccount.set(accountId, existing);
    }

    // Ingest events per workspace
    for (const [accountId, accountEvents] of eventsByAccount) {
      const socialAccount = await db.socialAccount.findFirst({
        where: { providerUserId: accountId, provider: "X", status: "CONNECTED" },
        select: { id: true, workspaceId: true },
      });

      if (socialAccount) {
        for (const event of accountEvents) {
          event.socialAccountId = socialAccount.id;
        }
        await ingestInboxEvents(socialAccount.workspaceId, accountEvents);
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("X webhook error:", error);
    return NextResponse.json({ error: "webhook_processing_failed" }, { status: 500 });
  }
}
