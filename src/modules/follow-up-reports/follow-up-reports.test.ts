import { beforeEach, describe, expect, it, vi } from 'vitest';

const prisma = {
    caseFollowUp: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn() },
    caseAttachment: { findFirst: vi.fn() },
};
const getCase = vi.fn();
vi.mock('../../core/db/prisma.js', () => ({ default: prisma }));
vi.mock('../cases/cases.service.js', () => ({ CasesService: class { getById = getCase; } }));
const { FollowUpReportsService } = await import('./follow-up-reports.service.js');
const { FollowUpPayload } = await import('./follow-up-reports.validator.js');
const { followUpHtml } = await import('./follow-up-report-pdf.js');
const service = new FollowUpReportsService();
const actor = { id: 'worker', role: 'LAWYER' as const };
const report = { id: 'report', caseId: 'case', content: 'Details', createdById: actor.id, attachment: null };

beforeEach(() => {
    vi.resetAllMocks();
    getCase.mockResolvedValue({ id: 'case' });
    prisma.caseFollowUp.findFirst.mockResolvedValue(report);
    prisma.caseFollowUp.count.mockResolvedValue(0);
    prisma.caseFollowUp.findMany.mockResolvedValue([]);
});

describe('manual follow-up reports', () => {
    it('persists image placement when saving a report', async () => {
        const placement = { attachmentX: .2, attachmentY: .5, attachmentWidth: .3, attachmentHeight: .15 };
        await service.save({ caseId: 'case', content: 'Updated', ...placement }, actor, 'report');
        expect(prisma.caseFollowUp.update).toHaveBeenCalledWith(expect.objectContaining({
            data: { content: 'Updated', attachmentId: null, ...placement },
        }));
    });
    it('rejects images outside the page and non-image attachments', async () => {
        const caseId = 'bdfb28ae-28cd-4c41-a66b-f2d193594f3b';
        expect(FollowUpPayload.safeParse({ caseId, content: 'Text', attachmentX: .9, attachmentWidth: .3 }).success).toBe(false);
        expect(FollowUpPayload.safeParse({ caseId, content: 'Text', attachmentHeight: -.1 }).success).toBe(false);
        prisma.caseAttachment.findFirst.mockResolvedValue({ id: 'pdf', mimeType: 'application/pdf', sizeBytes: 100 });
        await expect(service.save({ caseId: 'case', content: 'Text', attachmentId: 'pdf' }, actor)).rejects.toMatchObject({ statusCode: 400 });
        expect(prisma.caseFollowUp.create).not.toHaveBeenCalled();
    });
    it('does not read reports when the case is outside the actor scope', async () => {
        getCase.mockRejectedValue({ statusCode: 403 });
        await expect(service.list('case', actor)).rejects.toMatchObject({ statusCode: 403 });
        expect(prisma.caseFollowUp.findMany).not.toHaveBeenCalled();
    });
    it('paginates and searches only live reports on the selected case', async () => {
        await service.list('case', actor, { page: '2', limit: '10', search: 'note' });
        expect(prisma.caseFollowUp.findMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { caseId: 'case', isDeleted: false, content: { contains: 'note', mode: 'insensitive' } }, skip: 10, take: 10,
        }));
    });
    it('rejects an attachment from another case before saving', async () => {
        prisma.caseAttachment.findFirst.mockResolvedValue(null);
        await expect(service.save({ caseId: 'case', content: 'Follow up', attachmentId: 'foreign' }, actor)).rejects.toMatchObject({ statusCode: 404 });
        expect(prisma.caseFollowUp.create).not.toHaveBeenCalled();
    });
    it('allows a worker to edit their own report but forbids changing its case', async () => {
        await service.save({ caseId: 'case', content: 'Updated' }, actor, 'report');
        expect(prisma.caseFollowUp.update).toHaveBeenCalledWith(expect.objectContaining({ data: { content: 'Updated', attachmentId: null } }));
        await expect(service.save({ caseId: 'other-case', content: 'Updated' }, actor, 'report')).rejects.toMatchObject({ statusCode: 403 });
    });
    it('forbids editing and deleting another worker’s report', async () => {
        prisma.caseFollowUp.findFirst.mockResolvedValue({ ...report, createdById: 'someone-else' });
        await expect(service.save({ caseId: 'case', content: 'Updated' }, actor, 'report')).rejects.toMatchObject({ statusCode: 403 });
        await expect(service.remove('report', actor)).rejects.toMatchObject({ statusCode: 403 });
        expect(prisma.caseFollowUp.update).not.toHaveBeenCalled();
    });
    it('allows a manager to soft-delete a report', async () => {
        await service.remove('report', { id: 'manager', role: 'MODERATOR' });
        expect(prisma.caseFollowUp.update).toHaveBeenCalledWith({ where: { id: 'report' }, data: { isDeleted: true } });
    });
    it('rejects blank content, arbitrary fields and malformed ids', () => {
        const id = 'bdfb28ae-28cd-4c41-a66b-f2d193594f3b';
        expect(FollowUpPayload.safeParse({ caseId: id, content: '  ' }).success).toBe(false);
        expect(FollowUpPayload.safeParse({ caseId: id, content: 'Valid', createdById: 'attacker' }).success).toBe(false);
        expect(FollowUpPayload.safeParse({ caseId: 'bad', content: 'Valid' }).success).toBe(false);
    });
    it('escapes customer-supplied content in printable reports', () => {
        const html = followUpHtml({ content: '<script>alert(1)</script>', createdAt: new Date('2026-12-01'), case: { caseNumber: '123', customer: { fullName: '<img src=x>' } } });
        expect(html).not.toContain('<script>');
        expect(html).not.toContain('<img src=x>');
        expect(html).toContain('&lt;script&gt;');
    });
});
