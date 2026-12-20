import { describe, it, expect, vi, beforeEach } from "vitest";

const prismaMock = {
    case: { findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() },
};

vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
// Collaborators pulled in transitively by the service — stub to no-ops.
vi.mock("../../core/services/google/drive.js", () => ({ driveService: {} }));
vi.mock("../../core/services/google/customer-folder.js", () => ({ ensureCustomerFolder: vi.fn() }));
vi.mock("../../core/services/waapi/waapi.service.js", () => ({
    sendWhatsAppFile: vi.fn(),
    sendWhatsAppMessage: vi.fn(),
}));
vi.mock("../../core/utils/email.js", () => ({ sendEmailWithTemplate: vi.fn() }));
vi.mock("./case-pdf.service.js", () => ({ renderCaseReportPdf: vi.fn() }));

const { CasesService } = await import("./cases.service.js");

const cases = new CasesService();
const LAWYER = { id: "u-lawyer", role: "LAWYER" };
const PAGE = { page: "1", limit: "10" };

beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.case.findMany.mockResolvedValue([]);
    prismaMock.case.count.mockResolvedValue(0);
    prismaMock.case.groupBy.mockResolvedValue([]);
});

/** The `where` the table rows were fetched with, flattened to its AND parts. */
function listedWhereParts() {
    const { where } = prismaMock.case.findMany.mock.calls[0][0];
    const [scoped, state] = where.AND;
    return { scoped: scoped.AND, state };
}

describe("CasesService.list (table) for a lawyer", () => {
    it('includes open and closed cases for the total card without relaxing case access', async () => {
        await cases.list(LAWYER, { query: PAGE, includeClosed: true, isRealCustomer: true });
        const { where } = prismaMock.case.findMany.mock.calls[0][0];
        expect(where.AND).toContainEqual({ isDeleted: false });
        expect(where.AND).toContainEqual({ isRealCustomer: true });
        expect(where.AND).toContainEqual({ OR: expect.arrayContaining([{ preferredLawyerId: LAWYER.id }]) });
        expect(JSON.stringify(where)).not.toContain('completedAt');
    });
    it("shows only the lawyer's own open cases by default", async () => {
        await cases.list(LAWYER, { query: PAGE });

        const { scoped, state } = listedWhereParts();
        expect(scoped).toContainEqual({
            OR: expect.arrayContaining([{ preferredLawyerId: LAWYER.id }]),
        });
        expect(state).toEqual({ completedAt: null });
    });

    it("shows only the lawyer's own closed cases when the closed filter is on", async () => {
        await cases.list(LAWYER, { query: PAGE, onlyClosed: true });

        const { scoped, state } = listedWhereParts();
        expect(scoped).toContainEqual({
            OR: expect.arrayContaining([{ preferredLawyerId: LAWYER.id }]),
        });
        expect(state).toEqual({ completedAt: { not: null } });
    });

    it("shows only the lawyer's open cases with no session date when the unscheduled filter is on", async () => {
        await cases.list(LAWYER, { query: PAGE, onlyUnscheduled: true });

        const { scoped, state } = listedWhereParts();
        expect(scoped).toContainEqual({ sessionDate: null });
        expect(state).toEqual({ completedAt: null });
    });
});

describe('CasesService.overview', () => {
    const start = new Date('2026-12-11T21:00:00Z');
    const tomorrow = new Date('2026-12-12T21:00:00Z');
    const week = new Date('2026-12-18T21:00:00Z');

    it.each(['LAWYER', 'CONSULTANT'])('scopes every query to %s assignments and limits previews', async role => {
        await cases.overview({ id: 'staff-id', role }, start, tomorrow, week);
        for (const [query] of [...prismaMock.case.findMany.mock.calls, ...prismaMock.case.count.mock.calls]) {
            expect(query.where.AND[0].AND[0].AND).toContainEqual({ isDeleted: false });
            expect(query.where.AND[0].AND[0].AND).toContainEqual({ OR: [
                { preferredLawyerId: 'staff-id' }, { consultantId: 'staff-id' },
                { tempLawyerId: 'staff-id' }, { tempConsultantId: 'staff-id' },
            ] });
            expect(query.where.AND[0].AND[1]).toEqual({ completedAt: null });
        }
        expect(prismaMock.case.findMany.mock.calls.map(([query]) => query.take)).toEqual([30, 3]);
        expect(prismaMock.case.findMany.mock.calls[0][0].select.customer).toEqual({ select: { fullName: true } });
    });

    it('counts a complete Saudi day independently of the bounded session preview', async () => {
        prismaMock.case.count.mockResolvedValueOnce(50).mockResolvedValueOnce(40).mockResolvedValueOnce(200);
        const result = await cases.overview({ id: 'admin', role: 'ADMIN' }, start, tomorrow, week);
        expect(result).toMatchObject({ activeCases: 50, todaySessions: 40, weekSessions: 200 });
        expect(prismaMock.case.count.mock.calls[1][0].where.AND[1]).toEqual({ sessionDate: { gte: start, lt: tomorrow } });
    });
});

describe("CasesService.listUnscheduled", () => {
    it("lists only never-scheduled cases when scheduling is 'none'", async () => {
        await cases.listUnscheduled(LAWYER, { query: PAGE, scheduling: "none" });
        const { where } = prismaMock.case.findMany.mock.calls[0][0];
        expect(where.AND[1]).toEqual({ completedAt: null, sessionDate: null });
    });

    it("returns never-scheduled and past-session counts in the meta", async () => {
        prismaMock.case.count.mockResolvedValueOnce(5).mockResolvedValueOnce(3).mockResolvedValueOnce(2);
        const { meta } = await cases.listUnscheduled(LAWYER, { query: PAGE });
        expect(meta).toMatchObject({ total: 5, neverScheduledCount: 3, pastSessionCount: 2 });
    });
});
