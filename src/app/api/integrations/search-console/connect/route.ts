import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {encrypt} from "@/lib/integration-crypto";
import {generateSearchConsoleOAuthUrl} from "@/lib/seo/search-console";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const context = await getWorkspaceContext();
    if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);

    const {searchParams} = new URL(request.url);
    const propertyId = searchParams.get("propertyId");

    if (!propertyId) {
      return apiErrorResponse("VALIDATION_ERROR", "Property ID is required.", 400, requestId);
    }

    const property = await db.sEOProperty.findFirst({
      where: {id: propertyId, workspaceId: context.workspace.id},
    });

    if (!property) {
      return apiErrorResponse("NOT_FOUND", "SEO property not found.", 404, requestId);
    }

    // Check if already connected
    const existing = await db.searchConsoleConnection.findUnique({
      where: {propertyId},
    });

    if (existing && existing.isActive) {
      return apiErrorResponse("CONFLICT", "Property already connected to Search Console.", 409, requestId);
    }

    // Generate state parameter with property ID
    const state = Buffer.from(JSON.stringify({propertyId, workspaceId: context.workspace.id})).toString("base64url");
    
    const authUrl = generateSearchConsoleOAuthUrl(state);

    return NextResponse.json(
      {data: {authUrl}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
