import {NextResponse} from "next/server";
import {z} from "zod";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {encrypt} from "@/lib/integration-crypto";
import {exchangeSearchConsoleCode, createSearchConsoleClient} from "@/lib/seo/search-console";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const {searchParams} = new URL(request.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (error) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=${encodeURIComponent(error)}`);
    }

    if (!code || !state) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=missing_parameters`);
    }

    let stateData: {propertyId: string; workspaceId: string};
    try {
      stateData = JSON.parse(Buffer.from(state, "base64url").toString());
    } catch {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=invalid_state`);
    }

    const {propertyId, workspaceId} = stateData;

    // Verify property exists and belongs to workspace
    const property = await db.sEOProperty.findFirst({
      where: {id: propertyId, workspaceId},
    });

    if (!property) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=property_not_found`);
    }

    // Exchange code for tokens
    const tokens = await exchangeSearchConsoleCode(code);

    // Get Search Console sites to find the matching property
    const sitesResponse = await fetch("https://www.googleapis.com/webmasters/v3/sites", {
      headers: {"Authorization": `Bearer ${tokens.access_token}`},
    });

    if (!sitesResponse.ok) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=api_error`);
    }

    const sitesPayload = z.object({siteEntry: z.array(z.object({siteUrl: z.string(), permissionLevel: z.string()}))}).passthrough().safeParse(await sitesResponse.json());
    if (!sitesPayload.success) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=invalid_api_response`);
    }
    const sites = sitesPayload.data.siteEntry;

    // Find matching site
    const matchingSite = sites.find((s) => 
      s.siteUrl.includes(property.domain) && s.permissionLevel !== "siteUnverifiedUser"
    );

    if (!matchingSite) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=property_not_verified`);
    }

    // Encrypt tokens
    const accessTokenEncrypted = encrypt(tokens.access_token);
    const refreshTokenEncrypted = encrypt(tokens.refresh_token);
    const tokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);

    // Create or update connection
    await db.searchConsoleConnection.upsert({
      where: {propertyId},
      create: {
        propertyId,
        workspaceId,
        googleAccountEmail: "", // Would be obtained from userinfo endpoint
        accessTokenEncrypted,
        refreshTokenEncrypted,
        tokenExpiresAt,
        scopes: tokens.scope.split(" "),
        propertyIdGoogle: matchingSite.siteUrl,
        permissionLevel: matchingSite.permissionLevel === "siteOwner" ? "OWNER" : 
                        matchingSite.permissionLevel === "siteFullUser" ? "FULL" : "RESTRICTED",
        isActive: true,
        syncEnabled: true,
        syncFrequencyHours: 24,
      },
      update: {
        googleAccountEmail: "",
        accessTokenEncrypted,
        refreshTokenEncrypted,
        tokenExpiresAt,
        scopes: tokens.scope.split(" "),
        propertyIdGoogle: matchingSite.siteUrl,
        permissionLevel: matchingSite.permissionLevel === "siteOwner" ? "OWNER" : 
                        matchingSite.permissionLevel === "siteFullUser" ? "FULL" : "RESTRICTED",
        isActive: true,
        syncEnabled: true,
        syncFrequencyHours: 24,
        lastSyncError: null,
      },
    });

    // Update property with Search Console property ID
    await db.sEOProperty.update({
      where: {id: propertyId},
      data: {
        searchConsolePropertyId: matchingSite.siteUrl,
        verificationStatus: "VERIFIED",
        lastVerifiedAt: new Date(),
      },
    });

    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?connected=search-console`);
  } catch {
    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/dashboard/seo/integrations?error=callback_failed`);
  }
}
