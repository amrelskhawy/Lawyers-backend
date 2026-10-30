import { Prisma } from "@prisma/client";
import prisma from "../../core/db/prisma.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { driveService } from "../../core/services/google/drive.js";
import { ensureCustomerFolder } from "../../core/services/google/customer-folder.js";
import { sendEmailWithTemplate } from "../../core/utils/email.js";
import { sendWhatsAppFile } from "../../core/services/waapi/waapi.service.js";
import type { SendChannel } from "../../core/utils/send-channel.js";
import { renderFieldVisitReportPdf } from "./field-visit-pdf.service.js";
import type { UpdateFieldVisitReportPayload } from "./field-visit-reports.validator.js";

// Same wording for WhatsApp caption and email body.
const INTRO_TEXT = `السلام عليكم ورحمة الله وبركاته...

تهديكم شركة سعد البقمي للمحاماة والاستشارات القانونية أطيب التحايا......

ونفيدكم بأنه تم إرفاق تقرير الزيارة الميدانية ... نرجو منكم الاطلاع عليه ... وتقبلو تحياتنا…`;

const fieldVisitInclude = {
    case: {
        include: {
            customer: {
                select: { id: true, fullName: true, email: true, phone: true },
            },
        },
    },
    createdBy: { select: { id: true, name: true } },
} satisfies Prisma.FieldVisitReportInclude;

export class FieldVisitReportsService {
    async listByCase(caseId: string) {
        return prisma.fieldVisitReport.findMany({
            where: { caseId, isDeleted: false },
            include: fieldVisitInclude,
            orderBy: { createdAt: "desc" },
        });
    }

    async getById(id: string) {
        const r = await prisma.fieldVisitReport.findUnique({
            where: { id },
            include: fieldVisitInclude,
        });
        if (!r || r.isDeleted) {
            throw new AppResponse(false, "FIELD_VISIT_REPORT_NOT_FOUND", null, 404);
        }
        return r;
    }

