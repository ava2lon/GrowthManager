import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { getInboxItems, getUnreadCounts } from "@/lib/social-inbox/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  brandId: z.string().trim().max(128).optional(),
  socialAccountId: z.string().trim().max(128).optional(),
  provider: z.enum(["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "TIKTOK", "YOUTUBE", "PINTEREST", "THREADS", "SNAPCHAT", "REDDIT", "TELEGRAM"]).optional(),
  type: z.enum(["COMMENT", "MENTION", "MESSAGE", "REACTION", "REVIEW", "STORY_REPLY", "LIVE_CHAT"]).optional(),
  status: z.enum(["UNREAD", "READ", "OPEN", "RESOLVED", "ARCHIVED"]).optional(),
  assignedToUserId: z.string().trim().max(128).optional(),
  assignedToTeamId: z.string().trim().max(128).optional(),
  assignmentType: z.enum(["USER", "TEAM", "UNASSIGNED"]).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  search: z.string().trim().max(500).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["providerCreatedAt", "ingestedAt", "updatedAt"]).default("providerCreatedAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "social:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters", 400, requestId);
    }

    const result = await getInboxItems({
      workspaceId: auth.context.workspaceId,
      brandId: parsed.data.brandId,
      socialAccountId: parsed.data.socialAccountId,
      provider: parsed.data.provider,
      type: parsed.data.type,
      status: parsed.data.status,
      assignedToUserId: parsed.data.assignedToUserId,
      assignedToTeamId: parsed.data.assignedToTeamId,
      assignmentType: parsed.data.assignmentType,
      dateFrom: parsed.data.dateFrom ? new Date(parsed.data.dateFrom) : undefined,
      dateTo: parsed.data.dateTo ? new Date(parsed.data.dateTo) : undefined,
      search: parsed.data.search,
      page: parsed.data.page,
      limit: parsed.data.limit,
      sortBy: parsed.data.sortBy,
      sortOrder: parsed.data.sortOrder,
    });

    return NextResponse.json(
      { data: result.data, pagination: result.pagination, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
