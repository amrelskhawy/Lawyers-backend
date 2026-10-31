import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
    case: { findUnique: vi.fn() },
    fieldVisitReport: { create: vi.fn() },
};

vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));

const { FieldVisitReportsService } = await import("./field-visit-reports.service.js");
const service = new FieldVisitReportsService();

beforeEach(() => vi.clearAllMocks());

describe("FieldVisitReportsService.create", () => {
    it("creates a report for the case", async () => {
        const createdReport = { id: "report-2", caseId: "case-1", isDeleted: false };
        prismaMock.case.findUnique.mockResolvedValue({ id: "case-1", isDeleted: false });
        prismaMock.fieldVisitReport.create.mockResolvedValue(createdReport);

        await expect(service.create("case-1", "user-1")).resolves.toBe(createdReport);

        expect(prismaMock.fieldVisitReport.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: { caseId: "case-1", createdById: "user-1" } }),
        );
    });
});
