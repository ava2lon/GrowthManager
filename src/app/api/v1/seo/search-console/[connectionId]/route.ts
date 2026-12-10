import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {syncSearchConsolePerformance} from "@/lib/seo/search-console";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

async function readBody(request: Request): Promise<string> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 16 * 1024) {
        await reader.cancel().catch(() => undefined);
        throw new Error("Request body too large");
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

export async function GET(
  request: Request,
  {params}: {params: Promise<{connectionId: string}>}
) {
  const requestId = createRequestId();
  try {
    const {connectionId} = await params;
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

    const connection = await db.searchConsoleConnection.findFirst({
      where: {id: connectionId, workspaceId},
      include: {
        property: {select: {id: true, name: true, domain: true}},
        _count: {select: {performanceRecords: true}},
      },
    });

    if (!connection) {
      return apiErrorResponse("NOT_FOUND", "Search Console connection not found.", 404, requestId);
    }

    return NextResponse.json(
      {
        data: {
          id: connection.id,
          propertyId: connection.propertyId,
          property: connection.property,
          googleAccountEmail: connection.googleAccountEmail,
          isActive: connection.isActive,
          lastSyncAt: connection.lastSyncAt?.toISOString() || null,
          lastSyncError: connection.lastSyncError,
          syncEnabled: connection.syncEnabled,
          syncFrequencyHours: connection.syncFrequencyHours,
          permissionLevel: connection.permissionLevel,
          performanceRecordCount: connection._count.performanceRecords,
          createdAt: connection.createdAt.toISOString(),
          updatedAt: connection.updatedAt.toISOString(),
        },
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function PATCH(
  request: Request,
  {params}: {params: Promise<{connectionId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {connectionId} = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    const bodyText = await readBody(request);
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch {
      return apiErrorResponse("VALIDATION_ERROR", "A valid JSON request body is required.", 400, requestId);
    }

    const {syncEnabled, syncFrequencyHours} = parsedBody as {syncEnabled?: boolean; syncFrequencyHours?: number};

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "PATCH", route: `/api/v1/seo/search-console/${connectionId}`, requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const connection = await db.$transaction(async (tx) => {
      const existing = await tx.searchConsoleConnection.findFirst({
        where: {id: connectionId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      const updated = await tx.searchConsoleConnection.update({
        where: {id: connectionId},
        data: {syncEnabled, syncFrequencyHours},
        select: {id: true, propertyId: true, workspaceId: true, googleAccountEmail: true, isActive: true, lastSyncAt: true, lastSyncError: true, syncEnabled: true, syncFrequencyHours: true, permissionLevel: true, createdAt: true, updatedAt: true},
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "search_console_connection.updated",
          entityType: "SearchConsoleConnection",
          entityId: connectionId,
          metadata: {changes: {syncEnabled, syncFrequencyHours}, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString()}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }

      return updated;
    });

    if ((connection as any) === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "Search Console connection not found.", 404, requestId);
    }

    return NextResponse.json(
      {data: {...connection, createdAt: connection.createdAt.toISOString(), updatedAt: connection.updatedAt.toISOString()}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "Search Console connection not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  {params}: {params: Promise<{connectionId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {connectionId} = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;
    let userId: string | null = null;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
      userId = context.userId;
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/seo/search-console/${connectionId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    await db.$transaction(async (tx) => {
      const existing = await tx.searchConsoleConnection.findFirst({
        where: {id: connectionId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      await tx.searchConsoleConnection.delete({where: {id: connectionId}});

      // Update property verification status
      await tx.sEOProperty.update({
        where: {id: existing.propertyId},
        data: {verificationStatus: "PENDING", searchConsolePropertyId: null},
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "search_console_connection.deleted",
          entityType: "SearchConsoleConnection",
          entityId: connectionId,
          metadata: {source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {id: connectionId, deleted: true}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      {data: {id: connectionId, deleted: true}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "Search Console connection not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(
  request: Request,
  {params}: {params: Promise<{connectionId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {connectionId} = await params;
    const bearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
    let workspaceId: string;

    if (bearer) {
      const auth = await authenticateApiKey(request, "seo:write");
      if (!auth.context) return auth.response;
      workspaceId = auth.context.workspaceId;
    } else {
      const context = await getWorkspaceContext();
      if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);
      workspaceId = context.workspace.id;
    }

    const {searchParams} = new URL(request.url);
    const action = searchParams.get("action");

    if (action !== "sync") {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid action. Use ?action=sync", 400, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: `/api/v1/seo/search-console/${connectionId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const connection = await db.searchConsoleConnection.findFirst({
      where: {id: connectionId, workspaceId},
      include: {property: {select: {id: true}}},
    });

    if (!connection) {
      return apiErrorResponse("NOT_FOUND", "Search Console connection not found.", 404, requestId);
    }

    if (!connection.isActive) {
      return apiErrorResponse("CONFLICT", "Search Console connection is not active.", 409, requestId);
    }

    // Sync last 30 days
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30);

    const result = await syncSearchConsolePerformance(connection.propertyId, startDate, endDate);

    return NextResponse.json(
      {data: {synced: result.synced, errors: result.errors}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    return internalApiErrorResponse(requestId);
  }
}
