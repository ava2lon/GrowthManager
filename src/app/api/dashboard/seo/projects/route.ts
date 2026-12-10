import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {getWorkspaceContext} from "@/lib/workspace-access";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const context = await getWorkspaceContext();
    if (!context) return apiErrorResponse("UNAUTHENTICATED", "Authentication required.", 401, requestId);

    const workspaceId = context.workspace.id;

    const projects = await db.sEOProject.findMany({
      where: {workspaceId},
      orderBy: {createdAt: "desc"},
      select: {id: true, name: true},
    });

    return NextResponse.json(
      {data: projects, request_id: requestId},
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
