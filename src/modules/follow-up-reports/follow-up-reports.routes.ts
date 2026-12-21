import { Router } from 'express';
import asyncHandler from 'express-async-handler';
import { z } from 'zod';
import { protect, requireRole, type AuthRequest } from '../../core/middlewares/authMiddleware.js';
import { AppResponse } from '../../core/utils/AppResponse.js';
import { validateRequest } from '../../core/middlewares/validateRequest.js';
import { logActivity } from '../../core/middlewares/activityLog.middleware.js';
import { FollowUpPayload } from './follow-up-reports.validator.js';
import { FollowUpReportsService } from './follow-up-reports.service.js';
import { renderFollowUpPdf } from './follow-up-report-pdf.js';
import { AttachmentService } from '../attachments/attachments.service.js';
import { parseSendChannel } from '../../core/utils/send-channel.js';

const router = Router();
const reports = new FollowUpReportsService();
router.use(protect, requireRole('ADMIN', 'MODERATOR', 'LAWYER', 'CONSULTANT'));
router.param('id', (_req, _res, next, value) => next(z.string().uuid().safeParse(value).success ? undefined : new AppResponse(false, 'VALIDATION_ERROR', null, 400)));
router.param('caseId', (_req, _res, next, value) => next(z.string().uuid().safeParse(value).success ? undefined : new AppResponse(false, 'VALIDATION_ERROR', null, 400)));
router.get('/by-case/:caseId', asyncHandler(async (req: AuthRequest, res) => {
    const result = await reports.list(req.params.caseId as string, req.user, req.query);
    res.json(new AppResponse(true, 'FOLLOW_UPS_RETRIEVED', result.data, 200, result.meta));
}));
router.get('/:id', asyncHandler(async (req: AuthRequest, res) => {
    res.json(new AppResponse(true, 'FOLLOW_UP_RETRIEVED', await reports.get(req.params.id as string, req.user)));
}));
router.get('/:id/pdf', asyncHandler(async (req: AuthRequest, res) => {
    const report = await reports.get(req.params.id as string, req.user);
    const image = report.attachmentId ? await new AttachmentService().downloadImage(report.attachmentId, req.user) : undefined;
    const pdf = await renderFollowUpPdf(report, image);
    res.type('application/pdf').set('Content-Disposition', `attachment; filename="follow-up-${report.id}.pdf"; filename*=UTF-8''${encodeURIComponent("تقرير متابعة دورية.pdf")}`).send(pdf);
}));
router.post('/:id/send', logActivity('SEND_TO_CLIENT', 'CaseFollowUp'), asyncHandler(async (req: AuthRequest, res) => {
    const channel = parseSendChannel(req.body?.channel);
    const report = await reports.get(req.params.id as string, req.user);
    const image = report.attachmentId ? await new AttachmentService().downloadImage(report.attachmentId, req.user) : undefined;
    const buffer = await renderFollowUpPdf(report, image);
    const attachments = new AttachmentService();
    const document = await attachments.upload(report.caseId, {
        originalname: "تقرير متابعة دورية.pdf", mimetype: 'application/pdf', buffer, size: buffer.length,
    }, req.user);
    await attachments.send(document.id, req.user, undefined, channel);
    res.json(new AppResponse(true, 'FOLLOW_UP_SENT'));
}));
router.post('/', validateRequest(FollowUpPayload), logActivity('CREATE', 'CaseFollowUp'), asyncHandler(async (req: AuthRequest, res) => {
    res.status(201).json(new AppResponse(true, 'FOLLOW_UP_SAVED', await reports.save(req.body, req.user)));
}));
router.patch('/:id', validateRequest(FollowUpPayload), logActivity('UPDATE', 'CaseFollowUp'), asyncHandler(async (req: AuthRequest, res) => {
    res.json(new AppResponse(true, 'FOLLOW_UP_SAVED', await reports.save(req.body, req.user, req.params.id as string)));
}));
router.delete('/:id', logActivity('DELETE', 'CaseFollowUp'), asyncHandler(async (req: AuthRequest, res) => {
    await reports.remove(req.params.id as string, req.user);
    res.json(new AppResponse(true, 'FOLLOW_UP_DELETED'));
}));
export default router;
