import express from "express";
import multer from "multer";
import {
    listCaseAttachments,
    downloadAttachmentImage,
    uploadCaseAttachment,
    sendCaseAttachment,
    deleteCaseAttachment,
    createCaseUploadLink,
    verifyUploadLink,
    uploadViaLink,
} from "./attachments.controller.js";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import { logActivity } from "../../core/middlewares/activityLog.middleware.js";

// Device uploads are held in memory then streamed to Drive — no disk writes.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
});

const router = express.Router();

router.get('/:id/image', protect, requireRole('ADMIN', 'MODERATOR', 'RECEPTIONIST', 'LAWYER', 'CONSULTANT'), downloadAttachmentImage);

router.get(
    "/case/:caseId",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    listCaseAttachments,
);
router.post(
    "/case/:caseId",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    upload.single("file"),
    logActivity("CREATE", "CaseAttachment"),
    uploadCaseAttachment,
);
router.post(
    "/case/:caseId/upload-link",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    logActivity("CREATE_UPLOAD_LINK", "Case", (req) => req.params.caseId as string),
    createCaseUploadLink,
);
router.post(
    "/:id/send",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "CONSULTANT"),
    logActivity("SEND", "CaseAttachment"),
    sendCaseAttachment,
);
router.delete(
    "/:id",
    protect,
    requireRole("ADMIN", "MODERATOR", "RECEPTIONIST", "LAWYER", "CONSULTANT"),
    logActivity("DELETE", "CaseAttachment"),
    deleteCaseAttachment,
);

export default router;

// Public (no-auth) router for the client upload link — mounted separately in v1.
// Every call re-checks the national ID, like the contract signing flow.
const publicRouter = express.Router();
publicRouter.post("/:token/verify", verifyUploadLink);
publicRouter.post("/:token/upload", upload.single("file"), uploadViaLink);
export { publicRouter as caseUploadLinkPublicRouter };
