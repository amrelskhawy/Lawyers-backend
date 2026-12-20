import type { Prisma, SigningDocumentChannel } from "@prisma/client";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { driveService } from "../../core/services/google/drive.js";
import { ensureCustomerFolder } from "../../core/services/google/customer-folder.js";
import { buildMeta, type ListQuery } from "../../core/utils/pagination.js";
import { fileExtension, fixFileNameEncoding } from "../../core/utils/wa-file.js";
import type { SendChannel } from "../../core/utils/send-channel.js";
import { CustomerService } from "../customers/customers.service.js";

/** Documents the client can sign: PDFs, images and Word files. */
export const SIGNING_DOCUMENT_EXTENSIONS = ["pdf", "png", "jpg", "jpeg", "doc", "docx"];

export type SigningStatus = "pending" | "signed";
/** The "document type" filter, matched on the original's MIME type. */
export type SigningFileKind = "pdf" | "image" | "word";

export interface SigningListOptions {
    query: ListQuery;
    status?: SigningStatus;
    kind?: SigningFileKind;
    sentVia?: SigningDocumentChannel;
    sentById?: string;
}

export interface UploadedFile {
    originalname: string;
    buffer: Buffer;
    mimetype: string;
    size: number;
}

const KIND_WHERE: Record<SigningFileKind, Prisma.SigningDocumentWhereInput> = {
    pdf: { originalMime: "application/pdf" },
    image: { originalMime: { startsWith: "image/" } },
    word: { originalMime: { contains: "word" } },
};

const STATUS_WHERE: Record<SigningStatus, Prisma.SigningDocumentWhereInput> = {
    pending: { signedDriveId: null },
    signed: { signedDriveId: { not: null } },
};

const SEND_CHANNEL: Record<SendChannel, SigningDocumentChannel> = { whatsapp: "WHATSAPP", email: "EMAIL" };

const DOCUMENT_SELECT = {
    id: true,
    originalName: true,
    originalMime: true,
    originalSize: true,
    signedName: true,
    signedMime: true,
    signedSize: true,
    signedAt: true,
    sentVia: true,
    sentAt: true,
    createdAt: true,
    customer: { select: { id: true, fullName: true, phone: true, email: true } },
    sentBy: { select: { id: true, name: true } },
} satisfies Prisma.SigningDocumentSelect;

const customers = new CustomerService();

/** Documents without a client are stored directly under the case-reports root folder. */
function unassignedSigningFolderId(): string {
    const rootFolderId = process.env.GOOGLE_DRIVE_CASE_REPORTS_FOLDER_ID;
    if (!rootFolderId) throw new AppResponse(false, "CASE_REPORTS_FOLDER_NOT_CONFIGURED", null, 500);
    return rootFolderId;
}

export class SigningDocumentService {
    /** One page of documents, with the all / pending / signed counts for the same filters. */
    async list(opts: SigningListOptions) {
        const { query } = opts;
        const filtered = this.filteredWhere(opts);
        const where = opts.status ? { AND: [filtered, STATUS_WHERE[opts.status]] } : filtered;
        const [rows, total, all, signed] = await Promise.all([
            prisma.signingDocument.findMany({
                where,
                select: DOCUMENT_SELECT,
                orderBy: { createdAt: query.sortOrder },
                skip: query.skip,
                take: query.take,
            }),
            prisma.signingDocument.count({ where }),
            prisma.signingDocument.count({ where: filtered }),
            prisma.signingDocument.count({ where: { AND: [filtered, STATUS_WHERE.signed] } }),
        ]);
        return {
            data: rows,
            meta: { ...buildMeta(total, query.page, query.limit), counts: { all, pending: all - signed, signed } },
        };
    }

    async get(id: string) {
        const doc = await prisma.signingDocument.findUnique({ where: { id }, select: DOCUMENT_SELECT });
        if (!doc) throw new AppResponse(false, "SIGNING_DOCUMENT_NOT_FOUND", null, 404);
        return doc;
    }

    /** Creates a document; the client is optional here and is only required to send it. */
    async create(customerId: string | null, file: UploadedFile, sentById: string) {
        if (customerId) await this.assertCustomer(customerId);
        const original = await this.store(customerId, file);
        return prisma.signingDocument.create({
            data: {
                customerId,
                sentById,
                originalName: original.name,
                originalMime: original.mime,
                originalSize: original.size,
                originalDriveId: original.driveId,
            },
            select: DOCUMENT_SELECT,
        });
    }

    /** Chooses the client a document belongs to; required before it can be sent. */
    async assignCustomer(id: string, customerId: string) {
        await this.find(id);
        await this.assertCustomer(customerId);
        return prisma.signingDocument.update({
            where: { id },
            data: { customerId },
            select: DOCUMENT_SELECT,
        });
    }

    /** Swaps the original for a new file, before or after it was sent. */
    async replaceOriginal(id: string, file: UploadedFile) {
        const doc = await this.find(id);
        const original = await this.store(doc.customerId, file);
        const updated = await prisma.signingDocument.update({
            where: { id },
            data: {
                originalName: original.name,
                originalMime: original.mime,
                originalSize: original.size,
                originalDriveId: original.driveId,
            },
            select: DOCUMENT_SELECT,
        });
        await this.discard(doc.originalDriveId);
        return updated;
    }

