import express from "express";
import {
    listCases,
    listUnscheduledCases,
    listLawyers,
    listStaff,
    getCase,
    createCase,
    updateCase,
    deleteCase,
    assignCase,
    acceptCaseAssignment,
    rejectCaseAssignment,
    unassignCase,
    setCaseStandIn,
    setCaseSessionDate,
    updateCaseSession,
    removeCaseSession,
    reportCaseNoSessionDate,
    setCaseCompletion,
    setCaseDegree,
    setCaseStage,
    setCaseCourtInfo,
    generateCasePdf,
    sendCaseToClient,
} from "./cases.controller.js";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import { logActivity } from "../../core/middlewares/activityLog.middleware.js";
import {
    validateCreateCase,
    validateUpdateCase,
    validateAssignCase,
    validateUnassignCase,
    validateSetStandIn,
    validateRejectAssignment,
    validateSetSessionDate,
    validateUpdateSession,
    validateSetCompletion,
    validateSetCaseDegree,
    validateSetCaseStage,
    validateSetCourtInfo,
} from "./cases.validator.js";

const router = express.Router();

router.get(
    "/",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    listCases,
);
// Cases with no session date/time set yet. ADMIN/MODERATOR see all;
// LAWYER/CONSULTANT see only their own (scoped in CasesService.buildListWhere).
// Declared before "/:id" so "unscheduled" isn't captured as a case id.
router.get(
    "/unscheduled",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    listUnscheduledCases,
);
router.get(
    "/lawyers",
    protect,
    listLawyers,
);
// All staff (any role) — feeds the "source" picker on the case edit page,
// which only ADMIN/MODERATOR can see or edit.
router.get(
    "/staff",
    protect,
    requireRole("ADMIN", "MODERATOR"),
    listStaff,
);
router.get(
    "/:id",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    getCase,
);
router.post(
    "/",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST"),
    validateCreateCase,
    logActivity("CREATE", "Case"),
    createCase,
);
router.patch(
    "/:id",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    validateUpdateCase,
    logActivity("UPDATE", "Case"),
    updateCase,
);
router.delete(
    "/:id",
    protect,
    requireRole("ADMIN", "MODERATOR"),
    logActivity("DELETE", "Case"),
    deleteCase,
);

// Assignment flow
router.patch(
    "/:id/assign",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST"),
    validateAssignCase,
    logActivity("ASSIGN", "Case"),
    assignCase,
);
router.patch(
    "/:id/assignment/accept",
    protect,
    requireRole("LAWYER", "CONSULTANT"),
    logActivity("ACCEPT_ASSIGNMENT", "Case"),
    acceptCaseAssignment,
);
router.patch(
    "/:id/assignment/reject",
    protect,
    requireRole("LAWYER", "CONSULTANT"),
    validateRejectAssignment,
    logActivity("REJECT_ASSIGNMENT", "Case"),
    rejectCaseAssignment,
);
router.patch(
    "/:id/unassign",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST"),
    validateUnassignCase,
    logActivity("UNASSIGN", "Case"),
    unassignCase,
);

// Stand-in for a slot — who covers while the holder is away (null clears it)
router.patch(
    "/:id/stand-in",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST"),
    validateSetStandIn,
    logActivity("SET_STAND_IN", "Case"),
    setCaseStandIn,
);

// Set the (Hijri) session date — auto-schedules the 3 session reminders
router.patch(
    "/:id/session",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    validateSetSessionDate,
    logActivity("SET_SESSION_DATE", "Case"),
    setCaseSessionDate,
);

// Session history: mark attendance / correct a date, or remove a wrong entry
router.patch(
    "/:id/sessions/:sessionId",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    validateUpdateSession,
    logActivity("SET_SESSION_DATE", "Case"),
    updateCaseSession,
);
router.delete(
    "/:id/sessions/:sessionId",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    logActivity("SET_SESSION_DATE", "Case"),
    removeCaseSession,
);

// Report "no session date assigned yet" — logged only, nothing stored
router.post(
    "/:id/session/none",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    logActivity("NO_SESSION_DATE", "Case"),
    reportCaseNoSessionDate,
);

// Set the litigation degree (درجة التقاضي) — from the reminders dialog
router.patch(
    "/:id/degree",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    validateSetCaseDegree,
    logActivity("SET_CASE_DEGREE", "Case"),
    setCaseDegree,
);

// Set the case stage (مرحلة القضية) — from the reminders dialog
router.patch(
    "/:id/stage",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    validateSetCaseStage,
    logActivity("SET_CASE_STAGE", "Case"),
    setCaseStage,
);

// Set the court + case number (المحكمة / رقم القضية) — from the reminders dialog
router.patch(
    "/:id/court-info",
    protect,
    requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"),
    validateSetCourtInfo,
    logActivity("SET_CASE_COURT_INFO", "Case"),
    setCaseCourtInfo,
);

// Toggle "fully completed" — cancels pending reminders, blocks new ones.
// Closing/reopening a case is reserved for ADMIN/MODERATOR.
router.patch(
    "/:id/completion",
    protect,
    requireRole("ADMIN", "MODERATOR"),
    validateSetCompletion,
    logActivity("SET_COMPLETION", "Case"),
    setCaseCompletion,
);

router.post(
    "/:id/generate-pdf",
    protect,
    requireRole("ADMIN", "LAWYER", "CONSULTANT"),
    logActivity("GENERATE_PDF", "Case"),
    generateCasePdf,
);
router.post(
    "/:id/send-to-client",
    protect,
    requireRole("ADMIN", "LAWYER", "CONSULTANT"),
    logActivity("SEND_TO_CLIENT", "Case"),
    sendCaseToClient,
);

export default router;
