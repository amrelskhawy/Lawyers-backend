import express from "express";
import multer from "multer";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import { logActivity } from "../../core/middlewares/activityLog.middleware.js";
import {
    attachSignedCopy,
    createSigningDocument,
    deleteSigningDocument,
    downloadSigningFile,
    getSigningDocument,
    listSigningDocuments,
    replaceSigningOriginal,
    assignSigningCustomer,
    sendSigningDocument,
} from "./signing-documents.controller.js";

// Uploads are held in memory then streamed to Drive — no disk writes.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

const router = express.Router();
router.use(protect, requireRole("ADMIN", "MODERATOR"));

router.get("/", listSigningDocuments);
router.post("/", upload.single("file"), logActivity("CREATE", "SigningDocument"), createSigningDocument);
router.get("/:id", getSigningDocument);
router.get("/:id/file", downloadSigningFile);
router.put("/:id/original", upload.single("file"), logActivity("UPDATE", "SigningDocument"), replaceSigningOriginal);
router.post("/:id/signed", upload.single("file"), logActivity("UPLOAD_SIGNED", "SigningDocument"), attachSignedCopy);
router.patch("/:id/customer", logActivity("UPDATE", "SigningDocument"), assignSigningCustomer);
router.post("/:id/send", logActivity("SEND", "SigningDocument"), sendSigningDocument);
router.delete("/:id", logActivity("DELETE", "SigningDocument"), deleteSigningDocument);

export default router;
