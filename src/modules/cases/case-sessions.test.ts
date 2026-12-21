import { describe, it, expect, vi } from "vitest";

vi.mock("../../core/db/prisma.js", () => ({ default: {} }));

import { pickCurrentSession } from "./case-sessions.js";
import { planSessionHistory } from "./case-sessions.backfill.js";
import { hijriToGregorian } from "../../core/utils/hijri.js";

const at = (iso: string) => ({ date: new Date(iso) });

describe("pickCurrentSession", () => {
    const now = new Date("2026-06-10T00:00:00Z");

    it("takes the earliest upcoming date", () => {
        const list = [at("2026-08-01T06:00:00Z"), at("2026-05-01T06:00:00Z"), at("2026-07-01T06:00:00Z")];
        expect(pickCurrentSession(list, now)).toEqual(list[2]);
    });

    it("falls back to the latest past date, or null", () => {
        const list = [at("2026-05-01T06:00:00Z"), at("2026-04-01T06:00:00Z")];
        expect(pickCurrentSession(list, now)).toEqual(list[0]);
        expect(pickCurrentSession([], now)).toBeNull();
    });
});

describe("planSessionHistory", () => {
    const base = { id: "c1", sessionDate: null, sessionHijriDate: null, sessionTime: null, sessions: [], sessionReports: [] };

    it("collects the case date and report dates, one row per day", () => {
        const current = hijriToGregorian("1448-03-10", "10:30");
        const rows = planSessionHistory({
            ...base,
            sessionDate: current,
            sessionHijriDate: "1448-03-10",
            sessionTime: "10:30",
            sessionReports: [
                { sessionDate: hijriToGregorian("1448-01-05", "00:00"), sessionTime: null, nextSessionDate: current },
            ],
        });
        expect(rows.map((r) => [r.hijriDate, r.time])).toEqual([["1448-03-10", "10:30"], ["1448-01-05", "09:00"]]);
        expect(rows[0].date).toEqual(current);
    });

    it("skips days already in the history", () => {
        const date = hijriToGregorian("1448-03-10", "09:00");
        expect(planSessionHistory({ ...base, sessions: [{ date }], sessionReports: [{ sessionDate: date, sessionTime: null, nextSessionDate: null }] })).toEqual([]);
    });
});
