import type { Role } from '@prisma/client';
import prisma from '../../core/db/prisma.js';
import { AppResponse } from '../../core/utils/AppResponse.js';
import { CasesService } from '../cases/cases.service.js';
import { parseListQuery, buildMeta } from '../../core/utils/pagination.js';
import type { FollowUpInput } from './follow-up-reports.validator.js';

type Actor = { id: string; role: Role };
const reportRelations = { attachment: true, createdBy: { select: { id: true, name: true } } };

export class FollowUpReportsService {
    async list(caseId: string, actor: Actor, query: Record<string, unknown> = {}) {
        await new CasesService().getById(caseId, actor);
        const page = parseListQuery(query);
        const where = { caseId, isDeleted: false, ...(page.search ? { content: { contains: page.search, mode: 'insensitive' as const } } : {}) };
        const [total, reports] = await Promise.all([
            prisma.caseFollowUp.count({ where }),
            prisma.caseFollowUp.findMany({ where, include: reportRelations, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: page.skip, take: page.take }),
        ]);
        return { data: reports, meta: buildMeta(total, page.page, page.limit) };
    }

    async get(id: string, actor: Actor) {
        const report = await prisma.caseFollowUp.findFirst({ where: { id, isDeleted: false }, include: { ...reportRelations, case: { include: { customer: { select: { fullName: true } } } } } });
        if (!report) throw new AppResponse(false, 'FOLLOW_UP_NOT_FOUND', null, 404);
        await new CasesService().getById(report.caseId, actor);
        return report;
    }

    async save(payload: FollowUpInput, actor: Actor, id?: string) {
        await new CasesService().getById(payload.caseId, actor);
        if (id) await this.assertReportEditable(id, payload, actor);
        if (payload.attachmentId) await this.assertAttachmentBelongsToCase(payload.attachmentId, payload.caseId);
        const { caseId: _caseId, ...placementAndContent } = payload;
        const reportContent = { ...placementAndContent, attachmentId: payload.attachmentId ?? null };
        return id
            ? prisma.caseFollowUp.update({ where: { id }, data: reportContent, include: reportRelations })
            : prisma.caseFollowUp.create({ data: { ...reportContent, caseId: payload.caseId, createdById: actor.id }, include: reportRelations });
    }

    async remove(id: string, actor: Actor) {
        const report = await this.get(id, actor);
        this.assertAuthorOrManager(report.createdById, actor);
        await prisma.caseFollowUp.update({ where: { id }, data: { isDeleted: true } });
    }
    private assertAuthorOrManager(authorId: string, actor: Actor) {
        if (authorId !== actor.id && !['ADMIN', 'MODERATOR'].includes(actor.role)) {
            throw new AppResponse(false, 'AUTH_UNAUTHORIZED', null, 403);
        }
    }

    private async assertReportEditable(reportId: string, payload: FollowUpInput, actor: Actor) {
        const previousReport = await this.get(reportId, actor);
        if (previousReport.caseId !== payload.caseId) {
            throw new AppResponse(false, 'AUTH_UNAUTHORIZED', null, 403);
        }
        this.assertAuthorOrManager(previousReport.createdById, actor);
    }

    private async assertAttachmentBelongsToCase(attachmentId: string, caseId: string) {
        const attachment = await prisma.caseAttachment.findFirst({
            where: { id: attachmentId, caseId },
            select: { id: true, mimeType: true, sizeBytes: true },
        });
        if (!attachment) throw new AppResponse(false, 'ATTACHMENT_NOT_FOUND', null, 404);
        if (!['image/png', 'image/jpeg'].includes(attachment.mimeType) || attachment.sizeBytes > 5 * 1024 * 1024) {
            throw new AppResponse(false, 'ATTACHMENT_UNSUPPORTED_TYPE', null, 400);
        }
    }

}
