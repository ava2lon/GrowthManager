import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {seoProjectUpdateSchema} from "@/lib/seo/validation";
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

export async function GET(
  request: Request,
  {params}: {params: Promise<{projectId: string}>}
) {
  const requestId = createRequestId();
  try {
    const {projectId} = await params;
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

    const project = await db.sEOProject.findFirst({
      where: {id: projectId, workspaceId},
      include: {
        properties: {
          select: {id: true, name: true, domain: true, type: true, verificationStatus: true, isPrimary: true},
        },
        _count: {
          select: {properties: true, keywords: true, keywordGroups: true, competitors: true, audits: true, reports: true, syncJobs: true},
        },
      },
    });

    if (!project) {
      return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    }

    return NextResponse.json(
      {
        data: {
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          defaultLanguage: project.defaultLanguage,
          defaultCountry: project.defaultCountry,
          timezone: project.timezone,
          settings: project.settings,
          properties: project.properties,
          counts: project._count,
          createdAt: project.createdAt.toISOString(),
          updatedAt: project.updatedAt.toISOString(),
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
  {params}: {params: Promise<{projectId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {projectId} = await params;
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

    const parsed = seoProjectUpdateSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return apiErrorResponse("VALIDATION_ERROR", "Invalid project details.", 400, requestId);
    }

    if (bearer) {
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        return apiErrorResponse("VALIDATION_ERROR", "A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.", 400, requestId);
      }
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "PATCH", route: `/api/v1/seo/projects/${projectId}`, requestBody: bodyText});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    const project = await db.$transaction(async (tx) => {
      const existing = await tx.sEOProject.findFirst({
        where: {id: projectId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      const updated = await tx.sEOProject.update({
        where: {id: projectId},
        data: parsed.data,
        select: {id: true, name: true, description: true, status: true, defaultLanguage: true, defaultCountry: true, timezone: true, settings: true, createdAt: true, updatedAt: true},
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_project.updated",
          entityType: "SEOProject",
          entityId: projectId,
          metadata: {changes: parsed.data, source: bearer ? "api_key" : "session"},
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

    return NextResponse.json(
      {data: {...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString()}, request_id: requestId},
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
      return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}

export async function DELETE(
  request: Request,
  {params}: {params: Promise<{projectId: string}>}
) {
  const requestId = createRequestId();
  let idempotencyRecordId: string | null = null;
  let idempotencyLeaseToken: string | null = null;
  let idempotencyWorkspaceId: string | null = null;

  try {
    const {projectId} = await params;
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
      const claim = await claimApiIdempotency({workspaceId, idempotencyKey, method: "DELETE", route: `/api/v1/seo/projects/${projectId}`, requestBody: ""});
      if (claim.kind === "CONFLICT") return apiErrorResponse("CONFLICT", "Idempotency key was already used with a different request.", 409, requestId);
      if (claim.kind === "IN_PROGRESS") return apiErrorResponse("CONFLICT", "A request with this idempotency key is still processing.", 409, requestId);
      if (claim.kind === "REPLAY") return NextResponse.json(claim.body, {status: claim.statusCode, headers: {"Cache-Control": "no-store", "Idempotency-Replayed": "true"}});
      idempotencyRecordId = claim.recordId;
      idempotencyLeaseToken = claim.leaseToken;
      idempotencyWorkspaceId = workspaceId;
    }

    await db.$transaction(async (tx) => {
      const existing = await tx.sEOProject.findFirst({
        where: {id: projectId, workspaceId},
      });

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      // Check for dependent records
      const propertyCount = await tx.sEOProperty.count({where: {projectId}});
      if (propertyCount > 0) {
        throw new Error("HAS_DEPENDENTS");
      }

      await tx.sEOProject.delete({where: {id: projectId}});

      await tx.activityLog.create({
        data: {
          workspaceId,
          userId,
          action: "seo_project.deleted",
          entityType: "SEOProject",
          entityId: projectId,
          metadata: {name: existing.name, source: bearer ? "api_key" : "session"},
        },
      });

      if (idempotencyRecordId) {
        const responseBody = {data: {id: projectId, deleted: true}, request_id: requestId};
        const completed = await tx.apiIdempotencyRecord.updateMany({
          where: {id: idempotencyRecordId, workspaceId, status: "PROCESSING", leaseToken: idempotencyLeaseToken},
          data: {status: "COMPLETED", responseStatus: 200, responseBody},
        });
        if (completed.count !== 1) throw new Error("Idempotency claim was lost before commit.");
      }
    });

    return NextResponse.json(
      {data: {id: projectId, deleted: true}, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FOUND") return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    if (idempotencyRecordId && idempotencyWorkspaceId) {
      try {
        await releaseApiIdempotencyClaim({recordId: idempotencyRecordId, workspaceId: idempotencyWorkspaceId, leaseToken: idempotencyLeaseToken!});
      } catch {
        // Preserve the original request failure
      }
    }
    if (e instanceof Error && e.message === "NOT_FOUND") {
      return apiErrorResponse("NOT_FOUND", "SEO project not found.", 404, requestId);
    }
    if (e instanceof Error && e.message === "HAS_DEPENDENTS") {
      return apiErrorResponse("CONFLICT", "Cannot delete project with associated properties. Delete properties first.", 409, requestId);
    }
    return internalApiErrorResponse(requestId);
  }
}