    /** Records the copy the client signed and returned; replaces any earlier one. */
    async attachSigned(id: string, file: UploadedFile) {
        const doc = await this.find(id);
        const signed = await this.store(doc.customerId, file);
        const updated = await prisma.signingDocument.update({
            where: { id },
            data: {
                signedName: signed.name,
                signedMime: signed.mime,
                signedSize: signed.size,
                signedDriveId: signed.driveId,
                signedAt: new Date(),
            },
            select: DOCUMENT_SELECT,
        });
        if (doc.signedDriveId) await this.discard(doc.signedDriveId);
        return updated;
    }

    /** Sends the signed copy when available and records how it went out. */
    async send(id: string, channel: SendChannel, fileName?: string) {
        const doc = await this.find(id);
        if (!doc.customerId) throw new AppResponse(false, "SIGNING_DOCUMENT_NEEDS_CUSTOMER", null, 400);
        const signed = !!doc.signedDriveId;
        const buffer = await driveService.downloadFile(signed ? doc.signedDriveId! : doc.originalDriveId);
        const defaultName = (signed ? doc.signedName : doc.originalName) || doc.originalName;
        const extension = defaultName.match(/\.[^.]+$/)?.[0] ?? "";
        const requested = fileName?.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim();
        const name = requested ? requested.replace(/\.[^.]+$/, "") + extension : defaultName;
        await customers.sendDocument(
            doc.customerId,
            { originalname: name, buffer, mimetype: (signed ? doc.signedMime : doc.originalMime) || doc.originalMime },
            undefined,
            channel,
        );
        return this.markSent(id, SEND_CHANNEL[channel]);
    }

    /** Records that the original was handed over as a download. */
    async markDownloaded(id: string) {
        await this.find(id);
        return this.markSent(id, "DOWNLOAD");
    }

    async file(id: string, version: "original" | "signed") {
        const doc = await this.find(id);
        const driveId = version === "signed" ? doc.signedDriveId : doc.originalDriveId;
        if (!driveId) throw new AppResponse(false, "SIGNED_COPY_MISSING", null, 404);
        return {
            name: (version === "signed" ? doc.signedName : doc.originalName) ?? "",
            mime: (version === "signed" ? doc.signedMime : doc.originalMime) ?? "application/octet-stream",
            content: await driveService.downloadFile(driveId),
        };
    }

    async remove(id: string) {
        const doc = await this.find(id);
        await prisma.signingDocument.delete({ where: { id } });
        await this.discard(doc.originalDriveId);
        if (doc.signedDriveId) await this.discard(doc.signedDriveId);
        return { id };
    }

    private filteredWhere(opts: SigningListOptions): Prisma.SigningDocumentWhereInput {
        const { search } = opts.query;
        return {
            ...(search && {
                OR: [
                    { originalName: { contains: search, mode: "insensitive" } },
                    { customer: { fullName: { contains: search, mode: "insensitive" } } },
                ],
            }),
            ...(opts.kind && KIND_WHERE[opts.kind]),
            ...(opts.sentVia && { sentVia: opts.sentVia }),
            ...(opts.sentById && { sentById: opts.sentById }),
        };
    }

    private async find(id: string) {
        const doc = await prisma.signingDocument.findUnique({ where: { id } });
        if (!doc) throw new AppResponse(false, "SIGNING_DOCUMENT_NOT_FOUND", null, 404);
        return doc;
    }

    private markSent(id: string, sentVia: SigningDocumentChannel) {
        return prisma.signingDocument.update({
            where: { id },
            data: { sentVia, sentAt: new Date() },
            select: DOCUMENT_SELECT,
        });
    }

    private async assertCustomer(customerId: string) {
        const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { isDeleted: true } });
        if (!customer || customer.isDeleted) throw new AppResponse(false, "CUSTOMER_NOT_FOUND", null, 404);
    }

    /**
     * Uploads a file to the client's Drive folder, or to the case-reports root
     * when the document has no client yet.
     */
    private async store(customerId: string | null, file: UploadedFile) {
        const name = fixFileNameEncoding(file.originalname);
        if (!SIGNING_DOCUMENT_EXTENSIONS.includes(fileExtension(name))) {
            throw new AppResponse(false, "SIGNING_DOCUMENT_UNSUPPORTED_TYPE", { allowed: SIGNING_DOCUMENT_EXTENSIONS }, 400);
        }
        const folderId = customerId ? await ensureCustomerFolder(customerId) : unassignedSigningFolderId();
        const uploaded = await driveService.uploadBuffer(name, file.buffer, folderId, file.mimetype);
        if (!uploaded.id) throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
        return { name, mime: file.mimetype, size: file.size, driveId: uploaded.id };
    }

    /** Best-effort: a Drive file left behind never fails the request that replaced it. */
    private async discard(driveId: string) {
        await driveService.deleteFile(driveId).catch((err) => {
            console.error("signing-document Drive cleanup failed:", err);
        });
    }
}
