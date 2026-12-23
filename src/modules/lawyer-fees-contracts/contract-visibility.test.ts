import { beforeEach, describe, expect, it, vi } from 'vitest';

const contracts = { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn(), groupBy: vi.fn() };
vi.mock('../../core/db/prisma.js', () => ({ default: { lawyerFeesContract: contracts } }));
vi.mock('../../core/services/google/drive.js', () => ({ driveService: {} }));
vi.mock('../../core/services/waapi/waapi.service.js', () => ({ sendWhatsAppMessage: vi.fn() }));
vi.mock('../../core/utils/email.js', () => ({ sendEmailWithTemplate: vi.fn() }));
vi.mock('./lawyer-fees-pdf.service.js', () => ({ renderLawyerFeesContractPdf: vi.fn() }));
const { LawyerFeesContractsService } = await import('./lawyer-fees-contracts.service.js');
const service = new LawyerFeesContractsService();

beforeEach(() => { vi.resetAllMocks(); contracts.findMany.mockResolvedValue([]); contracts.count.mockResolvedValue(0); contracts.groupBy.mockResolvedValue([]); });

describe('fee contract visibility', () => {
    it('preserves the saved signed PDF even when its design or record is older', async () => {
        const contract = {
            id: 'signed-contract', isDeleted: false,
            secondPartySignedAt: new Date('2025-01-01'),
            reportFileId: 'original-drive-file', reportUrl: 'https://drive.google.com/file/d/original-drive-file/view',
            reportGeneratedAt: new Date('2025-01-01'), updatedAt: new Date('2026-01-01'),
        };
        contracts.findUnique.mockResolvedValue(contract);
        await expect(service.generateAndUploadPdf(contract.id)).resolves.toEqual({ data: contract, regenerated: false });
        const { renderLawyerFeesContractPdf } = await import('./lawyer-fees-pdf.service.js');
        expect(renderLawyerFeesContractPdf).not.toHaveBeenCalled();
    });
    it.each(['LAWYER', 'CONSULTANT'])('scopes both rows and all summary counts for %s', async role => {
        await service.listPaginated({ page: '1' }, { id: 'staff', role });
        const where = contracts.findMany.mock.calls[0][0].where;
        expect(where.AND[0]).toMatchObject({ isDeleted: false, OR: [
            { createdById: 'staff' }, { case: { isDeleted: false, OR: [
                { preferredLawyerId: 'staff' }, { consultantId: 'staff' }, { tempLawyerId: 'staff' }, { tempConsultantId: 'staff' },
            ] } },
        ] });
        for (const [query] of [...contracts.count.mock.calls, ...contracts.groupBy.mock.calls]) expect(JSON.stringify(query.where)).toContain('staff');
    });
    it('refuses an out-of-scope contract before read or mutation', async () => {
        contracts.findFirst.mockResolvedValue(null);
        await expect(service.assertAccess('contract', { id: 'staff', role: 'LAWYER' })).rejects.toMatchObject({ statusCode: 404 });
    });
    it('returns correct complete-set summary metadata independently of page size', async () => {
        contracts.count.mockResolvedValueOnce(12).mockResolvedValueOnce(5).mockResolvedValueOnce(4).mockResolvedValueOnce(3);
        const result = await service.listPaginated({ page: '2', limit: '5' }, { id: 'admin', role: 'ADMIN' });
        expect(result.meta).toMatchObject({ total: 12, page: 2, summary: { total: 12, signed: 5, sent: 4, drafts: 3 } });
        expect(contracts.findMany.mock.calls[0][0]).toMatchObject({ skip: 5, take: 5 });
    });
    it('applies status and inclusive date filters to rows and currency totals', async () => {
        contracts.groupBy.mockResolvedValue([
            { currency: 'SAR', _sum: { totalFees: 55000 } },
            { currency: 'USD', _sum: { totalFees: 200 } },
        ]);
        const result = await service.listPaginated(
            { page: '1', status: 'DRAFT', contractFrom: '2026-11-01', contractTo: '2026-11-30' },
            { id: 'staff', role: 'LAWYER' },
        );
        const where = contracts.findMany.mock.calls[0][0].where;
        expect(where.AND).toContainEqual({ secondPartySignedAt: null, sentToClientAt: null });
        expect(where.AND).toContainEqual({ contractDate: { gte: new Date('2026-11-01T00:00:00Z'), lt: new Date('2026-12-01T00:00:00Z') } });
        expect(contracts.groupBy).toHaveBeenCalledWith({ by: ['currency'], where, _sum: { totalFees: true } });
        expect(result.meta?.summary.feesByCurrency).toEqual([
            { currency: 'SAR', total: 55000 },
            { currency: 'USD', total: 200 },
        ]);
    });
    it('ignores invalid calendar date bounds without passing invalid dates to Prisma', async () => {
        await service.listPaginated({ page: '1', contractFrom: '2026-02-31', contractTo: 'invalid' });
        expect(contracts.findMany.mock.calls[0][0].where.AND).toHaveLength(1);
    });
});
