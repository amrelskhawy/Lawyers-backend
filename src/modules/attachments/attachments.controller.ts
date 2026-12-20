import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { AttachmentService } from "./attachments.service.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { parseSendChannel } from "../../core/utils/send-channel.js";
import { AuthRequest } from "../../core/middlewares/authMiddleware.js";

const service = new AttachmentService();

export const downloadAttachmentImage = asyncHandler(async (req: AuthRequest, res: Response) => {
    const image = await service.downloadImage(req.params.id as string, req.user);
    res.set('Cache-Control', 'private, no-store').type(image.mimeType).send(image.buffer);
});

export const listCaseAttachments = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { caseId } = req.params as { caseId: string };
    const data = await service.listByCase(caseId, req.user);
    res.status(200).json(new AppResponse(true, "ATTACHMENTS_RETRIEVED", data));
});

export const uploadCaseAttachment = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { caseId } = req.params as { caseId: string };
    const file = (req as AuthRequest & { file?: Express.Multer.File }).file;
    if (!file) {
        res.status(400).json(new AppResponse(false, "ATTACHMENT_FILE_REQUIRED", null, 400));
        return;
    }
    const data = await service.upload(caseId, file, req.user);
    res.status(201).json(new AppResponse(true, "ATTACHMENT_UPLOADED", data));
});

export const sendCaseAttachment = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params as { id: string };
    const { message, channel } = (req.body ?? {}) as { message?: string; channel?: string };
    const sendChannel = parseSendChannel(channel);
    const data = await service.send(id, req.user, message, sendChannel);
    res.status(200).json(
        new AppResponse(true, sendChannel === "email" ? "ATTACHMENT_SENT_EMAIL" : "ATTACHMENT_SENT", data),
    );
});

export const deleteCaseAttachment = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params as { id: string };
    const data = await service.remove(id, req.user);
    res.status(200).json(new AppResponse(true, "ATTACHMENT_DELETED", data));
});

export const createCaseUploadLink = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { caseId } = req.params as { caseId: string };
    const data = await service.createUploadLink(caseId, req.user);
    res.status(200).json(new AppResponse(true, "UPLOAD_LINK_CREATED", data));
});

// --- Public (client) upload link ---------------------------------------------

export const verifyUploadLink = asyncHandler(async (req: Request, res: Response) => {
    const data = await service.verifyUploadLink(req.params.token as string, req.body?.idNumber);
    res.status(200).json(new AppResponse(true, "IDENTITY_VERIFIED", data));
});

export const uploadViaLink = asyncHandler(async (req: Request, res: Response) => {
    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file) {
        res.status(400).json(new AppResponse(false, "ATTACHMENT_FILE_REQUIRED", null, 400));
        return;
    }
    const data = await service.uploadViaLink(req.params.token as string, req.body?.idNumber, file);
    res.status(201).json(new AppResponse(true, "ATTACHMENT_UPLOADED", data));
});
