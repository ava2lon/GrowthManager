import {encrypt, decrypt} from "@/lib/integration-crypto";
import {db} from "@/lib/db";

export interface SearchConsoleTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
}

export interface SearchConsoleSite {
  siteUrl: string;
  permissionLevel: "siteOwner" | "siteFullUser" | "siteRestrictedUser" | "siteUnverifiedUser";
}

export interface SearchConsoleSitemap {
  path: string;
  lastSubmitted: string;
  isPending: boolean;
  isSitemapsIndex: boolean;
  type: string;
  lastDownloaded: string;
  warnings: number;
  errors: number;
  contents: SearchConsoleSitemapContent[];
}

export interface SearchConsoleSitemapContent {
  type: string;
  submitted: number;
  indexed: number;
}

export interface SearchConsoleSearchAnalyticsQueryRequest {
  siteUrl: string;
  startDate: string;
  endDate: string;
  dimensions?: ("query" | "page" | "country" | "device" | "searchAppearance")[];
  dimensionFilterGroups?: SearchConsoleDimensionFilterGroup[];
  rowLimit?: number;
  startRow?: number;
}

export interface SearchConsoleDimensionFilterGroup {
  filters: SearchConsoleDimensionFilter[];
}

export interface SearchConsoleDimensionFilter {
  dimension: "query" | "page" | "country" | "device" | "searchAppearance";
  operator: "equals" | "notEquals" | "contains" | "notContains" | "matchingRegex";
  expression: string;
}

export interface SearchConsoleSearchAnalyticsResponse {
  rows: SearchConsoleSearchAnalyticsRow[];
  responseAggregationType: "byProperty" | "byPage";
}

export interface SearchConsoleSearchAnalyticsRow {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchConsoleUrlInspectionRequest {
  siteUrl: string;
  url: string;
}

export interface SearchConsoleUrlInspectionResponse {
  inspectionResult: {
    inspectionResultLink: string;
    indexStatusResult: {
      verdict: string;
      coverageState: string;
      robotsTxtState: string;
      indexingState: string;
      lastCrawlTime: string;
      pageFetchState: string;
      googleCanonical: string;
      userCanonical: string;
      referringUrls: string[];
      sitemap: string;
    };
    mobileUsabilityResult?: {
      verdict: string;
      issues: {message: string}[];
    };
    richResultsResult?: {
      verdict: string;
      detectedItems: unknown[];
    };
  };
}

const SEARCH_CONSOLE_API_BASE = "https://www.googleapis.com/webmasters/v3";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

export class SearchConsoleClient {
  private accessToken: string;
  private refreshToken: string;
  private tokenExpiresAt: Date;

  constructor(
    accessTokenEncrypted: string,
    refreshTokenEncrypted: string,
    tokenExpiresAt: Date
  ) {
    this.accessToken = decrypt(accessTokenEncrypted);
    this.refreshToken = decrypt(refreshTokenEncrypted);
    this.tokenExpiresAt = tokenExpiresAt;
  }

  private async ensureValidToken(): Promise<string> {
    if (new Date() >= this.tokenExpiresAt) {
      await this.refreshAccessToken();
    }
    return this.accessToken;
  }

  private async refreshAccessToken(): Promise<void> {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: this.refreshToken,
      grant_type: "refresh_token",
    });

