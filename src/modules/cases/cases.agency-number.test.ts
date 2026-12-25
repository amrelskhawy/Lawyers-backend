import { describe, it, expect, vi, beforeEach } from "vitest";

const prismaMock = {
    customer: { findUnique: vi.fn() },
    case: { create: vi.fn() },
};
vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
vi.mock("../../core/services/google/drive.js", () => ({ driveService: {} }));
vi.mock("../../core/services/google/customer-folder.js", () => ({ ensureCustomerFolder: vi.fn() }));
vi.mock("../../core/services/waapi/waapi.service.js", () => ({ sendWhatsAppFile: vi.fn(), sendWhatsAppMessage: vi.fn() }));
vi.mock("../../core/utils/email.js", () => ({ sendEmailWithTemplate: vi.fn() }));
vi.mock("./case-pdf.service.js", () => ({ renderCaseReportPdf: vi.fn() }));

const { CasesService } = await import("./cases.service.js");
const service = new CasesService();

beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.customer.findUnique.mockResolvedValue({ id: "client", isDeleted: false, agencyNumber: "AG-123" });
});

describe("client-owned agency number", () => {
    it("never copies the agency number onto a new case", async () => {
        await service.create({ customerId: "client", caseType: "LABOR", caseDate: "2026-12-25" }, "admin");
        const query = prismaMock.case.create.mock.calls[0][0];
        expect(query.data).not.toHaveProperty("agencyNumber");
        expect(query.include.customer.select.agencyNumber).toBe(true);
    });
});
