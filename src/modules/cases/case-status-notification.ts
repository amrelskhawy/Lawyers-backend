import type { Case, CaseAssignmentStatus, CaseDegree, CaseStage } from "@prisma/client";
import { sendWhatsAppMessage } from "../../core/services/waapi/waapi.service.js";
import { buildCaseStageMessage, buildCaseStatusChangeMessage } from "./cases.messages.js";

type StatusSnapshot = Pick<Case, "id" | "caseNumber" | "caseStage" | "caseDegree" | "otherDegreeText" |
    "completedAt" | "isRealCustomer" | "assignmentStatus" | "consultantAssignmentStatus">;
type CustomerCaseStatus = StatusSnapshot & { customer: { fullName: string | null; phone: string | null } | null };
export type CustomerStatusNotification = { status: "sent" | "no_phone" | "failed" };

const STAGES: Record<CaseStage, string> = {
    FILE_REVIEW: "جاري دراسة الملفات", FILED: "تم رفع الدعوى", UNDER_REVIEW: "الدعوى تحت المراجعة",
    ACCEPTED: "تم قبول الدعوى", FIRST_INSTANCE: "المرحلة الابتدائية", APPEAL: "مرحلة الاستئناف",
    CASSATION: "مرحلة النقض", RETRIAL: "التماس إعادة النظر", ENFORCEMENT: "التنفيذ", ENFORCEMENT_ACCEPTED: "قبول التنفيذ",
};
const DEGREES: Record<CaseDegree, string> = {
    FIRST_INSTANCE: "الابتدائية", APPEAL: "الاستئناف", CASSATION: "النقض", PETITION: "الالتماس", OTHER: "أخرى",
};
const ASSIGNMENTS: Record<CaseAssignmentStatus, string> = {
    UNASSIGNED: "غير مكلّف", PENDING: "بانتظار قبول التكليف", ACCEPTED: "تم قبول التكليف", REJECTED: "تم رفض التكليف",
};
const STATUS_FIELDS: { label: string; labelFor: (snapshot: StatusSnapshot) => string }[] = [
    { label: "مرحلة القضية", labelFor: (snapshot) => snapshot.caseStage ? STAGES[snapshot.caseStage] : "لم تحدد" },
    { label: "درجة التقاضي", labelFor: (snapshot) => snapshot.caseDegree === "OTHER"
        ? (snapshot.otherDegreeText?.trim() || DEGREES.OTHER) : snapshot.caseDegree ? DEGREES[snapshot.caseDegree] : "لم تحدد" },
    { label: "حالة القضية", labelFor: (snapshot) => snapshot.completedAt ? "مكتملة" : "قيد المتابعة" },
    { label: "حالة تأكيد العميل", labelFor: (snapshot) => snapshot.isRealCustomer ? "عميل مؤكد" : "بانتظار التأكيد" },
    { label: "تكليف المحامي", labelFor: (snapshot) => ASSIGNMENTS[snapshot.assignmentStatus ?? "UNASSIGNED"] },
    { label: "تكليف المستشار", labelFor: (snapshot) => ASSIGNMENTS[snapshot.consultantAssignmentStatus ?? "UNASSIGNED"] },
];

export function caseStatusChanges(previous: StatusSnapshot, updated: StatusSnapshot): string[] {
    return STATUS_FIELDS.filter((field) => field.labelFor(previous) !== field.labelFor(updated))
        .map((field) => `${field.label}: ${field.labelFor(previous)} ← ${field.labelFor(updated)}`);
}

async function deliverStatusNotification(phone: string, message: string): Promise<CustomerStatusNotification> {
    try {
        await sendWhatsAppMessage(phone, message);
        return { status: "sent" };
    } catch (error) {
        // The case change has already committed; surface delivery failure without undoing it.
        console.error("Case status customer notification failed:", error);
        return { status: "failed" };
    }
}

function statusNotificationMessage(previous: StatusSnapshot, updated: CustomerCaseStatus, changes: string[]): string {
    if (updated.caseStage && previous.caseStage !== updated.caseStage) {
        const otherChanges = caseStatusChanges({ ...previous, caseStage: updated.caseStage }, updated);
        const details = otherChanges.length ? `\n\nتحديثات أخرى:\n${otherChanges.join("\n")}` : "";
        return `${buildCaseStageMessage(updated.caseStage)}${details}`;
    }
    return buildCaseStatusChangeMessage({
        customerName: updated.customer?.fullName,
        caseReference: updated.caseNumber?.trim() || updated.id.slice(0, 8),
        changes,
    });
}

export async function notifyCaseStatusChange<T extends CustomerCaseStatus>(previous: StatusSnapshot, updated: T)
    : Promise<T & { customerNotification?: CustomerStatusNotification }> {
    const changes = caseStatusChanges(previous, updated);
    if (!changes.length) return updated;
    const phone = updated.customer?.phone?.trim();
    if (!phone) return { ...updated, customerNotification: { status: "no_phone" } };
    const message = statusNotificationMessage(previous, updated, changes);
    return { ...updated, customerNotification: await deliverStatusNotification(phone, message) };
}
