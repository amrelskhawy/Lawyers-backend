import express from "express";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import asyncHandler from "express-async-handler";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";

const router = express.Router();

// Summary cards shown above the timeline (Figma 234:5125): totals for the whole system.
router.get(
    "/summary",
    protect,
    requireRole("ADMIN"),
    asyncHandler(async (_req, res) => {
        const [users, cases, customers, bookings] = await Promise.all([
            prisma.user.count(),
            prisma.case.count(),
            prisma.customer.count(),
            prisma.booking.count(),
        ]);

        res.status(200).json(
            new AppResponse(true, "ACTIVITY_SUMMARY_RETRIEVED", { users, cases, customers, bookings }),
        );
    }),
);

router.get(
    "/",
    protect,
    requireRole("ADMIN"),
    asyncHandler(async (req, res) => {
        const { resource, userId, action, from, to, search, caseNumber, page = "1", limit = "50" } = req.query as Record<string, string>;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const where: Record<string, any> = {};
        // `resource` may be a comma-separated list (the timeline's type tabs group several resources).
        if (resource) {
            const resources = resource.split(",").map((r) => r.trim()).filter(Boolean);
            where.resource = resources.length > 1 ? { in: resources } : resources[0];
        }
        if (userId) where.userId = userId;
        if (action) where.action = action;
        // Inclusive YYYY-MM-DD day range in Riyadh time (+03:00).
        const day = /^\d{4}-\d{2}-\d{2}$/;
        if ((from && day.test(from)) || (to && day.test(to))) {
            where.createdAt = {};
            if (from && day.test(from)) where.createdAt.gte = new Date(`${from}T00:00:00+03:00`);
            if (to && day.test(to)) where.createdAt.lt = new Date(new Date(`${to}T00:00:00+03:00`).getTime() + 86_400_000);
        }
        // Free text: who did it, or the subject recorded in the log details.
        const q = search?.trim();
        if (q) {
            where.OR = [
                { user: { name: { contains: q, mode: "insensitive" } } },
                ...["customer", "name", "title", "service", "lawyer"].map((key) => ({
                    details: { path: [key], string_contains: q },
                })),
            ];
        }

        // Resolve the official case number, including related report/contract logs.
        const number = caseNumber?.trim();
        if (number) {
            const cases = await prisma.case.findMany({
                where: { caseNumber: { contains: number, mode: "insensitive" } },
                select: { id: true },
            });
            const ids = cases.map((c) => c.id);
            where.AND = [{ OR: [
                { resource: "Case", resourceId: { in: ids } },
                ...ids.map((id) => ({ details: { path: ["case"], equals: id } })),
                { details: { path: ["caseNumber"], string_contains: number } },
            ] }];
        }

        const [logs, total] = await Promise.all([
            prisma.activityLog.findMany({
                where,
                include: { user: { select: { id: true, name: true, email: true, role: true } } },
                orderBy: { createdAt: "desc" },
                skip,
                take: parseInt(limit),
            }),
            prisma.activityLog.count({ where }),
        ]);

        res.status(200).json(
            new AppResponse(true, "ACTIVITY_LOGS_RETRIEVED", { logs, total, page: parseInt(page), limit: parseInt(limit) }),
        );
    }),
);

export default router;