    const response = await fetch(OAUTH_TOKEN_URL, {
      method: "POST",
      headers: {"Content-Type": "application/x-www-form-urlencoded"},
      body: params.toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to refresh Search Console token: ${error}`);
    }

    const data: SearchConsoleTokenResponse = await response.json();
    this.accessToken = data.access_token;
    this.tokenExpiresAt = new Date(Date.now() + data.expires_in * 1000);

    // Note: In production, you'd update the encrypted tokens in the database here
    // This requires passing a callback or using a different pattern
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = await this.ensureValidToken();
    
    const response = await fetch(`${SEARCH_CONSOLE_API_BASE}${path}`, {
      ...options,
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    if (response.status === 401) {
      // Token might have expired, try refresh once
      await this.refreshAccessToken();
      const newToken = this.accessToken;
      
      const retryResponse = await fetch(`${SEARCH_CONSOLE_API_BASE}${path}`, {
        ...options,
        headers: {
          "Authorization": `Bearer ${newToken}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      if (!retryResponse.ok) {
        const error = await retryResponse.text();
        throw new Error(`Search Console API error: ${retryResponse.status} - ${error}`);
      }

      return retryResponse.json();
    }

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Search Console API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async listSites(): Promise<SearchConsoleSite[]> {
    const response = await this.request<{siteEntry: SearchConsoleSite[]}>("/sites");
    return response.siteEntry || [];
  }

  async addSite(siteUrl: string): Promise<void> {
    await this.request("/sites", {
      method: "PUT",
      body: JSON.stringify({siteUrl}),
    });
  }

  async deleteSite(siteUrl: string): Promise<void> {
    await this.request(`/sites/${encodeURIComponent(siteUrl)}`, {
      method: "DELETE",
    });
  }

  async getSitemaps(siteUrl: string): Promise<SearchConsoleSitemap[]> {
    const response = await this.request<{sitemap: SearchConsoleSitemap[]}>(`/sites/${encodeURIComponent(siteUrl)}/sitemaps`);
    return response.sitemap || [];
  }

  async submitSitemap(siteUrl: string, feedPath: string): Promise<void> {
    await this.request(`/sites/${encodeURIComponent(siteUrl)}/sitemaps`, {
      method: "PUT",
      body: JSON.stringify({feedpath: feedPath}),
    });
  }

  async deleteSitemap(siteUrl: string, feedPath: string): Promise<void> {
    await this.request(`/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(feedPath)}`, {
      method: "DELETE",
    });
  }

  async querySearchAnalytics(
    request: SearchConsoleSearchAnalyticsQueryRequest
  ): Promise<SearchConsoleSearchAnalyticsResponse> {
    return this.request("/searchAnalytics/query", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async inspectUrl(request: SearchConsoleUrlInspectionRequest): Promise<SearchConsoleUrlInspectionResponse> {
    return this.request("/urlInspection/index:inspect", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }
}

export async function createSearchConsoleClient(
  propertyId: string
): Promise<SearchConsoleClient | null> {
  const connection = await db.searchConsoleConnection.findUnique({
    where: {propertyId},
    select: {
      accessTokenEncrypted: true,
      refreshTokenEncrypted: true,
      tokenExpiresAt: true,
      isActive: true,
    },
  });

  if (!connection || !connection.isActive) {
    return null;
  }

  return new SearchConsoleClient(
    connection.accessTokenEncrypted,
    connection.refreshTokenEncrypted,
    connection.tokenExpiresAt
  );
}

export async function syncSearchConsolePerformance(
  propertyId: string,
  startDate: Date,
  endDate: Date
): Promise<{synced: number; errors: number}> {
  const client = await createSearchConsoleClient(propertyId);
  if (!client) {
    throw new Error("Search Console connection not found or inactive");
  }

  const property = await db.sEOProperty.findUnique({
    where: {id: propertyId},
    select: {workspaceId: true, domain: true, searchConsolePropertyId: true},
  });

  if (!property || !property.searchConsolePropertyId) {
    throw new Error("Property not linked to Search Console");
  }

  let synced = 0;
  let errors = 0;
  let startRow = 0;
  const rowLimit = 25000; // API limit

  while (true) {
    try {
      const response = await client.querySearchAnalytics({
        siteUrl: property.searchConsolePropertyId,
        startDate: startDate.toISOString().split("T")[0],
        endDate: endDate.toISOString().split("T")[0],
        dimensions: ["query", "page", "country", "device"],
        rowLimit,
        startRow,
      });

      if (!response.rows || response.rows.length === 0) {
        break;
      }

      for (const row of response.rows) {
        const [query, page, country, device] = row.keys;
        
        await db.searchPerformanceRecord.upsert({
          where: {
            connectionId_date_query_page_country_device_searchType: {
              connectionId: (await db.searchConsoleConnection.findUnique({where: {propertyId}, select: {id: true}}))!.id,
              date: new Date(startDate),
              query,
              page,
              country: country || "USA",
              device: device?.toUpperCase() || "DESKTOP",
              searchType: "WEB",
            },
          },
          create: {
            connectionId: (await db.searchConsoleConnection.findUnique({where: {propertyId}, select: {id: true}}))!.id,
            workspaceId: property.workspaceId,
            date: new Date(startDate),
            query,
            page,
            country: country || "USA",
            device: device?.toUpperCase() || "DESKTOP",
            searchType: "WEB",
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: row.ctr,
            position: row.position,
          },
          update: {
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: row.ctr,
            position: row.position,
          },
        });
        synced++;
      }

      if (response.rows.length < rowLimit) {
        break;
      }

      startRow += rowLimit;
    } catch (error) {
      errors++;
      console.error("Search Console sync error:", error);
      break;
    }
  }

  // Update last sync time
  await db.searchConsoleConnection.update({
    where: {propertyId},
    data: {lastSyncAt: new Date(), lastSyncError: errors > 0 ? "Partial sync completed with errors" : null},
  });

  return {synced, errors};
}

export function generateSearchConsoleOAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/integrations/search-console/callback`,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/webmasters",
    access_type: "offline",
    prompt: "consent",
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeSearchConsoleCode(code: string): Promise<SearchConsoleTokenResponse> {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    code,
    grant_type: "authorization_code",
    redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/integrations/search-console/callback`,
  });

  const response = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to exchange Search Console code: ${error}`);
  }

  return response.json();
}
