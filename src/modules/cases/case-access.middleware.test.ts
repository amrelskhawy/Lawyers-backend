import { beforeEach, describe, expect, it, vi } from 'vitest';

const prisma = { sessionReport: { findUnique: vi.fn() }, fieldVisitReport: { findUnique: vi.fn() } };
const getCase = vi.fn();
vi.mock('../../core/db/prisma.js', () => ({ default: prisma }));
vi.mock('./cases.service.js', () => ({ CasesService: class { getById = getCase; } }));
const { caseReportAccess } = await import('./case-access.middleware.js');
const caseId = '11111111-1111-4111-8111-111111111111';
const reportId = '22222222-2222-4222-8222-222222222222';

async function check(params: object, body = {}, role = 'LAWYER', kind: 'session' | 'visit' = 'session') {
    const next = vi.fn();
    caseReportAccess(kind)({ params, body, user: { id: 'worker', role } } as any, {} as any, next);
    await vi.waitFor(() => expect(next).toHaveBeenCalled());
    return next.mock.calls[0][0];
}

beforeEach(() => {
    vi.resetAllMocks();
    prisma.sessionReport.findUnique.mockResolvedValue({ caseId, isDeleted: false });
    prisma.fieldVisitReport.findUnique.mockResolvedValue({ caseId, isDeleted: false });
    getCase.mockResolvedValue({ id: caseId });
});

describe('case report access', () => {
    it.each(['session', 'visit'] as const)('checks the existing %s report case before allowing edits', async kind => {
        expect(await check({ id: reportId }, {}, 'LAWYER', kind)).toBeUndefined();
        expect(getCase).toHaveBeenCalledWith(caseId, expect.objectContaining({ role: 'LAWYER' }));
    });
    it('rejects changing a report to a different case before checking assignment', async () => {
        expect(await check({ id: reportId }, { caseId: '33333333-3333-4333-8333-333333333333' })).toMatchObject({ statusCode: 403 });
        expect(getCase).not.toHaveBeenCalled();
    });
    it('propagates a denied assignment without authorizing the request', async () => {
        getCase.mockRejectedValue({ statusCode: 403 });
        expect(await check({ id: reportId })).toMatchObject({ statusCode: 403 });
    });
    it('rejects malformed report identifiers before querying', async () => {
        expect(await check({ id: 'invalid' })).toMatchObject({ statusCode: 400 });
        expect(prisma.sessionReport.findUnique).not.toHaveBeenCalled();
    });
    it('keeps manager access without requiring an assignment', async () => {
        expect(await check({ id: reportId }, {}, 'ADMIN')).toBeUndefined();
        expect(getCase).not.toHaveBeenCalled();
    });
});
