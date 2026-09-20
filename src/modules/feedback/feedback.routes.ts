import express from "express";
import {
  createFeedback,
  listPublicFeedback,
  listFeedback,
  approveFeedback,
  rejectFeedback,
  deleteFeedback,
  deleteMultipleFeedback,
} from "./feedback.controller.js";
import { protect, requireRole } from "../../core/middlewares/authMiddleware.js";
import { logActivity } from "../../core/middlewares/activityLog.middleware.js";
import { validateRequest } from "../../core/middlewares/validateRequest.js";
import { CreateFeedbackSchema } from "./feedback.types.js";
import { BulkDeleteSchema } from "../../core/types/common.types.js";

/**
 * Open routes for the marketing site — no login required to submit, and only
 * already-approved rows are ever read back here. Mounted separately at
 * `/public/feedback` so nothing here sits behind `protect`.
 */
export const publicFeedbackRouter = express.Router();
publicFeedbackRouter.post("/", validateRequest(CreateFeedbackSchema as any), createFeedback);
publicFeedbackRouter.get("/", listPublicFeedback);

const router = express.Router();

// Moderation is an ADMIN/MODERATOR job — the whole dashboard router is gated
// on those two roles.
const canManage = [protect, requireRole("ADMIN", "MODERATOR")] as const;

router.get("/", ...canManage, listFeedback);
router.patch("/:id/approve", ...canManage, logActivity("APPROVE", "Feedback"), approveFeedback);
router.patch("/:id/reject", ...canManage, logActivity("REJECT", "Feedback"), rejectFeedback);
router.delete("/many", ...canManage, validateRequest(BulkDeleteSchema as any), logActivity("DELETE_MANY", "Feedback"), deleteMultipleFeedback);
router.delete("/:id", ...canManage, logActivity("DELETE", "Feedback"), deleteFeedback);

export default router;