    /**
     * A case has a single field visit report: return the existing one if
     * present, otherwise create it. `created` tells the caller which happened.
     * The advisory lock serialises concurrent calls for the same case so a
     * double click can't create two reports.
     */
    async create(caseId: string, createdById: string) {
        const c = await prisma.case.findUnique({ where: { id: caseId } });
        if (!c || c.isDeleted) {
            throw new AppResponse(false, "CASE_NOT_FOUND", null, 404);
        }
        return prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`field-visit:${caseId}`}))`;
            const existing = await tx.fieldVisitReport.findFirst({
                where: { caseId, isDeleted: false },
                include: fieldVisitInclude,
                orderBy: { createdAt: "desc" },
            });
            if (existing) return { data: existing, created: false };
            const data = await tx.fieldVisitReport.create({
                data: { caseId, createdById, agencyNumber: c.agencyNumber ?? null },
                include: fieldVisitInclude,
            });
            return { data, created: true };
        });
    }

    async update(id: string, payload: UpdateFieldVisitReportPayload) {
        const existing = await prisma.fieldVisitReport.findUnique({ where: { id } });
        if (!existing || existing.isDeleted) {
            throw new AppResponse(false, "FIELD_VISIT_REPORT_NOT_FOUND", null, 404);
        }

        const data: Prisma.FieldVisitReportUpdateInput = {};
        if (payload.reviewDate !== undefined) {
            data.reviewDate = payload.reviewDate ? new Date(payload.reviewDate) : null;
        }
        for (const key of [
            "reviewLawyer",
            "reviewPlace",
            "agencyNumber",
            "clientName",
            "caseNumber",
            "reportSummary",
        ] as const) {
            if (payload[key] !== undefined) {
                (data as any)[key] = payload[key];
            }
        }

        return prisma.fieldVisitReport.update({
            where: { id },
            data,
            include: fieldVisitInclude,
        });
    }

    async remove(id: string) {
        const existing = await prisma.fieldVisitReport.findUnique({ where: { id } });
        if (!existing || existing.isDeleted) {
            throw new AppResponse(false, "FIELD_VISIT_REPORT_NOT_FOUND", null, 404);
        }
        await prisma.fieldVisitReport.update({ where: { id }, data: { isDeleted: true } });
        return { message: "FIELD_VISIT_REPORT_DELETED_SUCCESS" };
    }

    private ensureCustomerFolder(customerId: string): Promise<string> {
        return ensureCustomerFolder(customerId);
    }

    private isReportFresh(r: {
        reportFileId: string | null;
        reportGeneratedAt: Date | null;
        updatedAt: Date;
    }): boolean {
        return !!r.reportFileId && !!r.reportGeneratedAt && r.updatedAt <= r.reportGeneratedAt;
    }

    private async deleteOldReportFile(fileId: string | null) {
        if (!fileId) return;
        try { await driveService.deleteFile(fileId); } catch (err) {
            console.error("Old field-visit Drive delete failed (non-blocking):", err);
        }
    }

    async generateAndUploadPdf(id: string) {
        const r = await prisma.fieldVisitReport.findUnique({
            where: { id },
            include: fieldVisitInclude,
        });
        if (!r || r.isDeleted) {
            throw new AppResponse(false, "FIELD_VISIT_REPORT_NOT_FOUND", null, 404);
        }
        if (!r.case) {
            throw new AppResponse(false, "CASE_NOT_FOUND", null, 404);
        }

        if (this.isReportFresh(r)) {
            return { data: r, regenerated: false };
        }

        await this.deleteOldReportFile(r.reportFileId);
        const folderId = await this.ensureCustomerFolder(r.case.customerId);
        const buffer = await renderFieldVisitReportPdf(r);

        const fileName = `field-visit-${r.id.slice(0, 8)}-${Date.now()}.pdf`;
        const uploaded = await driveService.uploadBuffer(fileName, buffer, folderId);
        if (!uploaded.id) {
            throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
        }

        const updated = await prisma.fieldVisitReport.update({
            where: { id },
            data: {
                reportFileId: uploaded.id,
                reportUrl: uploaded.webViewLink ?? null,
                reportGeneratedAt: new Date(),
            },
            include: fieldVisitInclude,
        });
        return { data: updated, regenerated: true };
    }

    async sendToClient(id: string, channel: SendChannel) {
        const r = await prisma.fieldVisitReport.findUnique({
            where: { id },
            include: fieldVisitInclude,
        });
        if (!r || r.isDeleted) {
            throw new AppResponse(false, "FIELD_VISIT_REPORT_NOT_FOUND", null, 404);
        }
        const customer = r.case?.customer;
        if (channel === "whatsapp" && !customer?.phone) {
            throw new AppResponse(false, "CUSTOMER_PHONE_MISSING", null, 400);
        }
        if (channel === "email" && !customer?.email) {
            throw new AppResponse(false, "CUSTOMER_EMAIL_MISSING", null, 400);
        }

        let fileId: string;
        let webViewLink: string | null;
        let buffer: Buffer;
        let fileName: string;
        let regenerated: boolean;

        if (this.isReportFresh(r)) {
            fileId = r.reportFileId!;
            webViewLink = r.reportUrl;
            buffer = await driveService.downloadFile(fileId);
            fileName = `field-visit-${r.id.slice(0, 8)}.pdf`;
            regenerated = false;
        } else {
            await this.deleteOldReportFile(r.reportFileId);
            const folderId = await this.ensureCustomerFolder(r.case.customerId);
            buffer = await renderFieldVisitReportPdf(r);
            fileName = `field-visit-${r.id.slice(0, 8)}-${Date.now()}.pdf`;
            const uploaded = await driveService.uploadBuffer(fileName, buffer, folderId);
            if (!uploaded.id) {
                throw new AppResponse(false, "DRIVE_UPLOAD_FAILED", null, 500);
            }
            fileId = uploaded.id;
            webViewLink = uploaded.webViewLink ?? null;
            regenerated = true;
        }

        if (channel === "whatsapp") {
            let publicUrl = await driveService.makePublic(fileId);
            publicUrl += `&filename=${fileName}`;


            await sendWhatsAppFile(customer!.phone, publicUrl, INTRO_TEXT);
        } else {
            await sendEmailWithTemplate(
                customer!.email!,
                "تقرير الزيارة الميدانية - شركة سعد البقمي",
                "clientDocument",
                { title: "تقرير الزيارة الميدانية", message: INTRO_TEXT },
                [
                    {
                        filename: `field-visit-${r.id.slice(0, 8)}.pdf`,
                        content: buffer,
                        contentType: "application/pdf",
                    },
                ],
            );
        }

        const updateData: Prisma.FieldVisitReportUpdateInput = { sentToClientAt: new Date() };
        if (regenerated) {
            updateData.reportFileId = fileId;
            updateData.reportUrl = webViewLink;
            updateData.reportGeneratedAt = new Date();
        }

        const updated = await prisma.fieldVisitReport.update({
            where: { id },
            data: updateData,
            include: fieldVisitInclude,
        });
        return { data: updated, regenerated };
    }
}
