import { gregorianToCanonicalHijri, hijriToGregorian } from "../../core/utils/hijri.js";

type StoredCase = {
    id: string;
    sessionDate: Date | null;
    sessionHijriDate: string | null;
    sessionTime: string | null;
    sessions: { date: Date }[];
    sessionReports: { sessionDate: Date | null; sessionTime: string | null; nextSessionDate: Date | null }[];
};

/**
 * History rows missing for one case, one per calendar day. The case's own date
 * comes first: it has a real time, report dates are often date-only (09:00 then).
 */
export function planSessionHistory(c: StoredCase) {
    const days = new Set(c.sessions.map((s) => gregorianToCanonicalHijri(s.date).hijriDate));
    const rows: { caseId: string; hijriDate: string; time: string; date: Date }[] = [];
    const add = (date: Date | null, hijriDate?: string | null, time?: string | null) => {
        if (!date) return;
        const day = hijriDate ?? gregorianToCanonicalHijri(date).hijriDate;
        if (days.has(day)) return;
        days.add(day);
        const clock = /^([01]?\d|2[0-3]):[0-5]\d$/.test(time ?? "") ? time! : "09:00";
        rows.push({ caseId: c.id, hijriDate: day, time: clock, date: hijriDate && time ? date : hijriToGregorian(day, clock) });
    };

    add(c.sessionDate, c.sessionHijriDate, c.sessionTime);
    for (const r of c.sessionReports) {
        add(r.sessionDate, null, r.sessionTime);
        add(r.nextSessionDate);
    }
    return rows;
}
