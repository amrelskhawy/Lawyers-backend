import { caseReportAccess } from '../cases/case-access.middleware.js';
import express from "express";
import {
    listFieldVisitReportsByCase,
    getFieldVisitReport,
    createFieldVisitReport,
    updateFieldVisitReport,
    deleteFieldVisitReport,
    generateFieldVisitReportPdf,
    sendFieldVisitReportToClient,
} from "./field-visit-reports.controller.js";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import { logActivity } from "../../core/middlewares/activityLog.middleware.js";
import {
    validateCreateFieldVisitReport,
    validateUpdateFieldVisitReport,
} from "./field-visit-reports.validator.js";

const router = express.Router();

router.get("/by-case/:caseId", protect, requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"), caseReportAccess("visit"), listFieldVisitReportsByCase);
router.get("/:id", protect, requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"), caseReportAccess("visit"), getFieldVisitReport);
router.post("/", protect, requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"), caseReportAccess("visit"), validateCreateFieldVisitReport, logActivity("CREATE", "FieldVisitReport"), createFieldVisitReport);
router.patch("/:id", protect, requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"), caseReportAccess("visit"), validateUpdateFieldVisitReport, logActivity("UPDATE", "FieldVisitReport"), updateFieldVisitReport);
router.delete("/:id", protect, requireRole("ADMIN", "MODERATOR"), logActivity("DELETE", "FieldVisitReport"), deleteFieldVisitReport);

router.post("/:id/generate-pdf", protect, requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"), caseReportAccess("visit"), logActivity("GENERATE_PDF", "FieldVisitReport"), generateFieldVisitReportPdf);
router.post("/:id/send-to-client", protect, requireRole("ADMIN", "MODERATOR", "LAWYER", "CONSULTANT"), caseReportAccess("visit"), logActivity("SEND_TO_CLIENT", "FieldVisitReport"), sendFieldVisitReportToClient);

export default router;
