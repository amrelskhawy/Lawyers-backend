import { Router } from "express";
import { auditRequestContext } from "../../audit/audit-context.js";
import authRoutes from "../../../modules/auth/auth.routes.js";
import adminRoutes from "../../../modules/users/admin.routes.js";
import moderatorRoutes from "../../../modules/moderators/moderators.routes.js";
import servicesRoutes from "../../../modules/services/services.routes.js";
import bookingRoutes from "../../../modules/bookings/bookings.routes.js";
import holidayRoutes from "../../../modules/holidays/holidays.routes.js";
import publicRoutes from "../../../modules/public/public.routes.js";
import workdaysRoutes from "../../../modules/workdays/workdays.routes.js";
import chatbotRoutes from "../../../modules/chatbot/chatbot.routes.js";
import paymentRoutes from "../../../modules/payment/payment.routes.js";
import customersRoutes from "../../../modules/customers/customers.routes.js";
import organizersRoutes from "../../../modules/organizers/organizers.routes.js";
import casesRoutes from "../../../modules/cases/cases.routes.js";
import sessionReportsRoutes from "../../../modules/session-reports/session-reports.routes.js";
import followUpReportsRoutes from '../../../modules/follow-up-reports/follow-up-reports.routes.js';
import fieldVisitReportsRoutes from "../../../modules/field-visit-reports/field-visit-reports.routes.js";
import lawyerFeesContractsRoutes, {
    lawyerFeesContractSigningPublicRouter,
} from "../../../modules/lawyer-fees-contracts/lawyer-fees-contracts.routes.js";
import activityLogsRoutes from "../../../modules/activity-logs/activity-logs.routes.js";
import remindersRoutes from "../../../modules/reminders/reminders.routes.js";
import attachmentsRoutes, { caseUploadLinkPublicRouter } from "../../../modules/attachments/attachments.routes.js";
import signaturesRoutes from "../../../modules/signatures/signatures.routes.js";
import signingDocumentsRoutes from "../../../modules/signing-documents/signing-documents.routes.js";
import financialsRoutes from "../../../modules/financials/financials.routes.js";
import consultingRoutes from "../../../modules/consulting/consulting.routes.js";
import tasksRoutes from "../../../modules/tasks/tasks.routes.js";
import articlesRoutes, {
    publicArticlesRouter,
} from "../../../modules/articles/articles.routes.js";
import feedbackRoutes, {
    publicFeedbackRouter,
} from "../../../modules/feedback/feedback.routes.js";
import broadcastsRoutes from "../../../modules/broadcasts/broadcasts.routes.js";
import dashboardRoutes from "../../../modules/dashboard/dashboard.routes.js";
import auditRoutes from "../../../modules/audit/audit.routes.js";

const router = Router();
router.use(auditRequestContext);
router.use("/dashboard", dashboardRoutes);

router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);
router.use("/moderators", moderatorRoutes);
router.use("/services", servicesRoutes);
router.use("/bookings", bookingRoutes);
router.use("/holidays", holidayRoutes);
router.use("/workdays", workdaysRoutes);
router.use("/public", publicRoutes);
router.use("/chat", chatbotRoutes);
router.use("/payment", paymentRoutes);
router.use("/customers", customersRoutes);
router.use("/organizers", organizersRoutes);
router.use("/cases", casesRoutes);
router.use("/session-reports", sessionReportsRoutes);
router.use('/follow-up-reports', followUpReportsRoutes);
router.use("/field-visit-reports", fieldVisitReportsRoutes);
router.use("/lawyer-fees-contracts", lawyerFeesContractsRoutes);
router.use("/public/sign-contract", lawyerFeesContractSigningPublicRouter);
router.use("/activity-logs", activityLogsRoutes);
router.use("/audit", auditRoutes);
router.use("/reminders", remindersRoutes);
router.use("/attachments", attachmentsRoutes);
router.use("/public/case-upload", caseUploadLinkPublicRouter);
router.use("/signatures", signaturesRoutes);
router.use("/signing-documents", signingDocumentsRoutes);
router.use("/financials", financialsRoutes);
router.use("/consulting", consultingRoutes);
router.use("/tasks", tasksRoutes);
router.use("/articles", articlesRoutes);
router.use("/public/articles", publicArticlesRouter);
router.use("/feedback", feedbackRoutes);
router.use("/public/feedback", publicFeedbackRouter);
router.use("/broadcasts", broadcastsRoutes);

export default router;
