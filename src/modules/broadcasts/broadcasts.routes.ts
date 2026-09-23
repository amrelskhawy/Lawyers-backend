import express from "express";
import multer from "multer";
import { adminMiddleware, protect } from "../../core/middlewares/authMiddleware.js";
import { logActivity } from "../../core/middlewares/activityLog.middleware.js";
import {
    broadcastToCustomers,
    broadcastToUsers,
    listBroadcastDeliveries,
    refreshBroadcastDeliveryStatuses,
} from "./broadcasts.controller.js";

const router = express.Router();
// Multer only enforces one flat cap; per-type limits (image 5MB, video 16MB, PDF 100MB)
// are enforced in BroadcastsService.assertSupportedMedia once the mimetype is known.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

router.use(protect, adminMiddleware);
router.get("/deliveries", listBroadcastDeliveries);
router.post("/deliveries/refresh-status", refreshBroadcastDeliveryStatuses);
router.post("/users", upload.single("file"), logActivity("BROADCAST", "User"), broadcastToUsers);
router.post("/customers", upload.single("file"), logActivity("BROADCAST", "Customer"), broadcastToCustomers);

export default router;
