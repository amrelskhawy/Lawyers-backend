# Dashboard V2 API additions

All paths are relative to `/api/v1`. Existing authentication middleware and role restrictions apply. Existing array responses remain supported where pagination is optional.

| Endpoint | Behavior |
| --- | --- |
| `GET /dashboard/overview` | Case and task counts, bounded upcoming sessions/tasks, and role-appropriate customer, activity, booking and financial data. Financial data is restricted to administrators and moderators. |
| `GET /tasks?page=1&limit=10` | Paginated, scoped tasks with search and whitelisted sorting; calls without pagination retain the existing response shape. |
| `GET /bookings?from=2026-12-01&to=2027-01-01` | Calendar interval with inclusive `from`, exclusive `to`; both ISO dates are required together, with a maximum interval of 367 days. |
| `GET /holidays?page=1&limit=10` | Adds `meta.summary` with total, full-day and partial-day counts for the same search scope. |
| `POST /holidays` | Accepts optional `blocksBookings` (defaults to true). Blocking holidays reject overlapping pending/confirmed bookings with `HOLIDAY_BOOKING_CONFLICT` and a conflict count. Informational holidays do not alter availability. |
| `GET /lawyer-fees-contracts?page=1&limit=10` | Scoped list and summary counts. Non-manager visibility follows ownership or case assignment. |
| `GET /lawyer-fees-contracts/by-case/:caseId/payments?includeHistory=true` | Includes payment history in the existing case-contract query to avoid per-contract requests; manager roles only. |
| `GET /follow-up-reports/by-case/:caseId?page=1&limit=10&search=...` | Paginated live reports for a case the actor can access. |
| `GET /follow-up-reports/:id` | Retrieves a report, its attachment, author and case context. |
| `POST /follow-up-reports` | Creates a report using `{ caseId, content, attachmentId? }`. Content is trimmed and limited to 20,000 characters; attachments must belong to the same case. |
| `PATCH /follow-up-reports/:id` | Updates a report owned by the actor, or by a manager. Case reassignment is forbidden. |
| `DELETE /follow-up-reports/:id` | Soft deletes an actor-owned report; managers can delete any accessible report. |
| `GET /follow-up-reports/:id/pdf` | Returns the report PDF after checking case access. |
| `POST /follow-up-reports/:id/send` | Accepts `{ channel: "email" }` or `{ channel: "whatsapp" }`; generates and sends the report through existing attachment delivery infrastructure. |

Session and field visit report staff routes now check assignment to the report's existing case. Supplying a different case in an update does not bypass that check. Temporary case assignees can access case attachments under the existing case rules.

## Schema changes

- `20261212201000_case_follow_up_reports/migration.sql`: report table, case/author/attachment relations and list indexes.
- `20261212202000_holiday_booking_policy/migration.sql`: `Holiday.blocksBookings`, default true to preserve existing availability behavior.
- `20261213093000_customer_identity_fields/migration.sql`: the customer national ID and nationality fields already declared in the dashboard schema.

These migrations were authored but have **not** been applied. No database connection is required for builds, generated Prisma types, or the mocked tests. This repository ignores `prisma/migrations`; include these specific files explicitly when preparing a release commit.

## Verification limits

The backend TypeScript build passes. Focused tests cover summary calculations, case scoping, report permissions, cross-case attachments, holiday booking conflicts, calendar validation, contract visibility and payment history. The full existing suite still has payment-provider failures. No live database, real email, or WhatsApp delivery was exercised.

Holiday conflict checks use the existing service architecture. A concurrent booking and holiday write is not serialized across the two workflows; database-backed concurrency verification remains outstanding.
