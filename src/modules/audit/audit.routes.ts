import express from "express";
import type { Prisma } from "@prisma/client";
import asyncHandler from "express-async-handler";
import { z } from "zod";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { buildMeta, parseListQuery } from "../../core/utils/pagination.js";
import { validateData } from "../../core/utils/payloadValidator.js";

const router = express.Router();

const auditQuerySchema = z.object({
    entity: z.string().trim().min(1).optional(),
    recordId: z.string().trim().min(1).optional(),
    action: z.enum(["CREATE", "UPDATE", "DELETE"]).optional(),
    actorId: z.string().trim().min(1).optional(),
    requestId: z.string().trim().min(1).optional(),
    /** Only entries where this field changed (UPDATE). */
    field: z.string().trim().min(1).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
});

type AuditFilter = z.infer<typeof auditQuerySchema>;

/** Every present filter narrows the result; absent ones match everything. */
function auditWhere(f: AuditFilter): Prisma.AuditLogWhereInput {
    const where: Prisma.AuditLogWhereInput = {};
    if (f.entity) where.entity = f.entity;
    if (f.recordId) where.recordId = f.recordId;
    if (f.action) where.action = f.action;
    if (f.actorId) where.actorId = f.actorId;
    if (f.requestId) where.requestId = f.requestId;
    if (f.field) where.changedFields = { has: f.field };
    if (f.from || f.to) {
        where.createdAt = {
            ...(f.from && { gte: f.from }),
            ...(f.to && { lte: f.to }),
        };
    }
    return where;
}

/**
 * Audit trail, newest first. Everything is optional and combinable:
 * `entity` + `recordId` for one record's history, `actorId` for what a user did,
 * `requestId` for every write in one request, `field` for changes to one field.
 */
router.get(
    "/",
    protect,
    requireRole("ADMIN"),
    asyncHandler(async (req, res) => {
        const filter = validateData<AuditFilter>(auditQuerySchema, req.query);
        const q = parseListQuery(req.query as Record<string, unknown>, {
            defaultLimit: 50,
            maxLimit: 200,
            defaultSortOrder: "desc",
        });
        const where = auditWhere(filter);

        const [total, rows] = await Promise.all([
            prisma.auditLog.count({ where }),
            prisma.auditLog.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: q.skip,
                take: q.take,
            }),
        ]);

        res.status(200).json(
            new AppResponse(true, "AUDIT_LOGS_RETRIEVED", rows, 200, buildMeta(total, q.page, q.limit)),
        );
    }),
);

export default router;
