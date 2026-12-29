import express from "express";
import {
    getFinancialsSummary,
    getFinancialsContracts,
    getFinancialsYears,
} from "./financials.controller.js";
import { validateFinancialsQuery } from "./financials.validator.js";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";

const router = express.Router();

// Administrators see all finances; other permitted roles are scoped to their
// sourced clients by the validator. Moderators cannot access this module.
router.use(protect, requireRole("ADMIN", "RECEPTIONIST", "LAWYER", "CONSULTANT"));

router.get("/years", validateFinancialsQuery, getFinancialsYears);
router.get("/summary", validateFinancialsQuery, getFinancialsSummary);
router.get("/contracts", validateFinancialsQuery, getFinancialsContracts);

export default router;
