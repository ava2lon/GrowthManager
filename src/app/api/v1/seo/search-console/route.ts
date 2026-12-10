import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {authenticateApiKey} from "@/lib/api-key-auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:read");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const {searchParams} = new URL(request.url);
    const propertyId = searchParams.get("propertyId");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (propertyId) where.propertyId = propertyId;

    const connections = await db.searchConsoleConnection.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {createdAt: "desc"},
      include: {
        property: {select: {id: true, name: true, domain: true}},
      },
    });

    let nextCursor: string | null = null;
    if (connections.length > limit) {
      const nextConnection = connections.pop();
      nextCursor = nextConnection!.id;
    }

    return NextResponse.json(
      {
        data: connections.map((c) => ({
          id: c.id,
          propertyId: c.propertyId,
          property: c.property,
          googleAccountEmail: c.googleAccountEmail,
          isActive: c.isActive,
          lastSyncAt: c.lastSyncAt?.toISOString() || null,
          lastSyncError: c.lastSyncError,
          syncEnabled: c.syncEnabled,
          syncFrequencyHours: c.syncFrequencyHours,
          permissionLevel: c.permissionLevel,
          createdAt: c.createdAt.toISOString(),
          updatedAt: c.updatedAt.toISOString(),
        })),
        next_cursor: nextCursor,
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
