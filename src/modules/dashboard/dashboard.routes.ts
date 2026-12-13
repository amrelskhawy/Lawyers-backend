import { Router } from "express";
import asyncHandler from "express-async-handler";
import { z } from "zod";
import { protect, requireRole, type AuthRequest } from "../../core/middlewares/authMiddleware.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { dashboardOverview } from "./dashboard.service.js";

const router = Router();
const OverviewQuery = z.object({ months: z.coerce.number().pipe(z.union([z.literal(3), z.literal(6), z.literal(12)])).default(6) });

router.get("/overview", protect, requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    asyncHandler(async (req: AuthRequest, res) => {
        const query = OverviewQuery.safeParse(req.query);
        if (!query.success) throw new AppResponse(false, "VALIDATION_ERROR", query.error.format(), 400);
        const overview = await dashboardOverview(req.user, query.data.months);
        res.json(new AppResponse(true, "DASHBOARD_OVERVIEW_RETRIEVED", overview));
    }),
);

export default router;
