import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoReportCreateSchema} from "@/lib/seo/validation";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency, releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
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
    const projectId = searchParams.get("projectId");
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const cursor = searchParams.get("cursor");

    const where: Record<string, unknown> = {workspaceId};
    if (projectId) where.projectId = projectId;
    if (type) where.type = type;
    if (status) where.status = status;

    const reports = await db.sEOReport.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {createdAt: "desc"},
      include: {
        project: {select: {id: true, name: true}},
      },
    });

    let nextCursor: string | null = null;
    if (reports.length > limit) {
      const nextReport = reports.pop();
      nextCursor = nextReport!.id;
    }

    return NextResponse.json(
      {
        data: reports.map((r) => ({
          id: r.id,
          projectId: r.projectId,
          project: r.project,
          name: r.name,
          type: r.type,
          status: r.status,
          description: r.description,
          config: r.config,
          filters: r.filters,
          fileUrl: r.fileUrl,
          fileSize: r.fileSize,
          generatedAt: r.generatedAt?.toISOString() || null,
          expiresAt: r.expiresAt?.toISOString() || null,
          errorMessage: r.errorMessage,
          scheduledCron: r.scheduledCron,
          lastSentAt: r.lastSentAt?.toISOString() || null,
          createdBy: r.createdBy,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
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

export async function POST(request: Request) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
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

    const parsed = seoReportCreateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid report details.", 400, requestId);
    }

    // Verify project belongs to workspace
    const project = await db.sEOProject.findFirst({
      where: {id: parsed.data.projectId, workspaceId},
    });
    if (!project) {
      return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "POST", route: "/api/v1/seo/reports", requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const report = await db.$transaction(async (tx) => {
      const created = await tx.sEOReport.create({
        data: {
          projectId: parsed.data.projectId,
          workspaceId,
          name: parsed.data.name,
          type: parsed.data.type,
          description: parsed.data.description,
          config: parsed.data.config,
          filters: parsed.data.filters,
          scheduledCron: parsed.data.scheduledCron,
          createdBy: userId || "system",
        },
        select: {
          id: true, projectId: true, workspaceId: true, name: true, type: true, status: true,
          description: true, config: true, filters: true, fileUrl: true, fileSize: true,
          generatedAt: true, expiresAt: true, errorMessage: true, scheduledCron: true,
          lastSentAt: true, createdBy: true, createdAt: true, updatedAt: true,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_report.created",
          entityType: "SEOReport",
          entityId: created.id,
          metadata: {name: created.name, type: created.type, projectId: parsed.data.projectId, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {...created, createdAt: created.createdAt.toISOString(), updatedAt: created.updatedAt.toISOString()}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 201, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }

      return created;
    });

    return NextResponse.json(
      {data: {...report, createdAt: report.createdAt.toISOString(), updatedAt: report.updatedAt.toISOString()}, request_id: requestId},
      {status: 201, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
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
