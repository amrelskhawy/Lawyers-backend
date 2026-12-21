/**
 * Fill the session history from data saved before it existed: each case's
 * current session date, plus the session / next-session dates on its reports.
 * Idempotent; never changes cases or reports.
 *
 *   npx tsx src/scripts/backfillCaseSessions.ts          # dry run
 *   npx tsx src/scripts/backfillCaseSessions.ts --apply
 */
import "dotenv/config";
import prisma from "../core/db/prisma.js";
import { planSessionHistory } from "../modules/cases/case-sessions.backfill.js";

async function main() {
    const cases = await prisma.case.findMany({
        select: {
            id: true,
            sessionDate: true,
            sessionHijriDate: true,
            sessionTime: true,
            sessions: { select: { date: true } },
            sessionReports: {
                where: { isDeleted: false },
                select: { sessionDate: true, sessionTime: true, nextSessionDate: true },
            },
        },
    });
    const rows = cases.flatMap(planSessionHistory);
    console.log(`${rows.length} session date(s) to add across ${new Set(rows.map((r) => r.caseId)).size} case(s)`);

    if (!process.argv.includes("--apply")) {
        console.log("Dry run only — re-run with --apply to write them.");
        return;
    }
    const { count } = await prisma.caseSession.createMany({ data: rows, skipDuplicates: true });
    console.log(`added ${count} row(s)`);
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
