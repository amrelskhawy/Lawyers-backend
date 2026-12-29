import crypto from "crypto";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { driveService } from "../../core/services/google/drive.js";
import { ensureCustomerFolder } from "../../core/services/google/customer-folder.js";
import { sendWhatsAppFile } from "../../core/services/waapi/waapi.service.js";
import { sendEmailWithTemplate } from "../../core/utils/email.js";
import { PUBLIC_LINK_TTL_MS } from "../../core/constants/public-links.js";
import type { SendChannel } from "../../core/utils/send-channel.js";
import {
    ALLOWED_CASE_ATTACHMENT_EXTENSIONS,
    fileExtension,
    fixFileNameEncoding,
} from "../../core/utils/wa-file.js";
import type { Role } from "@prisma/client";

type Actor = { id: string; role: Role };

const STAFF: Role[] = ["ADMIN", "MODERATOR", "RECEPTIONIST"];

type UploadedFile = { originalname: string; buffer: Buffer; mimetype: string; size: number };

const UPLOAD_LINK_MAX_FAILED_ATTEMPTS = 5;

/**
 * Throw 404/403 unless the case exists and the actor may manage its files.
 * Mirrors the reminders access rule: staff always, lawyers only on their cases.
 */
async function assertCaseAccess(caseId: string, user: Actor) {
    const c = await prisma.case.findUnique({
        where: { id: caseId },
        select: {
            id: true,
            customerId: true,
            preferredLawyerId: true,
            consultantId: true,
            tempLawyerId: true,
            tempConsultantId: true,
            sessionReceiverId: true,
            isDeleted: true,
            customer: { select: { fullName: true, phone: true, email: true } },
        },
    });
    if (!c || c.isDeleted) throw new AppResponse(false, "CASE_NOT_FOUND", null, 404);
    const isCaseHandler = user.role === "LAWYER" || user.role === "CONSULTANT";
    if (
        isCaseHandler &&
        c.preferredLawyerId !== user.id &&
        c.consultantId !== user.id &&
        c.tempLawyerId !== user.id &&
        c.tempConsultantId !== user.id &&
        c.sessionReceiverId !== user.id
    ) {
        throw new AppResponse(false, "AUTH_UNAUTHORIZED", null, 403);
    }
    if (!STAFF.includes(user.role) && !isCaseHandler) {
        throw new AppResponse(false, "AUTH_UNAUTHORIZED", null, 403);
    }
    return c;
}

function buildUploadUrl(token: string): string {
    const base = (process.env.FRONTEND_URL || "").replace(/\/+$/, "");
    return `${base}/upload-files/${token}`;
}

export class AttachmentService {
    async downloadImage(id: string, user: Actor) {
        const attachment = await prisma.caseAttachment.findUnique({ where: { id } });
        if (!attachment) throw new AppResponse(false, 'ATTACHMENT_NOT_FOUND', null, 404);
        await assertCaseAccess(attachment.caseId, user);
        if (!['image/png', 'image/jpeg'].includes(attachment.mimeType) || attachment.sizeBytes > 5 * 1024 * 1024) {
            throw new AppResponse(false, 'ATTACHMENT_UNSUPPORTED_TYPE', null, 400);
        }
        return { buffer: await driveService.downloadFile(attachment.driveFileId), mimeType: attachment.mimeType };
    }

    async listByCase(caseId: string, user: Actor) {
        await assertCaseAccess(caseId, user);
        return prisma.caseAttachment.findMany({
            where: { caseId },
            orderBy: { createdAt: "desc" },
        });
    }

    /** Upload a device file into the customer's Drive folder and record it. */
    async upload(caseId: string, file: UploadedFile, user: Actor) {
        const c = await assertCaseAccess(caseId, user);
        return this.storeFile(caseId, c.customerId, file, user.id);
    }

    /** Push the file to the customer's Drive folder and record it on the case.
     *  `uploadedById` is null when the client uploaded through a public link. */
    private async storeFile(
        caseId: string,
        customerId: string,
        file: UploadedFile,
        uploadedById: string | null,
    ) {
        const fileName = fixFileNameEncoding(file.originalname);
        if (!ALLOWED_CASE_ATTACHMENT_EXTENSIONS.includes(fileExtension(fileName))) {
            throw new AppResponse(
                false,
                "ATTACHMENT_UNSUPPORTED_TYPE",
                { allowed: ALLOWED_CASE_ATTACHMENT_EXTENSIONS },
                400,
            );
        }

        const folderId = await ensureCustomerFolder(customerId);
        const uploaded = await driveService.uploadBuffer(
            fileName,
            file.buffer,
            folderId,
            file.mimetype,
        );
        if (!uploaded.id) {
            throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
        }
        const url = await driveService.makePublic(uploaded.id);

        return prisma.caseAttachment.create({
            data: {
                caseId,
                fileName,
                mimeType: file.mimetype,
                sizeBytes: file.size,
                driveFileId: uploaded.id,
                url: url ?? uploaded.webViewLink ?? "",
                uploadedById,
            },
        });
    }

    // --- Client upload link (public, national-ID protected) -----------------

