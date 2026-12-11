import {NextRequest, NextResponse} from "next/server";
import {processDeliveryQueue, retryFailedDeliveries} from "@/lib/email/worker/delivery-worker";
import {processAutomationExecutions} from "@/lib/email/worker/automation-worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID();

  // Verify cron secret
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return NextResponse.json(
      {error: "Unauthorized"},
      {status: 401, headers: {"X-Request-Id": requestId}}
    );
  }

  const providedSecret = authHeader.slice(7);
  if (!CRON_SECRET || providedSecret !== CRON_SECRET) {
    return NextResponse.json(
      {error: "Invalid cron secret"},
      {status: 403, headers: {"X-Request-Id": requestId}}
    );
  }

  const action = request.nextUrl.searchParams.get("action") || "all";

  try {
    const results: Record<string, unknown> = {};

    if (action === "deliveries" || action === "all") {
      const deliveryResult = await processDeliveryQueue();
      results.deliveries = deliveryResult;
    }

    if (action === "retry" || action === "all") {
      const retryCount = await retryFailedDeliveries();
      results.retried = retryCount;
    }

    if (action === "automations" || action === "all") {
      const automationResult = await processAutomationExecutions();
      results.automations = automationResult;
    }

    return NextResponse.json(
      {success: true, results, timestamp: new Date().toISOString()},
      {headers: {"X-Request-Id": requestId}}
    );
  } catch (error) {
    console.error("Cron job error:", error);
    return NextResponse.json(
      {error: "Internal server error", details: error instanceof Error ? error.message : "Unknown"},
      {status: 500, headers: {"X-Request-Id": requestId}}
    );
  }
}
