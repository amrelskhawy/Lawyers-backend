import { beforeEach, describe, expect, it, vi } from "vitest";

const sendWhatsAppMessage = vi.fn();
vi.mock("../../core/services/waapi/waapi.service.js", () => ({ sendWhatsAppMessage }));
const { caseStatusChanges, notifyCaseStatusChange } = await import("./case-status-notification.js");
type StatusCase = Parameters<typeof notifyCaseStatusChange>[1];
function statusCase(overrides: Partial<StatusCase> = {}): StatusCase {
    return {
        id: "case-123", caseNumber: "12345", caseStage: "FILE_REVIEW", caseDegree: "FIRST_INSTANCE",
        otherDegreeText: null, completedAt: null, isRealCustomer: false,
        assignmentStatus: "UNASSIGNED", consultantAssignmentStatus: "UNASSIGNED",
        customer: { phone: "966500123456", fullName: "عميل الاختبار" }, ...overrides,
    };
}

beforeEach(() => { vi.clearAllMocks(); sendWhatsAppMessage.mockResolvedValue({}); });

describe("customer case-status notifications", () => {
    const changes: Partial<StatusCase>[] = [
        { caseStage: "RETRIAL" }, { caseDegree: "APPEAL" }, { completedAt: new Date() },
        { isRealCustomer: true },
    ];
    for (const change of changes) {
        it(`notifies the case customer when ${Object.keys(change)[0]} changes`, async () => {
            const updated = await notifyCaseStatusChange(statusCase(), statusCase(change));
            expect(sendWhatsAppMessage).toHaveBeenCalledOnce();
            expect(sendWhatsAppMessage).toHaveBeenCalledWith("966500123456", expect.any(String));
            expect(sendWhatsAppMessage.mock.calls[0][1]).toContain("12345");
            if (change.caseStage) {
                expect(sendWhatsAppMessage.mock.calls[0][1]).toContain("نفيدكم بأن القضية في مرحلة التماس إعادة النظر");
            } else {
                expect(sendWhatsAppMessage.mock.calls[0][1]).toContain("12345");
            }
            expect(updated.customerNotification).toEqual({ status: "sent" });
        });
    }

    for (const field of ['assignmentStatus', 'consultantAssignmentStatus'] as const) {
        for (const status of ['PENDING', 'ACCEPTED', 'REJECTED', 'UNASSIGNED'] as const) {
            it(`does not notify the customer about ${field} becoming ${status}`, async () => {
                const previous = statusCase({ [field]: 'PENDING' });
                const updated = statusCase({ [field]: status });
                expect(await notifyCaseStatusChange(previous, updated)).toEqual(updated);
                expect(sendWhatsAppMessage).not.toHaveBeenCalled();
            });
        }
    }

    it("excludes internal assignment changes from a case stage notification", async () => {
        await notifyCaseStatusChange(statusCase(), statusCase({ caseStage: 'APPEAL', assignmentStatus: 'REJECTED', consultantAssignmentStatus: 'ACCEPTED' }));
        expect(sendWhatsAppMessage).toHaveBeenCalledOnce();
        expect(sendWhatsAppMessage.mock.calls[0][1]).not.toContain('تكليف');
    });

    it("uses Arabic stage labels and combines multiple changes in one message", async () => {
        await notifyCaseStatusChange(statusCase(), statusCase({ caseStage: "RETRIAL", caseDegree: "APPEAL" }));
        expect(sendWhatsAppMessage).toHaveBeenCalledOnce();
        const message = sendWhatsAppMessage.mock.calls[0][1];
        expect(message).toContain("التماس إعادة النظر");
        expect(message).toContain("الاستئناف");
        expect(message).not.toContain("RETRIAL");
    });

    it("does not resend when unchanged statuses are saved again", async () => {
        const current = statusCase();
        expect(await notifyCaseStatusChange(current, { ...current })).toEqual(current);
        expect(sendWhatsAppMessage).not.toHaveBeenCalled();
    });

    it("notifies when the custom degree changes or a case reopens", () => {
        expect(caseStatusChanges(statusCase({ caseDegree: "OTHER", otherDegreeText: "سابق" }),
            statusCase({ caseDegree: "OTHER", otherDegreeText: "جديد" }))).toHaveLength(1);
        expect(caseStatusChanges(statusCase({ completedAt: new Date() }), statusCase())).toEqual([
            "حالة القضية: مكتملة ← قيد المتابعة",
        ]);
    });

    it("reports a missing customer phone without calling the provider", async () => {
        const updated = await notifyCaseStatusChange(statusCase(), statusCase({ caseStage: "APPEAL", customer: null }));
        expect(updated.customerNotification).toEqual({ status: "no_phone" });
        expect(sendWhatsAppMessage).not.toHaveBeenCalled();
    });

    it("preserves the saved case and reports delivery failure", async () => {
        sendWhatsAppMessage.mockRejectedValue(new Error("Provider unavailable"));
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
            const updated = await notifyCaseStatusChange(statusCase(), statusCase({ caseStage: "APPEAL" }));
            expect(updated.caseStage).toBe("APPEAL");
            expect(updated.customerNotification).toEqual({ status: "failed" });
            expect(consoleError).toHaveBeenCalled();
        } finally { consoleError.mockRestore(); }
    });
});
