import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { 
  PROVIDER_CAPABILITIES, 
  getSupportedContentTypes, 
  getSchedulingSupport, 
  getMediaConstraints,
  getAnalyticsMetrics,
  validateMediaForProvider,
  validateTextForProvider
} from "@/lib/social-publishing/complete-publishing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "social:read");
    if (!auth.context) return auth.response;

    const { provider } = await params;
    const normalizedProvider = provider.toUpperCase();
    const providerEnum = Object.values(SocialProvider).find((candidate) => candidate === normalizedProvider);

    if (!providerEnum || !PROVIDER_CAPABILITIES[normalizedProvider]) {
      return apiErrorResponse("NOT_FOUND", `Provider ${provider} not found`, 404, requestId);
    }

    // Get connected accounts for this provider in the workspace
    const accounts = await db.socialAccount.findMany({
      where: { workspaceId: auth.context.workspaceId, provider: providerEnum, status: "CONNECTED" },
      select: { id: true, accountName: true, providerUserId: true, scopes: true, metadata: true },
    });

    const capabilities = PROVIDER_CAPABILITIES[normalizedProvider];
    const contentTypes = getSupportedContentTypes(normalizedProvider);
    const scheduling = getSchedulingSupport(normalizedProvider);
    const constraints = getMediaConstraints(normalizedProvider);
    const analytics = getAnalyticsMetrics(normalizedProvider);

    return NextResponse.json(
      { 
        data: {
          provider: normalizedProvider,
          capabilities,
          contentTypes,
          scheduling,
          constraints,
          analytics,
          connectedAccounts: accounts.map(acc => ({
            id: acc.id,
            accountName: acc.accountName,
            providerUserId: acc.providerUserId,
            scopes: acc.scopes,
          })),
        }, 
        request_id: requestId 
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
