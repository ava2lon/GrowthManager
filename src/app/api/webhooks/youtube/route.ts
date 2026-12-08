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
  // YouTube PubSubHubbub verification
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const challenge = url.searchParams.get("hub.challenge");
  const verifyToken = url.searchParams.get("hub.verify_token");
  
  const expectedToken = process.env.YOUTUBE_WEBHOOK_VERIFY_TOKEN;
  
  if (mode === "subscribe" && challenge && verifyToken === expectedToken) {
    return new Response(challenge, { status: 200 });
  }
  
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json") && !contentType.startsWith("application/atom+xml") && !contentType.startsWith("text/xml")) {
    return NextResponse.json({ error: "unsupported_media_type" }, { status: 415 });
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) return NextResponse.json({ error: "payload_too_large" }, { status: 413 });

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });

  try {
    const events = await processWebhookPayload("youtube", rawBody, headers);
    
    // YouTube events reference videoId or channelId - we need to map to social accounts
    const eventsByAccount = new Map<string, typeof events>();
    for (const event of events) {
      const accountId = event.socialAccountId;
      const existing = eventsByAccount.get(accountId) ?? [];
      existing.push(event);
      eventsByAccount.set(accountId, existing);
    }

    for (const [accountId, accountEvents] of eventsByAccount) {
      // For YouTube, the accountId might be a videoId or channelId
      // Try to find by providerUserId (channel ID)
      const socialAccount = await db.socialAccount.findFirst({
        where: { 
          providerUserId: accountId, 
          provider: "YOUTUBE", 
          status: "CONNECTED" 
        },
        select: { id: true, workspaceId: true },
      });

      // Also try finding by metadata channelId
      if (!socialAccount) {
        const accounts = await db.socialAccount.findMany({
          where: { provider: "YOUTUBE", status: "CONNECTED" },
          select: { id: true, workspaceId: true, metadata: true },
        });
        for (const acc of accounts) {
          const meta = acc.metadata as Record<string, unknown> | null;
          if (meta?.channelId === accountId) {
            // Found matching account
            for (const event of accountEvents) {
              event.socialAccountId = acc.id;
            }
            await ingestInboxEvents(acc.workspaceId, accountEvents);
            break;
          }
        }
      } else if (socialAccount) {
        for (const event of accountEvents) {
          event.socialAccountId = socialAccount.id;
        }
        await ingestInboxEvents(socialAccount.workspaceId, accountEvents);
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("YouTube webhook error:", error);
    return NextResponse.json({ error: "webhook_processing_failed" }, { status: 500 });
  }
}
