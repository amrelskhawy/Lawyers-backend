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
