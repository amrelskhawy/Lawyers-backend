# Case session history

Every session date is a `CaseSession` row with its own attendance mark
(`PENDING` / `ATTENDED` / `MISSED`). `Case.sessionDate` mirrors the current one
(next upcoming, else latest), so reminders, lists and the calendar are unchanged.

- `PATCH /cases/:id/session` adds a date (nulls remove upcoming ones only).
- `PATCH|DELETE /cases/:id/sessions/:sessionId` marks, corrects or removes one.
- The reminders cron moves a case to its next recorded date once one passes.

## Deploy
1. Apply the schema (`npm run db:push`, or migration `20261222000000_case_sessions`).
2. `npx tsx src/scripts/backfillCaseSessions.ts` (dry run), then add `--apply`.
   Sources: each case's current date and the session / next-session dates on its
   reports. Dates overwritten without a report were never stored and can't be recovered.
