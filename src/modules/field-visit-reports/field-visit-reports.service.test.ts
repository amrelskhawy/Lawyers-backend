import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
    case: { findUnique: vi.fn() },
    fieldVisitReport: { findFirst: vi.fn(), create: vi.fn() },
};

vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));

const { FieldVisitReportsService } = await import("./field-visit-reports.service.js");
const service = new FieldVisitReportsService();

beforeEach(() => vi.clearAllMocks());

describe("FieldVisitReportsService.create", () => {
    it("returns the active report for a case instead of creating a duplicate", async () => {
        const existingReport = { id: "report-1", caseId: "case-1", isDeleted: false };
        prismaMock.case.findUnique.mockResolvedValue({ id: "case-1", isDeleted: false });
        prismaMock.fieldVisitReport.findFirst.mockResolvedValue(existingReport);

        await expect(service.create("case-1", "user-1")).resolves.toBe(existingReport);

        expect(prismaMock.fieldVisitReport.create).not.toHaveBeenCalled();
    });

    it("creates a report when the case has no active report", async () => {
        const createdReport = { id: "report-2", caseId: "case-1", isDeleted: false };
        prismaMock.case.findUnique.mockResolvedValue({ id: "case-1", isDeleted: false });
        prismaMock.fieldVisitReport.findFirst.mockResolvedValue(null);
        prismaMock.fieldVisitReport.create.mockResolvedValue(createdReport);

        await expect(service.create("case-1", "user-1")).resolves.toBe(createdReport);

        expect(prismaMock.fieldVisitReport.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: { caseId: "case-1", createdById: "user-1" } }),
        );
    });
});
