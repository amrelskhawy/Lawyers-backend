import { beforeEach, describe, expect, it, vi } from "vitest";
const prismaMock = { case: { findUnique: vi.fn(), update: vi.fn() }, user: { findUnique: vi.fn() } };
const sendWhatsAppMessage = vi.fn();
vi.mock("../../core/db/prisma.js", () => ({ default: prismaMock }));
vi.mock("../../core/services/google/drive.js", () => ({ driveService: {} }));
vi.mock("../../core/services/google/customer-folder.js", () => ({ ensureCustomerFolder: vi.fn() }));
vi.mock("../../core/services/waapi/waapi.service.js", () => ({ sendWhatsAppMessage, sendWhatsAppFile: vi.fn() }));
vi.mock("../../core/utils/email.js", () => ({ sendEmailWithTemplate: vi.fn() }));
vi.mock("./case-pdf.service.js", () => ({ renderCaseReportPdf: vi.fn() }));
const { CasesService } = await import("./cases.service.js");
const service = new CasesService();
const base = {
    id: "case1", customerId: "customer1", caseNumber: "123", isDeleted: false, isRealCustomer: false,
    caseStage: "FILE_REVIEW", caseDegree: "FIRST_INSTANCE", otherDegreeText: null, completedAt: null,
    preferredLawyerId: "lawyer1", assignmentStatus: "PENDING", consultantId: null, consultantAssignmentStatus: "UNASSIGNED",
    customer: { phone: "966500123456", fullName: "عميل" },
};
beforeEach(() => {
    vi.clearAllMocks();
    sendWhatsAppMessage.mockResolvedValue({});
    prismaMock.case.findUnique.mockResolvedValue(base);
    prismaMock.user.findUnique.mockResolvedValue({ id: "lawyer1", role: "LAWYER", name: "محامي" });
});

describe("CasesService automatic customer notifications", () => {
    const commands = [
        { name: "stage", changes: { caseStage: "RETRIAL" }, invoke: () => service.setStage("case1", { caseStage: "RETRIAL" }, "admin", "ADMIN") },
        { name: "degree", changes: { caseDegree: "APPEAL" }, invoke: () => service.setDegree("case1", { caseDegree: "APPEAL" }, "admin", "ADMIN") },
        { name: "general degree update", changes: { caseDegree: "APPEAL" }, invoke: () => service.update("case1", { caseDegree: "APPEAL" }, "admin", "ADMIN") },
        { name: "client confirmation", changes: { isRealCustomer: true }, invoke: () => service.update("case1", { isRealCustomer: true }, "admin", "ADMIN") },
    ];
    for (const command of commands) {
        it(`notifies after persisting ${command.name}`, async () => {
            prismaMock.case.update.mockResolvedValue({ ...base, ...command.changes });
            const updated = await command.invoke();
            expect(prismaMock.case.update).toHaveBeenCalledWith(expect.objectContaining({
                data: expect.objectContaining(command.changes),
            }));
            expect(updated.customerNotification).toEqual({ status: "sent" });
            expect(sendWhatsAppMessage).toHaveBeenCalledOnce();
            expect(sendWhatsAppMessage.mock.invocationCallOrder[0]).toBeGreaterThan(prismaMock.case.update.mock.invocationCallOrder[0]);
            expect(sendWhatsAppMessage.mock.calls[0][1]).not.toContain("internal reason");
        });
    }

    const internalCommands = [
        { name: "assignment acceptance", changes: { assignmentStatus: "ACCEPTED" }, invoke: () => service.acceptAssignment("case1", "lawyer1", "LAWYER") },
        { name: "assignment rejection", changes: { assignmentStatus: "REJECTED" }, invoke: () => service.rejectAssignment("case1", "lawyer1", "internal reason", "LAWYER") },
        { name: "unassignment", changes: { assignmentStatus: "UNASSIGNED" }, invoke: () => service.unassign("case1", "admin", "LAWYER") },
        { name: "consultant acceptance", changes: { consultantAssignmentStatus: "ACCEPTED" }, invoke: () => service.acceptAssignment("case1", "consultant1", "CONSULTANT") },
        { name: "consultant rejection", changes: { consultantAssignmentStatus: "REJECTED" }, invoke: () => service.rejectAssignment("case1", "consultant1", "internal reason", "CONSULTANT") },
    ];
    for (const command of internalCommands) {
        it(`persists ${command.name} without messaging the customer`, async () => {
            prismaMock.case.findUnique.mockResolvedValue({ ...base, consultantId: "consultant1", consultantAssignmentStatus: "PENDING" });
            prismaMock.case.update.mockResolvedValue({ ...base, ...command.changes });
            const updated = await command.invoke();
            expect(prismaMock.case.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining(command.changes) }));
            expect(updated.customerNotification).toBeUndefined();
            expect(sendWhatsAppMessage).not.toHaveBeenCalled();
        });
    }

    it("does not notify the customer when a lawyer is first assigned", async () => {
        prismaMock.case.findUnique.mockResolvedValue({ ...base, assignmentStatus: "UNASSIGNED", preferredLawyerId: null });
        prismaMock.case.update.mockResolvedValue(base);
        await service.assign("case1", { kind: "LAWYER", lawyerId: "lawyer1" }, "admin");
        expect(sendWhatsAppMessage).not.toHaveBeenCalled();
    });

    it("does not notify after a failed database write", async () => {
        prismaMock.case.update.mockRejectedValue(new Error("Database unavailable"));
        await expect(service.setStage("case1", { caseStage: "RETRIAL" }, "admin", "ADMIN")).rejects.toThrow("Database unavailable");
        expect(sendWhatsAppMessage).not.toHaveBeenCalled();
    });

    it("does not notify or write when permission is denied", async () => {
        await expect(service.setStage("case1", { caseStage: "RETRIAL" }, "other-lawyer", "LAWYER"))
            .rejects.toMatchObject({ message: "CASE_NOT_ASSIGNED_TO_YOU" });
        expect(prismaMock.case.update).not.toHaveBeenCalled();
        expect(sendWhatsAppMessage).not.toHaveBeenCalled();
    });
});
