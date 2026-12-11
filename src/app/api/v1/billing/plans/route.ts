import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {apiErrorResponse, createRequestId, internalApiErrorResponse} from "@/lib/api-response";
import {z} from "zod";
import {Prisma} from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["ACTIVE", "ARCHIVED", "DRAFT"]).optional(),
  includeWorkspacePlans: z.coerce.boolean().default(false),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const {status, includeWorkspacePlans} = query.data;

    const plans = await db.billingPlan.findMany({
      where: {
        status: status ?? "ACTIVE",
        ...(!includeWorkspacePlans
          ? {workspaceId: null}
          : {
              OR: [
                {workspaceId: null},
                {workspaceId: auth.context.workspaceId},
              ],
            }),
      },
      orderBy: [{sortOrder: "asc"}, {createdAt: "asc"}],
      include: {
        _count: {select: {subscriptions: true}},
      },
    });

    return NextResponse.json(
      {
        data: plans,
        request_id: requestId,
      },
      {headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

const createPlanSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/),
  description: z.string().max(2000).optional(),
  monthlyPriceCents: z.number().int().min(0),
  annualPriceCents: z.number().int().min(0),
  currency: z.string().length(3).default("USD"),
  setupFeeCents: z.number().int().min(0).default(0),
  trialDays: z.number().int().min(0).max(365).default(0),
  trialRequiresPayment: z.boolean().default(false),
  maxSocialAccounts: z.number().int().min(0).nullable().optional(),
  maxPublishedPosts: z.number().int().min(0).nullable().optional(),
  maxAIGenerations: z.number().int().min(0).nullable().optional(),
  maxTeamMembers: z.number().int().min(0).nullable().optional(),
  maxWebsites: z.number().int().min(0).nullable().optional(),
  maxTrackedEvents: z.number().int().min(0).nullable().optional(),
  maxCRMContacts: z.number().int().min(0).nullable().optional(),
  maxCRMLeads: z.number().int().min(0).nullable().optional(),
  maxEmailSends: z.number().int().min(0).nullable().optional(),
  maxAPIRequests: z.number().int().min(0).nullable().optional(),
  maxStorageGB: z.number().int().min(0).nullable().optional(),
  maxN8NIntegrations: z.number().int().min(0).nullable().optional(),
  maxN8NExecutions: z.number().int().min(0).nullable().optional(),
  features: z.record(z.string(), z.unknown()).default({}),
  sortOrder: z.number().int().default(0),
  isPopular: z.boolean().default(false),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "billing:write");
    if (!auth.context) return auth.response;

    const body = await request.json();
    const parsed = createPlanSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid request body.", 400, requestId);

    const where: Prisma.BillingPlanWhereInput = {
      slug: parsed.data.slug,
      workspaceId: auth.context.workspaceId,
    };

    const existing = await db.billingPlan.findMany({where, take: 1});
    if (existing.length > 0) {
      return apiErrorResponse("CONFLICT", "A plan with this slug already exists for this workspace.", 409, requestId);
    }

    const plan = await db.billingPlan.create({
      data: {
        workspaceId: auth.context.workspaceId,
        ...parsed.data,
        features: parsed.data.features as Prisma.InputJsonValue,
        metadata: parsed.data.metadata as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json(
      {data: plan, request_id: requestId},
      {status: 201, headers: {"Cache-Control": "no-store", "X-Request-Id": requestId}}
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
