import { describe, it, expect, vi, beforeEach } from "vitest";

// In-memory stand-in for the two tables, so the history invariants run end to end.
const db = vi.hoisted(() => ({ case: {} as any, sessions: [] as any[] }));

vi.mock("../../core/db/prisma.js", () => ({
    default: {
        case: {
            findUnique: vi.fn(async () => ({ ...db.case, sessions: [...db.sessions] })),
            update: vi.fn(async ({ data }: any) => Object.assign(db.case, data)),
        },
        caseSession: {
            findMany: vi.fn(async () => [...db.sessions]),
            upsert: vi.fn(async ({ where, create }: any) => {
                const { date } = where.caseId_date;
                if (!db.sessions.some((s) => +s.date === +date)) db.sessions.push({ id: `s${db.sessions.length}`, ...create });
            }),
            deleteMany: vi.fn(async ({ where }: any) => {
                db.sessions = db.sessions.filter((s) => !(s.date > where.date.gt));
            }),
        },
    },
}));
vi.mock("../reminders/reminders.scheduler.js", () => ({
    scheduleSessionReminders: vi.fn(),
    cancelSessionReminders: vi.fn(),
}));
vi.mock("../../core/services/google/drive.js", () => ({ driveService: {} }));
vi.mock("../../core/services/google/customer-folder.js", () => ({ ensureCustomerFolder: vi.fn() }));
vi.mock("../../core/services/waapi/waapi.service.js", () => ({ sendWhatsAppMessage: vi.fn() }));
vi.mock("../../core/utils/email.js", () => ({ sendEmailWithTemplate: vi.fn() }));
vi.mock("./case-pdf.service.js", () => ({ renderCaseReportPdf: vi.fn() }));

import { CasesService } from "./cases.service.js";
import { gregorianToCanonicalHijri, hijriToGregorian } from "../../core/utils/hijri.js";

const service = new CasesService();
const inDays = (n: number) => {
    const { hijriDate } = gregorianToCanonicalHijri(new Date(Date.now() + n * 86_400_000));
    return { sessionHijriDate: hijriDate, sessionTime: "09:00", date: hijriToGregorian(hijriDate, "09:00") };
};
const set = (d: { sessionHijriDate: string | null; sessionTime: string | null }) =>
    service.setSessionDate("c1", { sessionHijriDate: d.sessionHijriDate, sessionTime: d.sessionTime }, "u1", "ADMIN");

describe("session history", () => {
    const old = inDays(-20);
    beforeEach(() => {
        // A case saved before the history existed.
        db.case = { id: "c1", preferredLawyerId: "lawyer1", sessionHijriDate: old.sessionHijriDate, sessionTime: "09:00", sessionDate: old.date };
        db.sessions = [];
    });

    it.each([{}, { consultantId: "consultant1" }, { preferredLawyerName: "Lawyer" }])(
        "rejects adding a date without an assigned lawyer: %j",
        async (assignment) => {
            Object.assign(db.case, { preferredLawyerId: null }, assignment);
            await expect(set(inDays(30))).rejects.toMatchObject({ message: "CASE_SESSION_LAWYER_REQUIRED" });
            expect(db.sessions).toEqual([]);
            expect(db.case.sessionDate).toEqual(old.date);
        },
    );

    it("allows a date with a temporary lawyer", async () => {
        Object.assign(db.case, { preferredLawyerId: null, tempLawyerId: "temp1" });
        const next = inDays(30);
        await set(next);
        expect(db.case.sessionDate).toEqual(next.date);
    });

    it("allows clearing upcoming dates after the lawyer is removed", async () => {
        await set(inDays(30));
        db.case.preferredLawyerId = null;
        await set({ sessionHijriDate: null, sessionTime: null });
        expect(db.sessions.map((s) => +s.date)).toEqual([+old.date]);
    });

    it("keeps the old date when a new one is added", async () => {
        const next = inDays(30);
        await set(next);
        expect(db.sessions.map((s) => +s.date)).toEqual([+old.date, +next.date]);
        expect(db.case.sessionDate).toEqual(next.date);
    });

    it("clearing removes only the upcoming date", async () => {
        await set(inDays(30));
        await set({ sessionHijriDate: null, sessionTime: null });
        expect(db.sessions.map((s) => +s.date)).toEqual([+old.date]);
        expect(db.case.sessionDate).toEqual(old.date);
    });
});
