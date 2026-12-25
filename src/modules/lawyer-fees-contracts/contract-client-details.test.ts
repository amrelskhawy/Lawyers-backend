import { describe, expect, it, vi, beforeEach } from 'vitest';

const db = {
    lawyerFeesContract: { findFirst: vi.fn(), create: vi.fn() },
    customer: { findUnique: vi.fn() },
    case: { findUnique: vi.fn() },
};
vi.mock('../../core/db/prisma.js', () => ({ default: db }));
vi.mock('../../core/services/google/drive.js', () => ({ driveService: {} }));
vi.mock('../../core/services/waapi/waapi.service.js', () => ({ sendWhatsAppMessage: vi.fn() }));
vi.mock('../../core/utils/email.js', () => ({ sendEmailWithTemplate: vi.fn() }));
vi.mock('./lawyer-fees-pdf.service.js', () => ({ renderLawyerFeesContractPdf: vi.fn() }));
const { LawyerFeesContractsService } = await import('./lawyer-fees-contracts.service.js');
const service = new LawyerFeesContractsService();
beforeEach(() => {
    vi.clearAllMocks();
    db.lawyerFeesContract.findFirst.mockResolvedValue(null);
    db.customer.findUnique.mockResolvedValue({ id: 'client', fullName: 'Client', nationalId: '0123456789', phone: '+966555555555', isDeleted: false });
    db.case.findUnique.mockResolvedValue({ customerId: 'client', isDeleted: false });
});
it.each([{ customerId: 'client' }, { caseId: 'case' }])('copies profile details on creation: %j', async payload => {
    await service.create(payload, 'admin');
    expect(db.lawyerFeesContract.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ customerId: 'client', clientName: 'Client', clientIdNumber: '0123456789', clientPhone: '+966555555555' }),
        include: expect.objectContaining({ customer: expect.objectContaining({ select: expect.objectContaining({ nationalId: true }) }) }),
    }));
});
it('allows an unlinked contract', async () => {
    await service.create({}, 'admin');
    expect(db.customer.findUnique).not.toHaveBeenCalled();
    expect(db.lawyerFeesContract.create.mock.calls[0][0].data.clientIdNumber).toBeNull();
});