    /**
     * Link for the client to upload files into their own folder. Reuses the
     * case's latest still-valid link so a link already shared keeps working;
     * otherwise issues a new one. The client's national ID is taken from their
     * lawyer-fees contract — without one the link can't be protected.
     */
    async createUploadLink(caseId: string, user: Actor) {
        const c = await assertCaseAccess(caseId, user);

        const existing = await prisma.caseUploadLink.findFirst({
            where: {
                caseId,
                expiresAt: { gt: new Date() },
                failedAttempts: { lt: UPLOAD_LINK_MAX_FAILED_ATTEMPTS },
            },
            orderBy: { createdAt: "desc" },
        });
        if (existing) {
            return { url: buildUploadUrl(existing.token), expiresAt: existing.expiresAt };
        }

        const contract = await prisma.lawyerFeesContract.findFirst({
            where: {
                isDeleted: false,
                clientIdNumber: { not: "" },
                OR: [{ caseId }, { customerId: c.customerId }],
            },
            orderBy: { createdAt: "desc" },
            select: { clientIdNumber: true },
        });
        const clientIdNumber = contract?.clientIdNumber?.trim();
        if (!clientIdNumber) {
            throw new AppResponse(false, "CLIENT_ID_NUMBER_REQUIRED_FOR_UPLOAD_LINK", null, 400);
        }

        const link = await prisma.caseUploadLink.create({
            data: {
                token: crypto.randomBytes(32).toString("hex"),
                caseId,
                clientIdNumber,
                expiresAt: new Date(Date.now() + PUBLIC_LINK_TTL_MS),
                createdById: user.id,
            },
        });
        return { url: buildUploadUrl(link.token), expiresAt: link.expiresAt };
    }

    /** Resolve a public upload link and check the national ID the client typed.
     *  Wrong IDs count toward a lockout so the ID can't be brute-forced. */
    private async loadVerifiedUploadLink(token: string, idNumber: string) {
        const link = await prisma.caseUploadLink.findUnique({
            where: { token },
            include: {
                case: { select: { id: true, customerId: true, isDeleted: true, customer: { select: { fullName: true } } } },
            },
        });
        if (!link || link.case.isDeleted) {
            throw new AppResponse(false, "UPLOAD_LINK_INVALID", null, 404);
        }
        if (link.expiresAt < new Date()) {
            throw new AppResponse(false, "UPLOAD_LINK_EXPIRED", null, 410);
        }
        if (link.failedAttempts >= UPLOAD_LINK_MAX_FAILED_ATTEMPTS) {
            throw new AppResponse(false, "UPLOAD_LINK_LOCKED", null, 429);
        }
        if (link.clientIdNumber !== String(idNumber ?? "").trim()) {
            await prisma.caseUploadLink.update({
                where: { id: link.id },
                data: { failedAttempts: { increment: 1 } },
            });
            throw new AppResponse(false, "IDENTITY_MISMATCH", null, 401);
        }
        return link;
    }

    async verifyUploadLink(token: string, idNumber: string) {
        const link = await this.loadVerifiedUploadLink(token, idNumber);
        return { clientName: link.case.customer?.fullName ?? null, expiresAt: link.expiresAt };
    }

    async uploadViaLink(token: string, idNumber: string, file: UploadedFile) {
        const link = await this.loadVerifiedUploadLink(token, idNumber);
        const att = await this.storeFile(link.caseId, link.case.customerId, file, null);
        // The client only learns what they sent — not the Drive id or link.
        return { id: att.id, fileName: att.fileName, createdAt: att.createdAt };
    }

    /**
     * Send the attachment to the client (customer) via WhatsApp or email.
     * An optional `message` is sent as the caption / email body; when omitted
     * we fall back to the file name so the message is never empty.
     */
    async send(id: string, user: Actor, message?: string, channel: SendChannel = "whatsapp") {
        const att = await prisma.caseAttachment.findUnique({ where: { id } });
        if (!att) throw new AppResponse(false, "ATTACHMENT_NOT_FOUND", null, 404);
        const c = await assertCaseAccess(att.caseId, user);

        const caption = message?.trim() || att.fileName;

        if (channel === "email") {
            const email = c.customer?.email;
            if (!email) throw new AppResponse(false, "CUSTOMER_EMAIL_MISSING", null, 400);
            const content = await driveService.downloadFile(att.driveFileId);
            await sendEmailWithTemplate(
                email,
                `${att.fileName} - شركة سعد البقمي`,
                "clientDocument",
                { title: att.fileName, message: caption },
                [{ filename: att.fileName, content, contentType: att.mimeType }],
            );
            return prisma.caseAttachment.update({
                where: { id },
                data: { sentAt: new Date() },
            });
        }

        const phone = c.customer?.phone;
        if (!phone) {
            throw new AppResponse(false, "ATTACHMENT_NO_RECIPIENT", null, 400);
        }

        try {
            // Same pattern as the working report sends: hand WAAPI the public
            // Drive URL with a `&filename=` suffix so it can detect the file type.
            // Encode the filename — user uploads have spaces/Arabic that
            // would otherwise produce a URL WAAPI cannot fetch.
            let publicUrl = await driveService.makePublic(att.driveFileId);
            publicUrl += `&filename=${encodeURIComponent(att.fileName)}`;
            await sendWhatsAppFile(phone, publicUrl, caption);
        } catch (e: any) {
            // WAAPI rejects unsupported/unreachable files — surface a clean 400
            // instead of a generic 500 so the client can show a useful message.
            throw new AppResponse(
                false,
                "ATTACHMENT_SEND_FAILED",
                { reason: e?.message ?? "send failed" },
                400,
            );
        }

        return prisma.caseAttachment.update({
            where: { id },
            data: { sentAt: new Date() },
        });
    }

    async remove(id: string, user: Actor) {
        const att = await prisma.caseAttachment.findUnique({ where: { id } });
        if (!att) throw new AppResponse(false, "ATTACHMENT_NOT_FOUND", null, 404);
        await assertCaseAccess(att.caseId, user);

        // Best-effort Drive cleanup — never block the row delete on it.
        try {
            await driveService.deleteFile(att.driveFileId);
        } catch (err) {
            console.error("Attachment Drive delete failed (non-blocking):", err);
        }

        await prisma.caseAttachment.delete({ where: { id } });
        return { id };
    }
}
