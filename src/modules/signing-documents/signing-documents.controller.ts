import { Response } from "express";
import asyncHandler from "express-async-handler";
import type { SigningDocumentChannel } from "@prisma/client";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { parseListQuery } from "../../core/utils/pagination.js";
import { AuthRequest } from "../../core/middlewares/authMiddleware.js";
import { SigningDocumentService, type SigningFileKind, type SigningStatus, type UploadedFile } from "./signing-documents.service.js";

const service = new SigningDocumentService();

const STATUSES: SigningStatus[] = ["pending", "signed"];
const KINDS: SigningFileKind[] = ["pdf", "image", "word"];
const CHANNELS: SigningDocumentChannel[] = ["WHATSAPP", "EMAIL", "DOWNLOAD"];

/** The query value when it is one of `allowed`, else undefined (no filter). */
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
    return allowed.includes(value as T) ? (value as T) : undefined;
}

function requireFile(req: AuthRequest): UploadedFile {
    const file = (req as AuthRequest & { file?: Express.Multer.File }).file;
    if (!file) throw new AppResponse(false, "DOCUMENT_FILE_REQUIRED", null, 400);
    return file;
}

const SENT_MESSAGE = { whatsapp: "DOCUMENT_SENT", email: "DOCUMENT_SENT_EMAIL", download: "SIGNING_DOCUMENT_DOWNLOADED" };

const idOf = (req: AuthRequest) => (req.params as { id: string }).id;

export const listSigningDocuments = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { data, meta } = await service.list({
        query: parseListQuery(req.query),
        status: oneOf(req.query.status, STATUSES),
        kind: oneOf(req.query.kind, KINDS),
        sentVia: oneOf(req.query.sentVia, CHANNELS),
        sentById: typeof req.query.sentById === "string" && req.query.sentById ? req.query.sentById : undefined,
    });
    res.status(200).json(new AppResponse(true, "SIGNING_DOCUMENTS_RETRIEVED", data, 200, meta));
});

export const getSigningDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
    res.status(200).json(new AppResponse(true, "SIGNING_DOCUMENT_RETRIEVED", await service.get(idOf(req))));
});

export const createSigningDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
    const customerId = typeof req.body?.customerId === "string" && req.body.customerId ? req.body.customerId : null;
    const data = await service.create(customerId, requireFile(req), req.user.id);
    res.status(201).json(new AppResponse(true, "SIGNING_DOCUMENT_CREATED", data));
});

export const replaceSigningOriginal = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.replaceOriginal(idOf(req), requireFile(req));
    res.status(200).json(new AppResponse(true, "SIGNING_DOCUMENT_UPDATED", data));
});

export const attachSignedCopy = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.attachSigned(idOf(req), requireFile(req));
    res.status(200).json(new AppResponse(true, "SIGNED_COPY_UPLOADED", data));
});

export const assignSigningCustomer = asyncHandler(async (req: AuthRequest, res: Response) => {
    const customerId = typeof req.body?.customerId === "string" ? req.body.customerId : "";
    if (!customerId) throw new AppResponse(false, "CUSTOMER_REQUIRED", null, 400);
    const data = await service.assignCustomer(idOf(req), customerId);
    res.status(200).json(new AppResponse(true, "SIGNING_DOCUMENT_CUSTOMER_SET", data));
});

export const sendSigningDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
    const channel: unknown = req.body?.channel;
    if (channel !== "whatsapp" && channel !== "email" && channel !== "download") {
        throw new AppResponse(false, "INVALID_SEND_CHANNEL", null, 400);
    }
    const fileName = req.body?.fileName;
    if (fileName !== undefined && (typeof fileName !== "string" || fileName.length > 200)) {
        throw new AppResponse(false, "VALIDATION_ERROR", null, 400);
    }
    const data = channel === "download" ? await service.markDownloaded(idOf(req)) : await service.send(idOf(req), channel, fileName);
    res.status(200).json(new AppResponse(true, SENT_MESSAGE[channel], data));
});

export const downloadSigningFile = asyncHandler(async (req: AuthRequest, res: Response) => {
    const version = req.query.version === "signed" ? "signed" : "original";
    const { name, mime, content } = await service.file(idOf(req), version);
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.status(200).send(content);
});

export const deleteSigningDocument = asyncHandler(async (req: AuthRequest, res: Response) => {
    res.status(200).json(new AppResponse(true, "SIGNING_DOCUMENT_DELETED", await service.remove(idOf(req))));
});
