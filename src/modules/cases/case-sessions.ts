import prisma from "../../core/db/prisma.js";
import { scheduleSessionReminders, cancelSessionReminders } from "../reminders/reminders.scheduler.js";

/** The case's current session: the earliest upcoming one, else the latest past one. */
export function pickCurrentSession<T extends { date: Date }>(sessions: T[], now: Date): T | null {
    const sorted = [...sessions].sort((a, b) => a.date.getTime() - b.date.getTime());
    return sorted.find((s) => s.date > now) ?? sorted.at(-1) ?? null;
}

/**
 * Put the case's current session into the history if it isn't there yet, so a
 * date saved before the history existed survives the next change.
 */
export async function recordCurrentSession(c: {
    id: string;
    sessionHijriDate: string | null;
    sessionTime: string | null;
    sessionDate: Date | null;
}) {
    if (!c.sessionDate || !c.sessionHijriDate || !c.sessionTime) return;
    await prisma.caseSession.upsert({
        where: { caseId_date: { caseId: c.id, date: c.sessionDate } },
        create: { caseId: c.id, date: c.sessionDate, hijriDate: c.sessionHijriDate, time: c.sessionTime },
        update: {},
    });
}

/** Mirror the current session onto the case and move the auto reminders with it. */
export async function syncCaseSession(caseId: string, userId: string) {
    const [existing, sessions] = await Promise.all([
        prisma.case.findUnique({ where: { id: caseId }, select: { sessionDate: true } }),
        prisma.caseSession.findMany({ where: { caseId } }),
    ]);
    const current = pickCurrentSession(sessions, new Date());
    if (current?.date.getTime() === existing?.sessionDate?.getTime()) return;

    await prisma.case.update({
        where: { id: caseId },
        data: {
            sessionHijriDate: current?.hijriDate ?? null,
            sessionTime: current?.time ?? null,
            sessionDate: current?.date ?? null,
            updatedById: userId,
        },
    });
    if (current && current.date > new Date()) await scheduleSessionReminders(caseId, current.date, userId);
    else await cancelSessionReminders(caseId);
}

/** Once a session passes, a later one already in the history becomes the case's date. */
export async function rollPassedSessions(now: Date = new Date()) {
    const stale = await prisma.case.findMany({
        where: { isDeleted: false, completedAt: null, sessionDate: { lte: now }, sessions: { some: { date: { gt: now } } } },
        select: { id: true, createdById: true },
    });
    for (const c of stale) await syncCaseSession(c.id, c.createdById);
}
