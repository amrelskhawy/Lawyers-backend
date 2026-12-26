import { describe, expect, it } from "vitest";
import { SetSessionDateSchema, UpdateSessionSchema } from "./cases.validator.js";
import { CreateReminderSchema, UpdateReminderSchema } from "../reminders/reminders.types.js";

const date = "1448-08-10";
describe("session and manual reminder hours", () => {
    for (const [time, allowed] of [
        ["07:59", false], ["08:00", true], ["08:35", true], ["11:59", true],
        ["12:00", true], ["18:59", true], ["19:00", true], ["19:01", false],
        ["20:00", false], ["00:00", false], ["09:60", false], ["25:00", false],
    ] as const) {
        it(`${allowed ? "accepts" : "rejects"} ${time}`, () => {
            expect(SetSessionDateSchema.safeParse({ sessionHijriDate: date, sessionTime: time }).success).toBe(allowed);
            expect(UpdateSessionSchema.safeParse({ sessionHijriDate: date, sessionTime: time }).success).toBe(allowed);
            expect(CreateReminderSchema.safeParse({ caseId: "273be42d-2f71-45f5-965d-f725d7c47a10", type: "SESSION_DETAILS_REVIEW", hijriDate: date, time }).success).toBe(allowed);
            expect(UpdateReminderSchema.safeParse({ hijriDate: date, time }).success).toBe(allowed);
        });
    }
    it("allows clearing the date and marking attendance without changing time", () => {
        expect(SetSessionDateSchema.safeParse({ sessionHijriDate: null, sessionTime: null }).success).toBe(true);
        expect(UpdateSessionSchema.safeParse({ attendance: "ATTENDED" }).success).toBe(true);
    });
});
