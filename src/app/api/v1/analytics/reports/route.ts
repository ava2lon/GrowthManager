import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/api-key-auth";
import { apiErrorResponse, createRequestId, internalApiErrorResponse } from "@/lib/api-response";
import { z } from "zod";
import { Prisma, ReportStatus } from "@prisma/client";
import { generateReport, createReportExport, exportReportToCsv } from "@/lib/analytics/reports";
import type { ReportConfig } from "@/lib/analytics/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isoDatetimeRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
const isoDatetimeSchema = z.string().refine(val => isoDatetimeRegex.test(val), { message: "Invalid ISO datetime" });

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  reportType: z.string().optional(),
  isScheduled: z.coerce.boolean().optional(),
});

const createReportSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  reportType: z.enum(["traffic", "acquisition", "conversions", "revenue", "attribution", "campaigns", "social", "email"]),
  config: z.object({
    dateRange: z.object({
      from: isoDatetimeSchema,
      to: isoDatetimeSchema,
    }),
    timezone: z.string().default("UTC"),
    filters: z.record(z.string(), z.unknown()).optional(),
    metrics: z.array(z.string()).optional(),
    dimensions: z.array(z.string()).optional(),
    visualization: z.string().optional(),
  }),
  schedule: z.object({
    cron: z.string(),
    timezone: z.string(),
    recipients: z.array(z.string().email()),
    format: z.enum(["CSV", "JSON"]),
  }).optional(),
});

const exportSchema = z.object({
  reportType: z.enum(["traffic", "acquisition", "conversions", "revenue", "attribution", "campaigns", "social", "email"]),
  config: z.object({
    dateRange: z.object({
      from: isoDatetimeSchema,
      to: isoDatetimeSchema,
    }),
    timezone: z.string().default("UTC"),
    filters: z.record(z.string(), z.unknown()).optional(),
    metrics: z.array(z.string()).optional(),
    dimensions: z.array(z.string()).optional(),
    visualization: z.string().optional(),
  }),
  format: z.enum(["CSV", "JSON"]).default("CSV"),
  savedReportId: z.string().optional(),
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:read");
    if (!auth.context) return auth.response;

    const url = new URL(request.url);
    const action = url.searchParams.get("action");

    if (action === "exports") {
      // List exports
      const exportQuery = z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        status: z.string().optional(),
        reportType: z.string().optional(),
      }).safeParse(Object.fromEntries(url.searchParams));

      if (!exportQuery.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

      const { page, limit, status, reportType } = exportQuery.data;
      const where: Prisma.ReportExportWhereInput = { workspaceId: auth.context.workspaceId };
      if (status) where.status = status as ReportStatus;
      if (reportType) where.reportType = reportType;

      const [exports, total] = await Promise.all([
        db.reportExport.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * limit,
          take: limit,
          select: { id: true, reportType: true, format: true, status: true, fileSize: true, errorMessage: true, createdAt: true, completedAt: true },
        }),
        db.reportExport.count({ where }),
      ]);

      return NextResponse.json(
        { data: exports, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, request_id: requestId },
        { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
      );
    }

    // List saved reports
    const query = listQuerySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!query.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);

    const { page, limit, reportType: queryReportType, isScheduled } = query.data;
    const where: Prisma.SavedReportWhereInput = { workspaceId: auth.context.workspaceId };
    if (queryReportType) where.reportType = queryReportType;
    if (isScheduled !== undefined) where.isScheduled = isScheduled;

    const [reports, total] = await Promise.all([
      db.savedReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: { id: true, name: true, reportType: true, isScheduled: true, createdAt: true, updatedAt: true },
      }),
      db.savedReport.count({ where }),
    ]);

    return NextResponse.json(
      { data: reports, meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, request_id: requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const auth = await authenticateApiKey(request, "analytics:write");
    if (!auth.context) return auth.response;

    const body = await request.json().catch(() => null);
    if (!body) return apiErrorResponse("VALIDATION_ERROR", "Invalid JSON body.", 400, requestId);

    const url = new URL(request.url);
    const action = url.searchParams.get("action");

    if (action === "export") {
      // Create ad-hoc export
      const parsed = exportSchema.safeParse(body);
      if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid export parameters.", 400, requestId);

      const { reportType, config, format, savedReportId } = parsed.data;
      const configWithDates: ReportConfig = {
        reportType,
        ...config,
        dateRange: {
          from: new Date(config.dateRange.from),
          to: new Date(config.dateRange.to),
        },
      };

      const exportId = await createReportExport(
        auth.context.workspaceId,
        savedReportId || null,
        reportType,
        format,
        configWithDates,
        auth.context.apiKeyId
      );

      // Process export asynchronously (in production, use background job)
      try {
        const reportData = await generateReport(auth.context.workspaceId, configWithDates);
        if (format === "CSV") {
          await exportReportToCsv(reportData);
        }
        await db.reportExport.update({
          where: { id: exportId },
          data: { status: "COMPLETED", completedAt: new Date(), fileSize: 0 },
        });
      } catch (error) {
        await db.reportExport.update({
          where: { id: exportId },
          data: { status: "FAILED", completedAt: new Date(), errorMessage: error instanceof Error ? error.message : "Unknown error" },
        });
      }

      return NextResponse.json(
        { data: { exportId }, request_id: requestId },
        { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
      );
    }

    // Create saved report
    const parsed = createReportSchema.safeParse(body);
    if (!parsed.success) return apiErrorResponse("VALIDATION_ERROR", "Invalid report parameters.", 400, requestId);

    const { name, description, reportType, config, schedule } = parsed.data;

    const report = await db.savedReport.create({
      data: {
        workspaceId: auth.context.workspaceId,
        name,
        description: description ?? null,
        reportType,
        config: config as Prisma.InputJsonValue,
        schedule: schedule ?? Prisma.DbNull,
        isScheduled: !!schedule,
        nextRunAt: schedule ? new Date() : null,
        createdById: auth.context.apiKeyId,
      },
      select: { id: true, name: true, reportType: true, isScheduled: true, createdAt: true },
    });

    return NextResponse.json(
      { data: report, request_id: requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } }
    );
  } catch {
    return internalApiErrorResponse(requestId);
  }
}
