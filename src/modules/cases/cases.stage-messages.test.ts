import { CaseStage } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { buildCaseStageMessage } from "./cases.messages.js";

const expectedProgress: Record<CaseStage, string> = {
    FILE_REVIEW: "جارٍ العمل على دراسة الملفات",
    FILED: "تم رفع الدعوى عبر منصة ناجز",
    UNDER_REVIEW: "تخضع حاليًا للمراجعة لدى الجهة المختصة",
    ACCEPTED: "تم قبول قيد الدعوى",
    FIRST_INSTANCE: "تسير حاليًا في مرحلتها الابتدائية",
    APPEAL: "القضية في مرحلة الاستئناف",
    CASSATION: "القضية في مرحلة النقض",
    RETRIAL: "القضية في مرحلة التماس إعادة النظر",
    ENFORCEMENT: "القضية دخلت مرحلة التنفيذ",
    ENFORCEMENT_ACCEPTED: "تم قبول طلب التنفيذ",
};

describe("case-stage customer messages", () => {
    for (const stage of Object.values(CaseStage)) {
        it(`explains ${stage} using the client's requested greeting and sign-off`, () => {
            const message = buildCaseStageMessage(stage);
            expect(message.startsWith("عزيزنا العميل،\nتهديكم شركة سعد البقمي للمحاماة والاستشارات القانونية أطيب التحايا")).toBe(true);
            expect(message).toContain(expectedProgress[stage]);
            expect(message.endsWith("مع تحيات شركة سعد البقمي للمحاماة والاستشارات القانونية\n-رفيقك القانوني-")).toBe(true);
            expect(message).not.toContain("00");
        });
    }
});
