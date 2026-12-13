# Project Log

> Auto-generated from `docs/changes/*.md` by `npm run docs:log`. Do not edit directly.
> Progress entries and decisions are reproduced from the per-task change notes;
> decision numbers are assigned here automatically (D-001, D-002, ...).

## T-001 — Progress

**—** — —

Context files created. Nothing built yet.

*Next: Start Phase 0 (T-001)*

**2026-11-03** — Codex

Updated `docs/02-Product-Requirements.md` escalation routing and role definitions; replaced product open questions with owner decisions. Recorded the same decisions below.

*Next: Continue with the next approved Phase 0 task.*

**2026-11-03** — Antigravity

T-001 patched in `docs/02-Product-Requirements.md`: `intakeUrgency`, case creation row & assignment action, full 15-row closure transition table, receiving coordinator queue ownership in `REFERRAL_PENDING`, attention overdue bonus formula & state fallback mapping, strict escalation criteria & admin boundaries, approved explanation gate for `CLINICIAN_REVIEWED`, manual `result_reviewed` dispatch, 9 lifecycle/audit events, consent revocation policy & `consent_needed` template, configuration defaults, DOCTOR/COORDINATOR permission refinement, consolidated visibility scopes, and cohort-defined rate metrics.

*Next: Review patched spec; proceed to T-002 (Prisma schema & seed plan).*

**2026-11-03** — Codex

T-001 product requirements draft completed in `docs/02-Product-Requirements.md`; lifecycle, exceptions, roles, attention rules, and metrics align with AGENTS.md sections 6 and 8.

*Next: Claude review and owner approval before Phase 0 continues.*

### D-001 — Challenge 05 chosen (T-001)

**Decision:** Challenge 05 chosen

**Reason:** Engineering-heavy, demonstrable with synthetic data, low clinical risk

### D-002 — Name: CareLoop (T-001)

**Decision:** Name: CareLoop

**Reason:** Owner decision

### D-003 — Product requirements doc mirrors AGENTS lifecycle and analytics (T-001)

**Decision:** Product requirements doc mirrors AGENTS lifecycle and analytics rules for T-001

**Reason:** Keeps the spec aligned with the required workflow, permissions, and measurable outcomes

## T-001 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-001 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-002 — Progress

**2026-11-03** — Codex

T-002 patch: added `ScreeningCase.escalatedAt` and `Referral.respondedAt` with consistency checks in the sixth migration; updated their table descriptions and documented timing uses. Fresh database applied all six migrations; `prisma validate` passed; SQL rechecked append-only triggers.

*Next: Owner reviews T-002; proceed to T-003 API contract with escalation and referral response timestamps included.*

**2026-11-03** — Codex

T-002 patch: added `ActorType` and actor checks to both append-only logs, `FollowUpStatus`, and documented the API/event-payload delay-reason rule. Fresh database applied all five migrations; Prisma validate passed; SQL verified both actor checks and rejected UPDATE/DELETE on both logs.

*Next: Owner reviews T-002; proceed to T-003 API contract with the actor, follow-up, and delay-reason vocabulary documented in `docs/04-Database-Design.md`.*

**2026-11-03** — Codex

T-002 complete on `task/T-002-prisma-schema`: all 15 models and required enums are in `server/prisma/schema.prisma`; four host-persisted migrations include sequence/check constraints and append-only triggers; `docs/04-Database-Design.md` documents the ERD, indexes, seed plan, and spec issues. Fresh-database `prisma migrate dev` applied all four migrations; `prisma validate` passed; SQL rejected UPDATE/DELETE on `CaseEvent` and `AuditLog`.

*Next: Owner reviews T-002; define the nullable system actor and follow-up status contract before implementation; continue T-003.*

### D-004 — Provider and Consult entities included (T-002)

**Decision:** Provider and Consult entities included

**Reason:** Challenge requires cross-provider coordination

### D-005 — `ActorType` distinguishes `USER` and `SYSTEM`; user actors require (T-002)

**Decision:** `ActorType` distinguishes `USER` and `SYSTEM`; user actors require an actor ID while system actors may omit it

**Reason:** Preserves attribution without assigning automated actions to a person

### D-006 — Follow-up status values are `OPEN`, `COMPLETED`, and `CANCELLED` (T-002)

**Decision:** Follow-up status values are `OPEN`, `COMPLETED`, and `CANCELLED`

**Reason:** Gives the follow-up lifecycle a fixed API/database vocabulary

### D-007 — `ScreeningCase.escalatedAt` tracks time above `LEVEL_0`, and `Referral.respondedAt` timestamps (T-002)

**Decision:** `ScreeningCase.escalatedAt` tracks time above `LEVEL_0`, and `Referral.respondedAt` timestamps acceptance/rejection

**Reason:** Supports the LEVEL_3 uncleared-escalation timer, rejected-referral reassignment window, and time-to-referral-acceptance metric

## T-002 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-002 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-003 — Progress

**2026-11-03** — Codex

T-003 contract patch: moved derived transition facts to server validation; transitions now create referrals/appointments; added `expectedState`, review-draft and template-generation request contracts, patient-safe event DTOs, provider and follow-up schemas, tightened auth documentation, and updated endpoint/transition docs plus tests. Shared build and lint pass; all 47 tests pass. `server/prisma/` unchanged.

*Next: Owner reviews the patched T-003 contract before implementation begins.*

**2026-11-03** — Codex

T-003 API contract and shared types completed on `task/T-003-api-contract`: added Prisma-matching Zod enums (including `ActorType` and `FollowUpStatus`), strict DTO/request schemas and inferred types, 25 discriminated lifecycle transition contracts with evidence schemas, role-specific case detail projections, endpoint/permission documentation, and shared plus server enum-parity tests. Verified shared strict `tsc`, lint and all 12 tests pass; lifecycle row count and Prisma enum parity are asserted. Vitest was added because it was not installed.

*Next: Owner reviews T-003; then begin dependent implementation tasks.*

### D-008 — List `updatedAt` is the response snapshot timestamp where (T-003)

**Decision:** List `updatedAt` is the response snapshot timestamp where append-only records have no row-level update timestamp

**Reason:** Preserves immutable event/audit rows while making each list response freshness explicit; documented as a spec interpretation in the API contract

## T-003 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-003 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-004 — Progress

**2026-11-03** — Codex

T-004 scaffold created on `task/T-004-scaffold`: npm workspaces, strict TypeScript, lint/format config, Prisma package and empty module structure, Docker Compose, health endpoint, placeholder page, and README. `docker compose up --build -d` succeeded; `/health` returned HTTP 200 `{"status":"OK"}` and `/` returned HTTP 200 HTML.

*Next: Owner reviews T-004; continue Phase 0 tasks T-001 to T-003.*

### D-009 — Modular monolith: Next.js + Express + PostgreSQL + (T-004)

**Decision:** Modular monolith: Next.js + Express + PostgreSQL + Prisma, REST, polling

**Reason:** One deployable, familiar tools, enough for scope

### D-010 — No Kafka/Redis/WebSockets/microservices (T-004)

**Decision:** No Kafka/Redis/WebSockets/microservices

**Reason:** Solo, 20 days; documented as scale-up path only

### D-011 — PostgreSQL is exposed only on the Compose network (T-004)

**Decision:** PostgreSQL is exposed only on the Compose network in the scaffold

**Reason:** The server can reach the database while avoiding a host port conflict; no local DB client access is needed for T-004

## T-004 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-004 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-101 — Progress

**2026-11-03** — Codex

T-101 auth/RBAC completed on `task/T-101-auth-rbac`: fixed Prisma Client generation in the server image, moved dependency construction into `server.ts` with injected `createApp` dependencies, removed test-mode secret substitution, added explicit clock timestamps to seed upserts, renamed Vitest config, and completed the auth flow. Lint, workspace build, 48 unit tests, 18 DB/auth tests on `careloop_test`, Docker startup/logs, seed, health, and live login/logout checks passed.

*Next: Owner reviews T-101; continue with T-103 and then T-104.*

### D-012 — Login failures return `RATE_LIMITED` after five failures in (T-101)

**Decision:** Login failures return `RATE_LIMITED` after five failures in a 15-minute email/IP window; the limiter is process-local

**Reason:** Gives the prototype predictable abuse control without an additional shared store; multi-instance deployments need a shared limiter

### D-013 — JWT timestamps, cookie lifetime, and login throttling use (T-101)

**Decision:** JWT timestamps, cookie lifetime, and login throttling use `core/realTime.ts`; workflow and audit timestamps use the injectable demo clock

**Reason:** Simulated time must not change security-session validity or abuse-control windows

### D-014 — Authentication reloads the user row on every request (T-101)

**Decision:** Authentication reloads the user row on every request

**Reason:** Role changes and deleted user accounts take effect immediately for existing session tokens

### D-015 — `/api/v1/test/roles/*` endpoints mount only when `NODE_ENV === 'test'` (T-101)

**Decision:** `/api/v1/test/roles/*` endpoints mount only when `NODE_ENV === 'test'`

**Reason:** Role test helpers must never be present in development or production apps

## T-101 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-101 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-102 — Progress

**2026-11-03** — Codex

T-102 completed on `task/T-102-core`: added the persisted injectable clock, append-only event/audit writers with code-level actor checks, atomic transaction helper, `SystemSetting` and seventh additive migration, DB tests, and Compose test instructions. All seven migrations applied to a fresh `careloop_t102_fresh`; the existing `careloop_test` had all seven and reported no pending migrations. Server build, Prisma validation, lint, and all six DB tests passed. A temporary wall-clock violation produced both expected lint errors and was removed.

*Next: Owner reviews T-102; continue to T-103 when its dependencies are ready.*

### D-016 — Overdue computed at query time with injectable clock (T-102)

**Decision:** Overdue computed at query time with injectable clock

**Reason:** Simple, testable, and demo-able via time advance

### D-017 — Event log doubles as timeline and audit (T-102)

**Decision:** Event log doubles as timeline and audit

**Reason:** One source of truth

### D-018 — `SystemSetting` stores the demo-clock offset as a millisecond (T-102)

**Decision:** `SystemSetting` stores the demo-clock offset as a millisecond JSON value under a stable key and serves as the keyed store for admin configuration

**Reason:** Keeps simulated time across server restarts and gives future configuration reads and writes one persisted store

### D-019 — `@prisma/client` is approved as a server runtime dependency (T-102)

**Decision:** `@prisma/client` is approved as a server runtime dependency for typed transaction access and database-backed core tests

**Reason:** The core writers and integration tests use generated Prisma Client APIs

### D-020 — The DB test command may reset only a (T-102)

**Decision:** The DB test command may reset only a database whose parsed URL name ends in `_test`; it prints that database name and refuses every other target before running `prisma migrate reset --force --skip-seed`

**Reason:** Makes repeated DB test runs clean and reproducible while guarding the demo database from destructive test setup

## T-102 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-102 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-103 — Progress

**2026-11-03** — Codex

T-103 patch completed on `task/T-103-state-machine`: clarified closure doctor provider scope with consent checks; retained assigned doctor ownership for confirmation; required actor user ID and named sign-off evidence; made START_CARE follow-up optional with a 30-day default and 180-day bound; added the 2-day appointment grace to §8.2/config; regenerated architecture docs and aligned API documentation. `npm run lint`, `npm run build`, and `npm test` passed (113 tests across four files).

*Next: Owner reviews the T-103 patch.*

**2026-11-03** — Codex

T-103 state machine completed on `task/T-103-state-machine`: centralized routine/urgent SLA and attention configuration; policy table covers every shared transition key; pure evaluator enforces state, role/provider, facts, evidence, consent, delay-reason, sign-off, and conflict rules. Added exhaustive pure-logic tests and generated `docs/03-System-Architecture.md` from the policy table. `npm run lint`, `npm run build`, and `npm test` passed (108 tests). Five interpretation gaps are documented in the architecture doc.

*Next: Owner reviews T-103; continue with T-104 case creation/read.*

### D-021 — intakeUrgency sets initial review SLA; doctor review confirms (T-103)

**Decision:** intakeUrgency sets initial review SLA; doctor review confirms urgencyLabel governing all later SLAs

**Reason:** Separates preliminary lab/screening urgency from definitive clinician judgment

### D-022 — Both exits from `CLINICIAN_REVIEWED` require a sent `result_reviewed` (T-103)

**Decision:** Both exits from `CLINICIAN_REVIEWED` require a sent `result_reviewed` notification; the patient-declined closure from that state does not

**Reason:** Matches the notification dispatch requirement to the two forward workflow paths without blocking the explicit decline closure

### D-023 — Workflow transition policy and its routine/urgent SLA and (T-103)

**Decision:** Workflow transition policy and its routine/urgent SLA and attention configuration are centralized in typed data tables; architecture transition documentation is generated from that policy table

**Reason:** Keeps evaluation behavior, tests, and documented transition mapping tied to one inspectable source

### D-024 — Before referral, closure is limited to the originating (T-103)

**Decision:** Before referral, closure is limited to the originating provider's DOCTOR; during referral/appointment workflow either the originating or receiving DOCTOR may close with active consent required for cross-provider closure; during care only the receiving DOCTOR may close

**Reason:** Keeps closure authority aligned with the provider responsible at each point in the care pathway

### D-025 — CONFIRMATION_PENDING is owned by the assigned doctor, falling (T-103)

**Decision:** CONFIRMATION_PENDING is owned by the assigned doctor, falling back to the origin provider's DOCTOR queue

**Reason:** Preserves individual accountability when an assigned clinician exists while ensuring a queue owner otherwise

### D-026 — START_CARE followUpAt is optional with a 30-day default; (T-103)

**Decision:** START_CARE followUpAt is optional with a 30-day default; a supplied date must be within the next 180 days

**Reason:** Supports a standard follow-up while allowing clinician-selected timing within a bounded window

## T-103 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-103 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-104c — Progress

**2026-11-06** — Codex

T-104c completed on `task/T-104c-patients-and-copy` after merging `main` before work and before final logs (both already up to date). Reworked attention copy into digit-free reason text and separate highest-scoring operational actions without changing rule codes or weights; locked exact copy and urgent-only behavior in named unit tests. Removed patient creation from the shared contract/API docs and added audited DOCTOR/ADMIN-only, case-insensitive synthetic patient search with a minimal DTO, stable cursor paging, and a 20-result cap. Added named decline-care HTTP tests and changed closed-case response to 409. Added the `CL-1006` injected-clock demo regression: 25 h gives MEDIUM/45/LEVEL_1, 72 h gives HIGH/65/LEVEL_2, and 96 h reaches LEVEL_3. `npm run lint`, root `npm run build`, and `npm test` (208/208) pass; two consecutive `npm run test:db` runs pass 195/195 each. The first DB run exposed a fixture violating the closure database check; the fixture was corrected and both final runs pass.

*Next: Owner reviews the patient search contract and staged demo timeline.*

### D-027 — Patient registration is out of scope; patient accounts (T-104c)

**Decision:** Patient registration is out of scope; patient accounts arrive from the synthetic screening feed, while staff patient lookup is read-only

**Reason:** Avoids creating a separate registration workflow and keeps this API task limited to privacy-scoped search of feed-provided records

## T-104c — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-104c — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

### D-028 — Evaluator actors always include the authenticated user ID, (T-105)

**Decision:** Evaluator actors always include the authenticated user ID, and CLOSE_* derives sign-off evidence naming that user and the supplied clock time

**Reason:** Makes clinician authorization auditable and explicit in the pure evaluation result

### D-029 — The shared transition contract currently has 25 keys (T-105)

**Decision:** The shared transition contract currently has 25 keys total, including CREATE_CASE; executeTransition covers the other 24 and case creation remains in createCase

**Reason:** The transition matrix follows the checked-in contract vocabulary and keeps CREATE_CASE's separate bootstrap flow intact

## T-105 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-105 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-105a — Progress

**2026-11-04** — Codex

T-105a patch on `task/T-105-transitions`: merged `main` (already up to date); added ninth additive migration for nullable `Referral.reason` and `Appointment.location`, persisted/projected those values, and documented the schema. Tightened rescheduling to SCHEDULED/MISSED only with mandatory delay reason, keeping MISSED rows MISSED and changing SCHEDULED rows to RESCHEDULED before creating the new SCHEDULED appointment. Added a table-driven PostgreSQL test covering every executable transition key, confirmation branches, all patient-declined closures, owned row counts and evaluator-derived state/owner/dueAt, plus recursive receiving-provider data-leak assertions. Fixed the existing admin list test to follow cursors. `npm run lint`, `npm run build`, `npm test` (113/113), and `npm run test:db` (70/70) pass.

*Next: T-105 remains open; implement its HTTP transitions endpoint and route tests.*

**2026-11-04** — Codex

T-105a transition service completed on `task/T-105-transitions`: added additive migration 8 for clinician review draft fields and retained review route; implemented DB-backed transition facts, `SELECT ... FOR UPDATE` serialized atomic transition execution, owned referral/appointment creation and reassignment, evidence/sign-off/event/delay notification/audit writes, and receiving-provider visibility limited to consented referral packets. Added Compose DB transition tests for the complete referral-to-care path, reassignment, permissions, expected-state conflicts, missing evidence, concurrency, and audit rollback. Full lint, build, 113 unit tests, and 42 DB tests pass.

*Next: T-105 remains open; add the transitions route and HTTP coverage.*

### D-030 — Review drafts are stored in nullable `ScreeningCase` draft (T-105a)

**Decision:** Review drafts are stored in nullable `ScreeningCase` draft columns while the case remains `NEW`; the selected route is stored in `reviewRoute` and retained after approval

**Reason:** Gives review-draft and post-review routing a queryable home without changing existing workflow enums or migrations

### D-031 — Referral reason and appointment location are nullable persisted (T-105a)

**Decision:** Referral reason and appointment location are nullable persisted fields populated from transition evidence

**Reason:** Keeps the user's entered routing rationale and appointment location available to later DTO projections without inferring them from the event log

### D-032 — Rescheduling may replace only a SCHEDULED or MISSED (T-105a)

**Decision:** Rescheduling may replace only a SCHEDULED or MISSED appointment and always requires a delay reason; only the former changes to RESCHEDULED

**Reason:** Preserves the historical meaning of a missed appointment while recording a replacement scheduled appointment

## T-105a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-105a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-105b — Progress

**2026-11-04** — Codex

T-105b transitions route completed on `task/T-105-transitions`: merged `main` (already up to date); mounted authenticated `POST /api/v1/cases/:id/transitions`, limited route entry to DOCTOR/COORDINATOR, validated strict shared transition bodies, and delegated to the row-locked executor. Updated central service error mapping (`INVALID_TRANSITION` 409, `EVIDENCE_MISSING`/`DELAY_REASON_REQUIRED` 422) and documented the full status table. Added serial Compose HTTP DB tests for the role-specific journey, reassignment, every requested error class, stale state, concurrency, strict keys, and receiving-packet privacy; added README curl examples. Lint, workspace build, 113 unit tests, and DB suite (74/74) pass. Live curl verified HTTP 200 review and HTTP 409 `CONFLICT` on replay; Compose server logs show startup after image build and seed.

*Next: T-105 complete; continue to T-201, subject to owner review.*

### D-033 — `POST /cases/:id/transitions` permits authenticated DOCTOR and COORDINATOR roles (T-105b)

**Decision:** `POST /cases/:id/transitions` permits authenticated DOCTOR and COORDINATOR roles at the route boundary; the state machine applies finer permissions and response projection

**Reason:** Separates route-level access from per-transition authorization while keeping patient/admin denial and receiving-provider packet redaction consistent

## T-105b — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-105b — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

### D-034 — Receiving provider's coordinator queue owns REFERRAL_PENDING while sending (T-201)

**Decision:** Receiving provider's coordinator queue owns REFERRAL_PENDING while sending coordinator retains reassign rights

**Reason:** Ensures intake accountability at the receiving facility while preserving reassignment authority

## T-201 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-201 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-202a — Progress

**2026-11-04** — Codex

T-202a workflow actions completed on `task/T-202a-workflow-actions` after merging `main` before work and before final logs. Step commits: `c76bd28` locks explanation generation and tests two identical concurrent calls; `df8c336` adds receiving-provider referral rejection, origin queue handback, and paged referral/appointment history; `339b81d` adds `Appointment.attendedAt`, attendance routes and the 24 h routine / 4 h urgent appointment recovery window (decision 54); `20c4895` adds strict server-derived contact-attempt milestone routes, retry notifications and LEVEL_2 escalation (decision 55); `d1ff5ea` adds named scenario tests and documentation; `b6f5d14` audits the escalation raised by the third failed attempt. `npm run lint`, root `npm run build`, and `npm test` pass (124/124); `npm run test:db` passes (141/141, 0 failures) and applies migration `20261104050000_appointment_attended_at`. Added README curl examples and docs/02, 04, 05, 07 updates.

*Next: Owner review; T-202 follow-ups remain.*

### D-035 — Appointment delay reason is nullable; overdue corrective actions (T-202a)

**Decision:** Appointment delay reason is nullable; overdue corrective actions require the API to record the reason in `DELAY_REASON_RECORDED` payload

**Reason:** Keeps contextual reasons optional on appointments and records corrective-action rationale in the immutable timeline

### D-036 — Appointment attendance grace is configured as 2 days (T-202a)

**Decision:** Appointment attendance grace is configured as 2 days for routine and urgent cases and is added to the scheduled appointment time

**Reason:** Makes the documented attendance SLA explicit and centralizes the dueAt rule

### D-037 — Contact-attempt clients send no milestone IDs; the server (T-202a)

**Decision:** Contact-attempt clients send no milestone IDs; the server links either the current non-superseded referral or the active appointment from the addressed case

**Reason:** Prevents callers from attributing an attempt to another case and keeps escalation counts isolated by milestone

### D-038 — After a coordinator records attendance, the case stays (T-202a)

**Decision:** After a coordinator records attendance, the case stays `APPOINTMENT_SCHEDULED` with a recovery window of 24 h routine / 4 h urgent; `Appointment.attendedAt` records the timestamp

**Reason:** Attendance is an operational fact; the receiving doctor remains responsible for the separate `START_CARE` transition

## T-202a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-202a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-203 — Progress

**2026-11-04** — Codex

T-203 follow-up on `task/T-203-notifications`: after merging `main` (already up to date), replaced the notification DTO/catalog `clinicallyReviewed` boolean with `reviewNotice`; Arabic receives `UNREVIEWED_TRANSLATION`, EN/OTHER receive `NONE`. Added DB coverage proving EN/AR/OTHER notification DTOs omit `clinicallyReviewed`; updated `docs/05`, `docs/07`, and decision 50. `npm run lint`, `npm run build`, `npm test` (113/113), and `npm run test:db` (111/111, 0 failures) pass. The existing `patient lists own localized notifications with catalog text` test was renamed and strengthened; no assertion was weakened. Commit: `2fc207d`; decision commit: `be46f63`.

*Next: T-203 complete; continue to T-201, subject to owner review.*

**2026-11-04** — Codex

T-203 follow-up on `task/T-203-notifications`: after merging `main` (already up to date), changed patient acknowledgements so only `result_reviewed` sets the case-level `acknowledgedAt`; other templates still write per-notification acknowledgement events and audits. Updated the attention facts in docs/02, the docs/05 API contract, and decision 49. Added separate DB tests for consent_needed and result_reviewed acknowledgements, preserving first `notifiedAt`, automatic `referral_started` delivery in the transition transaction, and full rollback when notification writing fails. `npm run lint`, `npm run build`, `npm test` (113/113), and `npm run test:db` (111/111) pass. Commits: `c6a8bf9`, `6b7feb2`.

*Next: T-203 complete; continue to T-201, subject to owner review.*

**2026-11-04** — Codex

T-203 notifications completed on `task/T-203-notifications`: merged `main` first and again before updating these logs (already up to date); added 13 neutral EN/AR catalog templates with digit/clinical-term scanning, transactional automatic sends, queued `result_reviewed` dispatch, localized/scoped list and detail endpoints, one-time patient acknowledgement and approved-explanation understanding confirmation, and origin-provider consent requests. Added separate HTTP DB tests, exact-template evaluator regression coverage, API/README curl docs, and back-filled T-102/T-101/T-104/T-105/T-206 test evidence in `docs/07-Testing-and-Validation.md`. `npm run lint`, `npm run build`, `npm test` (113/113), and `npm run test:db` (106/106) pass. Live Compose curl dispatch and acknowledge both returned HTTP 200 with their expected event types.

*Next: T-203 complete; continue to T-201, subject to owner review.*

### D-039 — Acknowledgement is a timestamp, not a state (T-203)

**Decision:** Acknowledgement is a timestamp, not a state

**Reason:** Patient inaction must not block clinical progress

### D-040 — Notifications use one in-app center with a simulated (T-203)

**Decision:** Notifications use one in-app center with a simulated channel label

**Reason:** Keeps delivery within the prototype scope while showing channel metadata

### D-041 — Case-level `acknowledgedAt` records acknowledgement of the initial `result_reviewed` (T-203)

**Decision:** Case-level `acknowledgedAt` records acknowledgement of the initial `result_reviewed` notification only; acknowledgements of other notifications remain per-notification event and audit records

**Reason:** Keeps the patient acknowledgement attention rule tied to the notification that conveys the reviewed result while preserving an audit trail for all notification interactions

### D-042 — No clinician has reviewed any patient-facing wording; the (T-203)

**Decision:** No clinician has reviewed any patient-facing wording; the `clinicallyReviewed` boolean was removed to avoid overclaiming. Notification texts are deliberately generic for privacy; the portal shows the specific status.

**Reason:** Makes the review limitation explicit and keeps notification wording generic while status context remains in the portal

### D-043 — Each notification stores its own nullable `acknowledgedAt`; case-level (T-203)

**Decision:** Each notification stores its own nullable `acknowledgedAt`; case-level `acknowledgedAt` remains reserved for `result_reviewed`

**Reason:** Patients can distinguish seen notifications without changing the existing workflow attention rule

## T-203 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-203 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

### D-044 — Escalation is an overlay on a case, not (T-205)

**Decision:** Escalation is an overlay on a case, not a state

**Reason:** Avoids state explosion; case keeps its workflow position

### D-045 — Rules-based attention engine, no ML (T-205)

**Decision:** Rules-based attention engine, no ML

**Reason:** Synthetic labels would make ML circular; rules are explainable

### D-046 — ADMIN may assign owner to open cases under (T-205)

**Decision:** ADMIN may assign owner to open cases under state/provider role rules but cannot resolve escalations

**Reason:** Enables administrative queue repair while keeping escalation resolution with clinicians and coordinators

## T-205 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-205 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-205a — Progress

**2026-11-05** — Codex

T-205a completed on `task/T-205a-attention` after merging `main` before implementation and before final logs (both already up to date). Added a pure read-time scoring engine, batched attention snapshot loader, visibility-scoped queue/detail routes, staff-only `{level, score}` case summaries, engine-backed `attentionOnly` filtering, and docs/README examples. T-202a gaps now have separate named HTTP regressions for urgent rejection SLA and referral/appointment history scope/paging/404. Commits: `aa2d8dd`, `e06023d`, `9c19550`, `86a37fa`, `67b683c`, `4d9954b`. `npm run lint` and root `npm run build` pass; `npm test` reports 142/142; `npm run test:db` reports 158/158, 0 failures. The DB suite includes 14 attention HTTP scenarios and confirms equal query counts for 10 and 50 cases.

*Next: Owner reviews T-205a; T-205b escalation job remains.*

### D-047 — Attention scores and levels are computed from a (T-205a)

**Decision:** Attention scores and levels are computed from a batched case snapshot at read time and are never persisted; patient DTOs and patient filters do not expose the attention level

**Reason:** Keeps operational priority explainable and current while preventing the patient view from leaking an internal queue priority

### D-048 — Attention rule identifiers and scores stay stable; each (T-205a)

**Decision:** Attention rule identifiers and scores stay stable; each reason has fixed plain-language copy and `suggestedAction` comes from the highest-scoring reason, with urgent-only cases requiring no action

**Reason:** Separates the explanation of a workflow condition from the operational response and keeps existing scoring behavior intact

## T-205a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-205a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-205b — Progress

**2026-11-05** — Codex

T-205b follow-up on `task/T-205b-escalation`: merged `main` before work and before final logs (already up to date); added a guarded `careloop_test` reset using `prisma migrate reset --force --skip-seed`, refusing database names without the `_test` suffix and printing the target name; added positive/negative guard tests. Removed global row-count dependence from case-list tests and scoped the admin attention list read to its fixture provider. `npm run test:db` passed three consecutive runs without manual resets: each reported 71 top-level TAP tests, 177 tests, 177 passed, 0 failed. Commits: `487ef1b`, `a49c251`, `dcebfdd`.

*Next: Owner review; T-205b browser dashboard integration remains.*

**2026-11-05** — Codex

T-205b completed on `task/T-205b-escalation` after merging `main` before the final logs (already up to date). Shared overdue SLA calculations; added an advisory-locked, batched escalation sweep and retry-safe scheduler; escalated the third referral reassignment; added role-scoped escalation resolution, owner assignment, and admin demo-clock APIs; updated attention contracts, configuration, README, and docs. Feature commits: `5d629c1`, `3f6f08d`, `7278f1f`, `7f30832`, `9111eaf`, `00bece8`. `npm run lint`, root `npm run build`, `npm test` (149/149), and `careloop_test` `npm run test:db` (175/175, 0 failures) pass. Live Compose curl verified a five-hour advance, HIGH/LEVEL_1 attention entry, and coordinator resolution.

*Next: Owner reviews T-205b; browser dashboard integration remains.*

### D-049 — LEVEL_1 routes to the COORDINATOR queue; LEVEL_2 routes (T-205b)

**Decision:** LEVEL_1 routes to the COORDINATOR queue; LEVEL_2 routes to the DOCTOR and COORDINATOR queues; LEVEL_3 routes to the DOCTOR queue, including the originating doctor, and sends an ADMIN notification

**Reason:** Escalation routing names accountable roles without introducing additional role types

### D-050 — Escalation uses the shared workflow SLA: one overdue (T-205b)

**Decision:** Escalation uses the shared workflow SLA: one overdue period raises LEVEL_1, two raise LEVEL_2, three raise LEVEL_3; uncleared LEVEL_2 becomes LEVEL_3 after 48 hours. Levels never decrease automatically; authorized staff resolve with an action plan, and overdue work also records a delay reason.

**Reason:** Reuses configured operational deadlines and makes escalation progression and human resolution explicit and auditable

## T-205b — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-205b — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-206 — Progress

**2026-11-04** — Codex

Split the T-206 consent/provider integration test into 11 independent `node:test` scenarios with shared server/provider/staff setup and isolated patient fixtures. Preserved and strengthened the original lifecycle, authorization, event/audit, escalation, access restoration, cursor, and PII assertions. `npm run lint` passes; `npm run test:db` reports 85/85 passing (the suite includes the existing 74 checks plus the 11 independent T-206 cases).

*Next: T-201 referrals, subject to owner review.*

**2026-11-04** — Codex

T-206 consent and cross-provider access completed on `task/T-206-consent`: merged `main` before implementation and before logs; changed DB test discovery to globs with serial execution (baseline 74/74 before adding tests); added immutable patient consent grant/revoke/list routes with injected-clock timestamps, transactional audit and open-case events, shared consent-gated case/transition visibility, an explicit referral packet route, provider directory/staff routes with redacted selects, and reusable LEVEL_1 escalation raising on affected active referrals. Revocation immediately denies receiving-provider case, packet, and transition access; a new grant restores it. README curl examples and API docs updated. `npm run lint`, `npm run build`, `npm test` (113/113), and `npm run test:db` (75/75) pass. Implementation commits: `d4e7618`, `bed96f9`, `c53f494`, `658a1e5`, `80bb992`.

*Next: T-201 referrals, subject to owner review.*

### D-051 — A receiving-provider user sees a case only through (T-206)

**Decision:** A receiving-provider user sees a case only through a non-superseded referral and active cross-provider consent; case reads and transition responses use `ReferralPacket` projections

**Reason:** Gives the receiving team referral context without exposing origin-only notes or full case detail

### D-052 — Consent grants are append-only; revocation timestamps the grant (T-206)

**Decision:** Consent grants are append-only; revocation timestamps the grant and immediately removes receiving-provider access, while affected active referrals receive a LEVEL_1 escalation unless already at a higher level

**Reason:** Preserves an auditable permission history and gives active care coordination a human-owned next step after sharing is withdrawn

## T-206 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-206 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-301 — Progress

**2026-11-06** — Codex

T-301 completed on `task/T-301-app-shell`, preserving the prior work in commits `e162da9` through `da13910` and `945217a`; merged `main` before final log updates (already up to date). Exported inferred `AttentionQueuePage`, fixed the three staff dashboard action-field mismatches and Card HTML `title` type conflict, removed the unused public API URL variable, and updated the demo password fallback so no credential is hardcoded into production client code. Added frontend architecture and docs/08 demo-only limitations; implemented server-validated role redirects in Next middleware. Root production-config `npm run build`, `npm run lint`, and `npm test` pass (205/205); `npm run test:db` passes (177/177). Compose proxy returned 401 JSON for `/auth/me` and login returned 200 with `Set-Cookie`; role-route curls passed for no-cookie and all cross-role redirects. Production `.next` contains no demo password. Browser confirmed demo login panel, no-cookie redirect, admin login, live counts, and Demo time banner. Logout, rate-limit UI, Arabic toggle, and 360/1280 px visual checks remain on the owner checklist in docs/07.

*Next: Owner reviews T-301; remaining visual checklist items can be completed alongside T-302/T-505.*

### D-053 — Next middleware asks Express `/api/v1/auth/me` to validate a (T-301)

**Decision:** Next middleware asks Express `/api/v1/auth/me` to validate a cookie and provide the current role before redirecting mismatched role-area requests; Express remains authoritative for data access

**Reason:** Gives the requested role redirects at the HTTP routing boundary while avoiding trust in an unverified role claim inside the JWT

## T-301 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-301 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

### D-054 — English + Arabic (RTL) on patient portal only (T-302)

**Decision:** English + Arabic (RTL) on patient portal only

**Reason:** Shows linguistic appropriateness at low cost

## T-302 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-302 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-302a — Progress

**2026-11-06** — Codex

T-302a implementation on `task/T-302a-patient-portal`: merged `main` before log updates (already up to date). Committed numbered steps 1-6 as `120e529`, `5261d14`, `8e6281e`, `76b7a15`, `8096133`, `77e21c2`. Added patient case cards, read-only detail with safe events and five-step progress, notification center, Asia/Dubai date formatting, route heading focus and accessibility announcements, and pure tests. No server/shared/dependency changes. `npm run lint` passes, root `npm run build` completes, and `npm test` passes 226/226 (12 files). Browser authenticated the English demo patient on the old portal before a Compose rebuild; browser connection reset after rebuild, so current screens were not visually walked through. docs/07 records the complete English/Arabic 360/1280, RTL, keyboard checklist and browser limitation.

*Next: Owner completes the docs/07 T-302a browser checklist; resolve read-status contract gap before claiming the case badge is exact unread status.*

### D-055 — The patient portal maps lifecycle states to five (T-302a)

**Decision:** The patient portal maps lifecycle states to five ordered progress steps (Review, Plan, Referral, Appointment, Care); CLOSED displays a closure-reason label and no active step

**Reason:** Gives patients a compact workflow summary while preserving declined and unreachable outcomes as distinct closures

### D-056 — Patient dates use the Asia/Dubai time zone, the (T-302a)

**Decision:** Patient dates use the Asia/Dubai time zone, the active English or Arabic locale, and Western digits

**Reason:** Makes timestamps consistent with the demo location and readable in both portal languages

### D-057 — Until the notification API exposes a patient read/acknowledgement (T-302a)

**Decision:** Until the notification API exposes a patient read/acknowledgement flag per notification, the case-card badge counts SENT notifications as a proxy

**Reason:** The read-only portal cannot infer unread status from the existing DTO; docs/07 states this limitation explicitly

## T-302a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-302a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-302b — Progress

**2026-11-07** — Codex

T-302b implementation on `task/T-302b-patient-actions`: merged `main` before final documentation/log changes (already up to date). Numbered commits: `da697e3`, `9bcf9c0`, `2dd1128`, `b51605a`, `18bb6b4`, `7f46e20`, `4f2a205`, `63861dd`. Added per-notification acknowledgement timestamp/migration and test-only role route gate; patient notification seen actions, understanding confirmation, confirmed care decline dialog, provider consent screen/dialog, localized safe error mapping, action enablement/count tests. `npm run lint` passes; `npm test` passes 251/251; two consecutive `npm run test:db` runs each pass 197/197 (0 failed). Build compiled Next.js and generated all 11 static pages, but the process was still active at the one-shot log capture and was not polled. Browser review was partial: English and Arabic patient pages were seen, the decline dialog was keyboard-dismissed with trigger focus restored, and an Arabic next-step localization issue was corrected; after Compose rebuild the browser connection reset. Full viewport and action/error path walkthrough remains in docs/07.

*Next: Owner completes docs/07 manual checklist, including desktop width and safe disposable-account mutations.*

### D-058 — Patient decline is recorded by the documented `POST (T-302b)

**Decision:** Patient decline is recorded by the documented `POST /cases/:id/decline-care` route as an immutable event without changing workflow state; a doctor still performs the closure transition

**Reason:** The API documentation already promised this route, and patient intent must not itself close the clinician-owned case

### D-059 — Patient actions select localized safe messages by API (T-302b)

**Decision:** Patient actions select localized safe messages by API error code/status, never raw server text

**Reason:** Prevents internal error details and identifiers from leaking into patient copy

### D-060 — Consent-revocation and care-decline confirmations use native `<dialog>` with (T-302b)

**Decision:** Consent-revocation and care-decline confirmations use native `<dialog>` with plain effect explanations

**Reason:** Native modal behavior supports keyboard focus containment without adding a dependency

## T-302b — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-302b — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-302c — Progress

**2026-11-07** — Codex

T-302c patient timeline on `task/T-302c-patient-timeline`, after merging `main` before implementation and again before log edits (both up to date). Added closed `PatientEventLabelKey`, explicit allowlist/hidden-type decision table, localized EN/AR timeline strings, hidden-event omission from case detail and cursor pages, and patient cursor scanning that fills visible pages. Each visible event carries current case status; staff DTOs remain unchanged. `npm run lint` passes; `npm test` passes 253/253 (14 files); two consecutive `npm run test:db` runs pass 201/201 each. Root build log shows Next.js compile/static generation, server Prisma generation, and shared TypeScript build without an error; process exit was not captured under the no-polling rule. Named tests are recorded in docs/07. Browser walkthrough not run.

*Next: Owner verifies English/Arabic RTL timelines and multi-page behavior in the browser; capture a complete root build exit before marking done.*

### D-061 — Patient timeline visibility is an explicit allowlist from (T-302c)

**Decision:** Patient timeline visibility is an explicit allowlist from `CaseEventType` to closed `PatientEventLabelKey`; every other current type is explicitly hidden

**Reason:** Patient history should communicate meaningful milestones without exposing internal coordination, escalation, or process detail; new event types require a visibility decision

### D-062 — Patient event pagination fills pages after hidden events (T-302c)

**Decision:** Patient event pagination fills pages after hidden events are removed and cursors remain anchored to the last returned visible event

**Reason:** Internal events must not create empty pages or duplicate visible timeline entries

## T-302c — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-302c — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-302d — Progress

- Added patient-specific case list, case detail, referral and appointment projections. The patient provider directory, consent records and session responses also omit internal provider IDs.
- Standardized explanation responses and added a shared view with localized section headings. The receiving-provider packet omits the doctor note.
- Restored the visible closed-case attention response with zero score and retained the open-case queue filter.
- Added nullable Arabic provider display names and seeded all three provider names.
- Updated the demo to create fifteen cases with the requested English and Arabic assignments and action-ready notifications and explanations.
- Prisma generation, final client and server typechecks, targeted lint and the focused referral-packet schema check each returned `EXIT=0`. The initial root lint returned `EXIT=1` for two unused bindings. Both were removed. The initial production build returned `EXIT=1` for one of those bindings.
- `npm test` returned `EXIT=0` with 270 passing tests before the final session-type and referral-packet fixes. `npm run test:db` returned `EXIT=1` with 211 passing and two failing out of 213. All new T-302d database scenarios passed. Both failures identified an extra doctor-note key in receiving-provider packets. The final schema and projection omit it, and the focused schema check passed.
- Ready for owner verification. Run `npm run build`, `npm test`, and `npm run test:db` serially. Rebuild the local containers with `docker compose up -d --build`, then run `npm run demo:reset` against the disposable demo database.

### D-063 — Names in patient responses (T-302d)

**Decision:** Patient provider summaries contain canonical and Arabic display names. The consent portal submits the existing unique canonical name, while the API also accepts the legacy ID-based request.

**Reason:** The portal can grant and revoke consent without receiving an internal provider ID.

### D-064 — Read-time explanation compatibility (T-302d)

**Decision:** Explicitly select explanation fields during projection. Map legacy section notes and plain-text rows into the current DTO. Keep the stored rows and their hashes.

**Reason:** Existing approvals remain readable, and retired metadata stays out of responses. Receiving-provider packets keep their existing clinical-note boundary.

### D-065 — Demo accounts and actions (T-302d)

**Decision:** Acknowledge the stuck case during seeding and keep CL-1009 and CL-1004 unread. Leave understanding unconfirmed. The fixture accounts used by the seed receive an unknown password after the workflow is staged.

**Reason:** Both portal logins can demonstrate their actions while CL-1006 still demonstrates the referral SLA in isolation.

## T-302d — Tests

- `patient HTTP responses recursively omit staff-only fields`
- `every role receives structured explanation sections without the legacy review key`
- `closed case returns zero attention and is absent from the queue`
- `Arabic names appear in provider directory, case and referral summaries`
- `demo portal accounts own exactly the specified cases and have unread notifications and approved explanations`
- `demo seed refuses a second run and points to demo:reset` (existing regression retained)

## T-302d — Limitations

The production build and database suite ran once each. A clean full run after the final fixes remains owner verification. Demo reset and browser walkthrough were not executed. In the browser, verify CL-1009 in English and CL-1004 in Arabic for notification acknowledgement and “I understand,” Arabic provider names and RTL on CL-1011 and the consent page, and the doctor’s explanation and zero-attention cards on CL-1012. The Arabic provider display names are unreviewed.

## T-302e — Progress

- Audited the four prior commits by reading the client and shared types. The doctor case page loads the case before starting the attention, events, explanations and evidence requests. Each of those sections handles its own failure. Closed-case attention guidance now appears even if the attention request fails.
- Confirmed the intake panel reads the four intake DTO fields and displays “Not provided” for empty values. The header now uses the same formatted intake urgency.
- Confirmed the tested case-view helper selects the receiving-provider packet. The incoming-referrals worklist now uses the list response's attention summaries when the separate attention queue is unavailable. The packet page renders the packet's approved explanation, referral and appointment details.
- Confirmed the patient shell has Arabic labels, localized provider names and bidirectional isolation for names and identifiers. Planned patient navigation is hidden and staff placeholders show “Coming soon.”
- Updated the doctor worklist and case header to show “No due date” once for closed cases. Added wrapping and size constraints to the worklist, case detail and shell. The provider name has a full-name tooltip and accessible label in the desktop header and mobile drawer.
- `npm run lint`, `npm test` and `npx tsc --noEmit -p client` each returned exit code 0. Vitest reported 282 tests passed across 19 files, including the class-directionality and locale-parity checks.
- The sandbox denied Git lock-file writes for `git merge main` and staging, both with exit code 128. The branch already contained main when checked. The prior commits remain intact and the new changes are in the working tree.

### D-066 — Closed deadlines (T-302e)

Use the case state to suppress deadline display even when a closed record carries a stored date. Only append the Dubai time and timezone when there is a deadline to display.

### D-067 — Incoming referrals and attention (T-302e)

Treat the separate attention queue as supplemental to the case worklist. The case list and detail responses determine which referrals are shown.

## T-302e — Tests

- Added `returns one due-date label for missing dates and closed cases with a stored deadline`.
- Existing tests cover open due dates, case-view selection, intake formatting, incoming-referral filtering and ordering, navigation and Arabic provider-name fallback.

## T-302e — Limitations

Browser verification was not done by this agent. The 360 px layout was reviewed through source classes. Ready for owner verification. Run `npm run lint`, `npm test` and `npx tsc --noEmit -p client`, then check the doctor worklist, provider header and Arabic patient shell at 360 px in a browser.

## T-303a — Progress

**2026-11-07** — Codex

T-303a implementation on `task/T-303a-doctor-worklist`: `git merge main` succeeded before implementation and again before final log changes (already up to date). Numbered commits: `c954949` (worklist), `b9e366f` (case view), `10cce76` (create case), `18dfd00` (helpers), `6c8b796` (checklist/logs), `90e1ab1` (type correction). Added doctor state tabs, scoped list/search/urgency filters, attention and due-time ordering, page cursor, doctor-only case detail, staff event/explanation/attention cards, and schema-validated create form with keyboard patient combobox. Added fixed-now Dubai due formatting, state labels, sorting/filter helpers, shared API error category mapping, and vitest coverage. No server/shared/dependency changes. Final `npm run lint` passes; `npm test` passes 259/259 (14 files); client `tsc --noEmit` passes. Root build was invoked once with redirected output but did not return within the one-shot 30-second window; it was not polled per the task instruction, so exit code is unverified. Browser opened local login, but after Compose client rebuild localhost services stopped responding and doctor sign-in did not complete. docs/07 now has the owner checklist and browser attempt record. Spec issue: the DOCTOR DTO and mounted read API do not expose preliminary intake summary/action or structured review-draft fields; evidence read remains planned.

*Next: Owner completes the docs/07 checklist after restarting the local stack; capture root build exit status and review intake-summary/review-draft API contract gap.*

### D-068 — T-303a uses only mounted doctor DTOs and read (T-303a)

**Decision:** T-303a uses only mounted doctor DTOs and read APIs because server changes are out of scope; the missing preliminary intake summary/action and review-draft read contract are documented for follow-up

**Reason:** Keeps this frontend task within its declared boundary and avoids fabricating clinical content from unrelated event payloads

## T-303a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-303a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-303b — Progress

**2026-12-02** — Codex

- Added the review draft form, progress indicator, bilingual explanation generation and approval, and Mark reviewed action to the doctor case page.
- Added a Reviewed panel with the server's patient-update dispatch status and a read-only What can happen next panel with server-provided blocker messages.
- Added accessible action feedback, submission locking, and refreshed case and transition data after successful actions.
- `npm run lint` returned `EXIT=0`. `npm test` returned `EXIT=0` with 336 tests across 20 files. `npx tsc --noEmit -p client` returned `EXIT=0`.
- The branch and `main` point to the same starting commit, `526713e`. `git merge main` returned `EXIT=128` because Git could not create `.git/ORIG_HEAD.lock`. Staging returned `EXIT=128` because Git could not create `.git/index.lock`. The changes are in the working tree.
- Ready for owner verification. Run `npm run lint`, `npm test`, and `npx tsc --noEmit -p client` serially, then use the checklist with the seeded demo.

### D-069 — Doctor view and transition eligibility (T-303b)

**Decision:** Render Review for NEW cases in the shared `FULL` response under the doctor role guard. Use the `REVIEW_CASE` transition preview to control eligibility, and validate the submitted evidence against the shared schema.

**Reason:** The doctor endpoint uses `FULL` as its discriminator. The transition preview carries the server's eligibility decision and blocker messages.

### D-070 — Approval details (T-303b)

**Decision:** Match each explanation ID to its `EXPLANATION_APPROVED` event in the staff case payload and display the event actor and time.

**Reason:** The explanation DTO carries status and currency, while the staff event carries audit metadata.

### D-071 — Staff labels and errors (T-303b)

**Decision:** Keep the English review-code labels in a separate export in `en.ts`. Use recognized validation-detail field keys with fixed English messages.

**Reason:** Staff screens use English. The patient translation dictionary retains matching keys, and the review form avoids displaying raw API error text.

## T-303b — Tests

- Doctor review steps select one current step and explain locked steps for all 32 readiness combinations.
- Doctor review steps use the server current flag to explain regeneration after a stale approval.
- REVIEW_CASE evidence submits exactly the shared shape with current approved IDs in language order.
- REVIEW_CASE evidence rejects missing, stale, unapproved, duplicate, and malformed evidence.
- Doctor review errors map every shared error code, fetch failures, status zero, and recognized validation field details to friendly copy.
- Review draft form validates selected codes, allows an omitted note, enforces the shared note limit, and labels every shared review option in English.
- Existing CSS class directionality and i18n dictionary parity tests passed.

## T-303b — Limitations

Visual verification, browser interaction, and live API integration were not run. No browser or Docker was used. Confirmation and referral actions are deferred to T-303c.

### Manual checklist

1. Sign in as the seeded `doctor.screening` account and open CL-1015 from the doctor worklist.
2. On CL-1015, confirm the form starts without a saved draft. Try Generate, Approve, and Mark reviewed out of order. Check the disabled controls, step reasons, and server blockers. Fill the selects, save, generate, and inspect both previews and the Arabic clinical-review notice. Approve each language and check the approver and time. Mark reviewed and verify the Reviewed panel and the coordinator's dispatch status.
3. Open CL-1002. Confirm the fields are prefilled and there are no explanations. Generate both languages and approve them. Before marking reviewed, change and save a draft field. Confirm the previous approvals are stale, Mark reviewed is blocked, and the panel asks you to regenerate and approve again. Regenerate, reapprove, and mark reviewed.
4. Open an accessible CLOSED case. Confirm that What can happen next is read-only and reports that no next steps are available when the server returns an empty list.

## T-303p — Progress

**2026-11-07** — Codex

T-303p continuation: restored the case detail include import, widened transition role membership check, and updated two confirmation fixtures with outcome-specific evidence. `npm run build` and `npx tsc --noEmit -p server` did not return exit codes in this sandbox. `docker info` failed (exit 1: permission denied on Docker API socket), so DB tests were NOT executed. Commit was blocked (exit 128: cannot create `.git/index.lock`).

*Next: Ready for owner verification; remaining T-303p preview, discriminated view, and route tests are incomplete. Owner should run `npm run build`, `npm test`, and `npm run test:db` twice after completion.*

**2026-11-07** — Codex

T-303p partial implementation on `task/T-303p-case-view`; merged `main` before the final logs (already up to date). Commits: `ff63b10` (staff DTOs/projection), `1ffd463` (confirmatory outcome facts/API and generated state-machine docs), `5567ac5` (evidence read plus evaluator outcome tests), `1cf5054` (available-transitions preview), `d6c9e18` (preview scope correction). Added FULL/REFERRAL_PACKET view literals and full-view fields/readiness, outcome-sensitive transition facts, a confirmatory-result write route, evaluator preview, and scoped paged/audited evidence route. Lint passed before the later endpoint edits. Root build command reported a TypeScript duplicate-schema failure (the duplicate was then corrected; no final build rerun). `npm test` before fixture updates reported 255 passed / 4 failed; the two obsolete facts were updated and two named outcome tests added, but no final rerun. Both requested `npm run test:db` attempts failed immediately with Docker socket permission denied, exit 1. Route-level scenario tests and browser walkthrough are incomplete.

*Next: Ready for owner verification; run lint/build/unit tests and DB tests with Docker access, complete route tests and manual/browser walkthrough.*

### D-072 — Confirmatory-result evidence records an explicit `NEEDS_REFERRAL` or `NOT_CONFIRMED` (T-303p)

**Decision:** Confirmatory-result evidence records an explicit `NEEDS_REFERRAL` or `NOT_CONFIRMED` outcome; the two confirmation exit transitions require their matching outcome

**Reason:** Prevents a generic confirmation record from authorizing either referral or not-confirmed closure without the recorded result choice

## T-303p — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-303p — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-304a — Progress

**2026-12-02** — Codex

- Added the coordinator attention queue, server-side filters, 30-second refresh, cursor paging, reason disclosure, Dubai due times, and queued result-update dispatch.
- Added full coordinator detail and the shared receiving-provider referral packet. The full view includes attention, referrals, appointments, timeline, notifications, and the approved explanation when supplied.
- Added contact attempts, owner assignment, Level 1 escalation resolution, higher-level guidance, action feedback, data refresh, and a read-only transition preview.
- The single `npm run lint` run returned `EXIT=1` for an unused import left by the packet extraction. Removed the import and ran ESLint on all changed client files once with `EXIT=0`.
- `npm test` returned `EXIT=0` with 346 tests passing in 21 files. `npx tsc --noEmit -p client` returned `EXIT=0`.
- Branch creation and `git merge main` failed because Git could not write the index and ORIG_HEAD lock files. The checked-out `ask/T-304a-coordinator-queue` started at the same commit as `main` (`1462aaf`). Changes are in the working tree.
- Ready for owner verification. Run `npm run lint`, `npm test`, and `npx tsc --noEmit -p client` serially, then follow the manual checklist using the seeded demo.

### D-073 — Queue row details (T-304a)

The attention endpoint sets the ordering, score, and pagination. The scoped case view supplies the patient and urgency fields. The case list supplies owners for referral packets, whose detail DTO omits ownership. If supplemental data is unavailable, the queue keeps the row and labels the missing cell.

### D-074 — Staff eligibility (T-304a)

Use the queue provider when present. For a case assigned to a person, confirm staff membership at the current task provider or another provider associated with the case. The server validates eligibility again on assignment.

### D-075 — Staff case content (T-304a)

Reuse the doctor's read-only referral packet and transition preview. The coordinator timeline displays event types, actors, times, and state changes without rendering arbitrary event payloads. The full coordinator view displays the approved explanation supplied by the scoped response.

## T-304a — Tests

- Queue filter predicates for every attention and escalation level.
- Simulated clock precedence, overdue boundary, Dubai display time, and closed-case due label.
- Positive overdue duration and Level 1 coordinator resolution eligibility.
- All three doctor-owned states and coordinator staff filtering.
- Strict contact body validation with blank optional fields and milestone identifiers omitted.
- Dispatch error mapping and the shared doctor error fallback.
- Existing CSS class scan and i18n parity tests passed.

## T-304a — Limitations

Visual verification, browser interactions, and live endpoint verification remain pending. Transition actions follow in T-304b. Queue enrichment makes additional case reads because the attention endpoint omits identity, urgency, and ownership fields.

### Manual checklist

1. Start with a fresh demo seed and zero clock offset. Sign in as `coordinator.screening@careloop.local`. Verify the queue columns, reasons, filter chips, server order, Last updated, and Load more on a dataset with more than one page. Open CL-1006 and confirm the full coordinator detail has operational attention, timeline, and read-only transition blockers.
2. In Updates to send, dispatch CL-1003. Confirm the success announcement, the row leaving the outbox, and the sent notification on the case.
3. Open a screening case with zero failed attempts at its current milestone, such as CL-1003 after dispatch. Log two failed PHONE attempts. Confirm each appears in the list and sends a reminder. Log a third and verify LEVEL_2, the reminder, the timeline event, and the text “A doctor must resolve this level” in place of the form.
4. Sign in as `coordinator.hospital@careloop.local` in a separate session. Open CL-1006 and confirm the receiving-provider referral packet appears with a link back to the coordinator queue. Watch CL-1006 in the queue while advancing the admin clock by 25 hours. Within a poll, expect MEDIUM (45) and LEVEL_1. Advance by 47 more hours, to 72 hours total, and expect HIGH (65) and LEVEL_2. Do not resolve CL-1006 between these two checks.
5. Open CL-1006 as `coordinator.screening@careloop.local` at LEVEL_2 and verify that the coordinator cannot submit a resolution. To test LEVEL_1 resolution, repeat from a fresh demo seed and stop at 25 hours. On the screening coordinator's full CL-1006 view, confirm a delay reason is required, then submit a 10–500 character action plan and a delay reason. Verify the due date reset, the success announcement, and the cleared level.
6. As the screening coordinator, assign an owner on CL-1001. Verify that the selectable staff are doctors at the task provider. Submit, then confirm the new owner in the header and queue and the assignment in the timeline. Also check a coordinator-owned case to verify the role filter.
7. Check the queue, both detail variants, and form feedback with the keyboard and at narrow and wide viewport widths.

Use the demo password from your local setup for the admin cookie and run the two advances only at the checklist steps that call for them.

```sh
curl -i -c admin-cookies.txt http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"admin@careloop.local\",\"password\":\"$DEMO_PASSWORD\"}"
curl -i -b admin-cookies.txt -X POST http://localhost:4000/api/v1/demo/clock/advance \
  -H 'Content-Type: application/json' -d '{"amount":25,"unit":"HOURS"}'
curl -i -b admin-cookies.txt -X POST http://localhost:4000/api/v1/demo/clock/advance \
  -H 'Content-Type: application/json' -d '{"amount":47,"unit":"HOURS"}'
```

## T-304b — Progress

**2026-12-02** — Codex

1. Added a staff transition panel with server eligibility, blocker text, per-transition forms and shared-schema request validation.
2. Added bidirectional Dubai time conversion and date validation using the demo clock when enabled.
3. Added the English provider directory picker and reused the T-304a provider staff picker for owner assignment.
4. Added referral rejection and appointment attendance forms gated by the role, provider, case state and record status.
5. Shared the T-304a resolution form with the doctor views for levels 1–3.
6. Mounted workflow actions on both staff case pages and receiving-provider packets. Doctor review stays in its dedicated NEW panel. The server preview issues below prevent certifying the full demo.
7. Staff case writes refresh the case, attention, events and transitions. Feedback announces the action and available state, owner and due date. Conflicts trigger a refresh.
8. Added pure tests for every configured key, evidence allowlisting, Dubai time, attendance and action visibility. CSS class and locale parity checks ran in the same suite.
9. Single runs returned `npm run lint` 0, `npm test` 0 (392 tests in 22 files), and `npx tsc --noEmit -p client` 2 (TS2345, form key widened to string in the submit handler). The key is now captured in a typed local. The one-run constraint leaves the correction unverified by the full TypeScript command.

The existing task branch started at the same commit as `main` (`1106b7c`). `git merge main` and staging both returned 128. The Git directory rejected writes to `ORIG_HEAD.lock` and `index.lock`. Changes are in the working tree.

Ready for owner verification of the client changes. Run `npm run lint`, `npm test`, and `npx tsc --noEmit -p client` serially, then use the checklist below.

### D-076 — Eligibility (T-304b)

The form opens only for a configured key allowed by the server preview and matching the loaded state and role. The mutation still checks authorization, consent and evidence. The current referral ID comes from the scoped case view and is sent only for acceptance. Closure sign-off and other workflow facts are server-derived.

### D-077 — Packet refresh (T-304b)

A receiving-provider packet omits workflow state, owner, due date and escalation level. The scoped staff case list supplies these fields. The attention and events endpoints refresh the packet's operational context and timeline, with the timeline displaying event types and times.

### D-078 — Appointment times (T-304b)

Staff inputs show Dubai wall time, and the transition receives UTC. Scheduling and follow-up validate against the current demo time when enabled, with a local clock fallback. Start care also applies the shared workflow's 180-day follow-up limit.

## T-304b — Tests

- Every workflow key beyond intake and review has a form. Each payload passes its evidence schema and the discriminated request schema and drops derived inputs.
- Blank optional fields, missing delay reasons, stale expected state and future time boundaries.
- Dubai conversion at midnight, year rollover and leap day, plus malformed wall times.
- Attendance payloads for both outcomes, including strict field handling and mandatory missed delay reason.
- Transition, rejection, attendance and escalation visibility for allowed and disallowed roles, providers and statuses.

## T-304b — Limitations

Visual verification was not possible because no browser was used. Docker and live API integration were not run.

Server source inspection found preview issues that need owner verification. Closure previews send the string `Preview` as the optional UUID `closureProposalId`, which cannot validate and may also cause the preview query to fail before it returns any rows. Start-care previews use a fixed 2030 follow-up, outside the allowed 180-day window on the current demo timeline. Create and reassign referral previews evaluate consent against a placeholder provider ID. Overdue reassignment previews advertise a required delay reason but do not supply a sample delay reason to the evaluator. These can prevent otherwise eligible actions from rendering, including the requested end-to-end journey. The server and shared contracts were outside the task scope.

### MANUAL CHECKLIST

1. Start from the seeded demo. As `coordinator.hospital@careloop.local`, open CL-1006. Accept the referral, then schedule an appointment with a future Dubai date and a location. Verify the owner and deadline after each action. Mark the appointment attended. As `doctor.hospital@careloop.local`, start care with a plan, then close with COMPLETED_CARE using a documented reason and a completion summary. Check the case state, owner, due date, timeline and announcements after each write. If Start care or the doctor preview fails, record the server preview result described above.
2. On a pending cross-provider referral such as CL-1006 before acceptance in a separate seeded run, sign in as its receiving doctor or coordinator and reject it with a reason. Confirm the state stays REFERRAL_PENDING and the case returns to the sending coordinator queue. CL-1007 is seeded with a rejection already recorded. Open CL-1007 as `coordinator.screening@careloop.local`, confirm the prior rejection, and attempt reassignment to a different provider with the required consent. Verify the prior referral is superseded if the preview permits submission. If the UI reports a consent or delay reason blocker with the valid prerequisite in place, capture the preview response.
3. In an independent scheduled-appointment run, sign in as the receiving coordinator and open Reschedule appointment. Verify a delay reason is required. Enter a future Dubai time and location, submit and check the new row, the previous appointment status and the delay event. Repeat from a MISSED appointment recorded with a delay reason and optional note.
4. Start a fresh CL-1006 run. Use the admin demo clock to advance 25 hours, then 47 more hours without clearing the first escalation. As the screening doctor, open the LEVEL_2 case, enter a 10–500 character action plan and choose a delay reason. Verify the level clears, the due date resets, and the timeline records the resolution and delay reason. Check the coordinator has no Level 2 resolution form.
5. Open cases out of order and check the blocker text. Try referral creation before result-update dispatch, acceptance after rejection, and Start care before attendance. Open the same available action in two sessions, complete it in one, then submit the stale form in the other. Verify the case-changed announcement and refresh. Verify the doctor has no scheduling or attendance control and the sending provider has no rejection control on a cross-provider referral.

## T-304c — Progress

- Fixed the CLOSED preview fixtures to set a closure reason and the fixed `closedAt`, with no owner or due date, as required by the database constraint.

**2026-12-03**

1. Added a fact-only PREVIEW mode for state, actor, provider, and workflow readiness.
2. Shared evaluator checks with EXECUTE, which still validates submitted evidence before applying the transition.
3. Kept the case-scoped response and shared evidence field list, added notes, and replaced placeholder evidence with persisted facts. A successful GET writes a single read audit.
4. Added per-key node:test database coverage and pure Vitest coverage.
5. Documented preview semantics in the architecture and API reference.

Ready for owner verification. Run `npx tsc --noEmit -p server`, `npm run lint`, `npm test`, and `npm run test:db` serially from the repo root, with Docker available for the last command.

### D-079 — Fact checks and form inputs (T-304c)

Delay reasons are form requirements. The preview reports them and execution enforces them. The current referral determines consent when the destination is fixed. Referral creation and reassignment defer consent to the submitted destination. Closure proposals remain optional under the existing API. A submitted proposal ID must refer to evidence already recorded for that case.

### D-080 — Preserve scoped disclosure (T-304c)

The endpoint lists current-state transitions for the caller's role. A visible case can expose a transition-level FORBIDDEN blocker. Requests outside case visibility still receive NOT_FOUND. The pure evaluator tests cover role and provider denials independently of HTTP visibility.

## T-304c — Tests

- `npx tsc --noEmit -p server` exited 0.
- `npm test` exited 0, with 424 passing tests across 22 files.
- Root lint exited 1 on two unused bindings in a new unit test helper. The bindings were removed. Targeted ESLint across all changed TypeScript files exited 0. The focused state-machine suite exited 0 with 99 passing tests after the correction.
- The database specs cover eligible forms for all 24 case transition keys, persisted fact removals, role and provider denials, state/role listings, read-only audits, overdue reassignment, current and deferred consent, and the HTTP response shape.
- An additional TypeScript check including the DB specs exited 2 on four pre-existing fixture type errors involving draft hash input and the route fixture's narrow case-state union. The requested server typecheck covers production source and passed.

## T-304c — Limitations

Docker info exited 1 because the sandbox denied Docker socket access. The database tests were NOT executed.

Staging exited 128 because `.git/index.lock` could not be created. Changes remain in the working tree on `task/T-304c-preview-mode`, which started at T-304b commit `885604b`. The requested merge exited 128 because Git could not create `ORIG_HEAD.lock`. The ancestry check exited 0 and confirmed that `main` is already an ancestor of HEAD.

## T-306 — Progress

**2026-12-03** — Codex

1. Added an English demo clock panel with preset and custom advances, a native reset confirmation, and live status feedback.
2. Added paginated case metrics, numeric workflow state bars, and a refresh every 30 seconds and after clock actions.
3. Added the ten highest-scoring cases from the attention list with links, due times, overdue indicators, and suggested actions.
4. Reused the staff case detail and owner picker for admin. The admin screen exposes owner assignment on open cases through the audited owner endpoint. Unsupported responses display a plain unavailable message.
5. Added 22 pure helper tests. The full suite passed with `EXIT=0` (454 tests in 23 files), including the class scan and i18n parity. The final targeted admin helper run passed with `EXIT=0` (22 tests).
6. `npm run lint` returned `EXIT=1` for a no-argument `new Date()` in admin dashboard loading. Corrected it using the existing client time pattern and ran targeted ESLint on the final corrections with `EXIT=0`. The single requested `npx tsc --noEmit -p client` run returned `EXIT=0`. `git diff --check` returned `EXIT=0`.

The existing `task/T-306-admin-page` branch started at the same commit as `main` (`7a3280f`). Git rejected the merge and staging with `EXIT=128` because its lock files are read-only in this session. Changes remain in the working tree.

Ready for owner verification. Run `npm run lint`, `npm test` and `npx tsc --noEmit -p client` serially on the final tree, then follow the manual checklist.

### D-081 — Case and attention totals (T-306)

The case list sets the cohort. Attention levels are joined by case ID, with the case-list attention summary as fallback. Closed cases contribute to workflow and closure totals. For closure reasons and NEW cases with no confirmed urgency, the dashboard reads the missing fields from the scoped admin detail endpoint in batches of up to ten concurrent reads. The attention endpoint supplies score order and overdue duration.

### D-082 — Larger custom clock advances (T-306)

The advance request contract caps the amount at 365 regardless of unit. The form converts eligible larger inputs to a coarser unit if conversion preserves the exact duration in milliseconds. The server requires an integer millisecond offset. Some durations within 30 days, such as 483 minutes, cannot satisfy both constraints in a single supported payload. The form reports the limitation before sending, which avoids changing time or running partial escalation sweeps.

## T-306 — Tests

- Empty and mixed case summaries, closure reasons, attention fallback, and cursor pagination with nine, ten, and eleven available pages.
- Custom amount validation for zero, negative, fractional and oversized input, each allowed unit, and exact conversion behavior.
- Advance and reset announcements in Dubai time, including a zero-escalation result.
- Full admin case response and unavailable fallbacks for unsupported shapes.

## T-306 — Limitations

- Headline numbers are computed in the browser from the case and attention list endpoints, with supplemental case detail reads. A dedicated analytics endpoint is tracked as T-403. Each list is capped at ten pages of 100 items.
- The clock controls are demo-only. Reset clears the clock offset. Existing escalation records persist.
- Visual verification was unavailable because no browser was used. Docker, live API interactions, and the seeded time-advance scenario remain unverified.

### MANUAL CHECKLIST

1. Run `npm run demo:reset` with the local demo environment running.
2. Log in as `admin@careloop.local` using the configured demo password and open `/admin`.
3. Advance 25 hours. Confirm CL-1006 is MEDIUM with escalation at LEVEL_1 and the live message reports the simulated time and sweep count.
4. Advance 47 more hours with the custom HOURS control, for 72 total. Confirm CL-1006 is HIGH and LEVEL_2.
5. Select Reset clock, confirm in the dialog, and check the displayed offset returns to zero.
6. Change a case state as an authorized staff member in a separate browser window or profile. Confirm the administrator counts change on the next refresh.
7. Open an admin case from the table. Confirm the Read-only view notice and the absence of workflow action panels, escalation resolution, and contact-attempt forms. Assign an eligible owner on an open case and verify the new owner and timeline entry.

## T-306b — Progress

The original CL-1007 reassignment returned HTTP 403 with `CONSENT_REQUIRED`. The action panel now identifies the selected provider and lets origin staff send an in-app consent request. The full staff view displays the current referral, the case deadline and earlier referrals. The coordinator case also names the provider of the owner queue whenever it matches the origin or a referral destination. The admin case notice explains the audited owner assignment exception.

On December 6, 2026, the Docker rebuild and demo reset exited 0. In Chrome, `coordinator.screening` reassigned CL-1007 to Al Bateen. Its current referral read Pending, Sheikh Khalifa Hospital appeared as Superseded under Referral history, the queue moved from the screening centre to Al Bateen, and the due time moved from December 7 at 04:41 to December 9 at 04:43 Dubai time. On CL-1014, the client named Al Bateen in the consent refusal and confirmed the in-app request with a disabled Request sent button. The admin opened CL-1001 from the attention table and saw the updated notice and owner assignment form. Ready for owner verification.

## T-306b — Tests

- Both TypeScript checks, lint, Vitest, and the workspace build exited 0. Vitest passed 460 tests across 25 files.
- Two consecutive Docker database runs each exited 0 with 318 passing, 0 failing, and 0 skipped.
- Maps `CONSENT_REQUIRED` to instructions naming the selected provider.
- Offers Request consent only for a consent refusal with a destination and origin-provider access.
- Shows the latest active referral first and earlier referrals in reverse chronological order. Keeps a rejected referral current until reassigned.
- Confirms the seeded distribution and consent for CL-1007 and CL-1014.
- CL-1007 clinic reassignment supersedes the rejected referral and moves the owner and deadline.
- CL-1014 clinic referral without consent returns `CONSENT_REQUIRED` and leaves the case unchanged.
- CL-1014 rejects clinic reassignment without writes and permits a patient consent request.

## T-306b — Limitations

Sending a request creates a simulated in-app notification. The patient grants consent separately. The interface keeps the confirmation for the open case form.

### D-083 — Explanation = templates first, optional LLM, clinician approval (T-401)

**Decision:** Explanation = templates first, optional LLM, clinician approval

**Reason:** Safe, works offline, defensible

### D-084 — Explanation output is template-only by default; an optional (T-401)

**Decision:** Explanation output is template-only by default; an optional provider remains behind the interface

**Reason:** Provides safe, deterministic behavior without requiring an external service

### D-085 — Arabic explanations show an inline banner and footer (T-401)

**Decision:** Arabic explanations show an inline banner and footer note stating the text is not clinically reviewed

**Reason:** Makes the translation limitation visible where patients read the explanation

### D-086 — Generated explanation output always declares `clinicallyReviewed: false`; Arabic (T-401)

**Decision:** Generated explanation output always declares `clinicallyReviewed: false`; Arabic also carries an explicit not-clinically-reviewed translation note. Notification DTOs continue to omit that boolean.

**Reason:** Avoids claiming clinical review before a clinician approves the draft while making the Arabic translation limitation visible

## T-401 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-401 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-401a — Progress

**2026-11-04** — Codex

T-401a explanation core on `task/T-401a-explanation-core`: merged `main` before work and before logs (both already up to date); added shared `ReviewDraftFields`/output schemas, stable result and next-step code enums, two nullable review-draft code columns with additive migration, bilingual fixed catalog, deterministic template provider and canonical SHA-256 input hash, validation with reason-coded template fallback, no-DB Vitest coverage, and `docs/06`/`docs/05` updates. `npm run lint`, `npm run build`, and `npm test` pass; 124/124 tests. Commits: `4427ce5`, `a75b6df`, `07fff01`, `64b95bd`. Migration was not applied to a database; explanation persistence/API integration remains for T-401/T-402.

*Next: Continue T-401 integration after owner review; T-401a core is complete.*

## T-401a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-401a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-401b — Progress

**2026-11-04** — Codex

T-401b API completed on `task/T-401b-explanation-api`: merged `main` before work and before final logs; added additive `ExplanationDraft.inputHash`/doctor-note and non-unique history-index migrations, structured origin-doctor draft save, deterministic bilingual persistence/idempotency, role-filtered explanation read/approval, audit/events, and current-hash `REVIEW_CASE` evidence. Added named HTTP journey and negative-path DB tests plus patient note safety cases; updated README, docs/04-07 and TASKS. Commits: `002608b`, `76aecb6`, `b48be0c`, `05f9a3f`, `708dbac`, `8c89702`, `ccfb0a3`, `a2f784e`. `npm run lint`, root `npm run build`, `npm test` (124/124), and `npm run test:db` (123/123) pass. Live Compose curl verified the first-half journey; create returned 201 and every subsequent endpoint returned 200.

*Next: T-401 complete; continue with T-402 UI approval integration and owner review.*

### D-087 — Persisted explanation rows carry the canonical structured-input SHA-256 (T-401b)

**Decision:** Persisted explanation rows carry the canonical structured-input SHA-256 hash; current approvals are those matching the case's present structured draft

**Reason:** Retains stale drafts as history while making draft edits invalidate approvals without mutating prior explanation rows

### D-088 — Explanation history is indexed, not unique, by `(caseId, (T-401b)

**Decision:** Explanation history is indexed, not unique, by `(caseId, language, createdAt)`

**Reason:** Multiple generations must remain append-only even when the injected clock gives successive drafts the same timestamp

## T-401b — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-401b — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

### D-089 — Rate metrics restricted to cases created > 30 (T-403)

**Decision:** Rate metrics restricted to cases created > 30 days ago or closed cases

**Reason:** Eliminates right-censoring bias from active/recent cases

## T-403 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-403 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-404 — Progress

Implemented the database-free simulation, CLI, generated JSON and Markdown results, and reviewer links. Added the central scenario to the README and moved the existing screenshot links near the top. Ready for owner verification with `npm run lint`, `npx tsc --noEmit -p server`, `npm test` and `npm run simulate`.

The default run produced 56.9% baseline and 73.6% central CareLoop care starts by day 120. Documented outcomes were 56.9% and 82.0%. Both control arms matched. Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.

### D-090 — Preserve parallel acknowledgement (T-404)

Start its timer when notification is dispatched and observe it alongside referral progress. This preserves the product rule that missing acknowledgement does not stop clinical handoffs.

### D-091 — Pair all random draws (T-404)

Draw language, delays, stalls and rescue and closure events before evaluating either arm. Zeroing all recovery probabilities disables the added responses, detection and closure, so the control checks the entire arm report. The same incidental late rescue is available in every arm and scenario.

### D-092 — Use configured operational thresholds on an hourly grid (T-404)

Advance directly to the next scheduled event and clip outcomes at day 120. Use the routine SLA values and time-based escalation thresholds from workflow configuration. Use the appointment recovery window as a proxy for the delay until care start.

## T-404 — Tests

- `npm run lint` exited 0.
- `npm test` exited 0 with 470 tests passing across 26 files. The simulation suite checks the first five PRNG draws, quantile interpolation, lognormal and Bernoulli boundaries, seed determinism, control equality, recovery monotonicity, share bounds and denominators, subgroup suppression, parallel acknowledgement, and byte-for-byte reproducibility of the checked-in JSON with the disclaimer.
- `npx tsc --noEmit -p server` exited 0 after adding the explicit shared language type at the cohort draw.
- `npm run simulate` exited 0 after switching the CLI invocation to the existing tsx import hook. The IPC socket created by the tsx CLI is restricted in this environment. One replay exited 0 and `cmp` verified byte-identical JSON and Markdown.
- `git diff --check` exited 0.

## T-404 — Limitations

The model stops at care start and uses synthetic independent stage draws, assumed response probabilities and unlimited staff capacity. It covers routine direct referrals. It represents evidence-backed closure and clinician sign-off as an assumed outcome and does not exercise the production closure workflow.

The session's read-only Git metadata blocked branch creation and merging from main. Changes are in the working tree based on main at `489e2a0`. Database, Docker and browser checks were outside the simulation scope. The demo video URL is pending.

### Follow-up verification

The timing headline now reports cumulative care starts among all cases at days 30, 60, 90 and 120, overall and by language. Completer-only timing remains labeled as a conditional statistic. The central sensitivity holds recovery fixed and varies shared stage stall probabilities across 0.5×, 1× and 1.5×. The central CareLoop care-start lead at those scales is 10.6, 16.8 and 21.7 percentage points. These are modeled results under the same assumption warning above.

Lint, server typecheck, simulation and its replay each exited 0. Vitest exited 0 with 472 tests across 26 files. The extra tests cover cumulative shares and the exact zero-stall expectation of 4,000 of 4,000 care starts by day 120 in each arm for the default seed. The generated JSON and Markdown were byte-identical on replay. Branch creation and merging from main succeeded with escalated Git access after the patch was verified. The pre-patch checkpoint was blocked, so the implementation and follow-up are combined.

## T-601 — Progress

**2026-12-04** — Rewrote the README and limitations statement, added the problem statement and reviewer reading order, documented current test coverage, and reconciled the database design and API route inventory with source. Ready for owner verification.

**2026-12-06** — Pushed `task/T-601-writeup` and checked it out in a fresh GitHub clone. Updated the database test evidence from a new run. Merging local `main` into the task branch reported that it was already up to date.

### D-093 — Use recorded expectations for the demo (T-601)

The walkthrough uses a new case for review and notification, then switches to seeded CL-1006 for a repeatable overdue referral. Both clock thresholds are expectations from the recorded regression. The coordinator's LEVEL_1 resolution uses a separate run so it cannot reset the timer during the LEVEL_2 demonstration.

## T-601 — Tests

- `npm test` exited 0 with 454 passing tests across 23 files.
- `npm run test:db` exited 0 with 315 passing, 0 failing and 0 skipped on 2026-12-06.
- Static inventory matched all 42 mounted routes to the API tables. The remaining 13 documented operations are planned.
- Owner verification commands are `docker compose up --build -d`, `npm run demo:reset`, `npm test`, and `npm run test:db`. Run the test commands one at a time. Use the database and demo setup steps in the README.

## T-601 — Limitations

The fresh clone exposed two Quick start issues. The API requires migrations before startup on an empty PostgreSQL volume, and the client needs the Compose service address for its API proxy. The Quick start and example environment now reflect both requirements. The clone API returned OK after migrations, and `npm run seed:demo` exited 0 with 15 cases. The corrected client proxy returned HTTP 401 for an unauthenticated request. Admin verified CL-1006 at MEDIUM/LEVEL_1 after 25 hours and HIGH/LEVEL_2 after 48 additional hours. Admin case detail displayed both Read-only view and Assign owner. The remaining browser steps and a clean run of the revised Quick start still need verification.

## T-601a — Progress

**2026-11-06** — Codex

T-601a API status documentation completed on `task/docs-05-status` after merging `main` before work and before final log updates (both already up to date). Enumerated route registrations and app mounts; docs/05 now has 54 endpoint rows with 39 marked Implemented and 15 linked to planned tasks. Removed unmounted patient profile/create paths, corrected decline-care conflict behavior, consent-request and contact-attempt creation statuses, approval body shape, and the case list filters; documented the mounted contact-attempt read route. Added T-506 to TASKS for remaining unmounted case/admin route proposals. No code changed and no tests were run.

*Next: Owner reviews the API contract status and planned T-506 route scope.*

## T-601a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-601a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-701 — Progress

**2026-12-06** — Added the CI workflow, badge, MIT license with owner placeholder, ignore rules, and reviewer design Q&A. Ready for owner verification.

### D-094 — Run the server suite against a runner-local service (T-701)

CI uses the existing server workspace test command and its advisory lock. PostgreSQL runs as a job service with a disposable database, and the production dependency audit is informational.

## T-701 — Tests

- `npm run lint` exited 0.
- `npm test` exited 0 with 454 passing tests across 23 files.
- The first [GitHub Actions run](https://github.com/markandray/CareLoop/actions/runs/47586332709) passed the build and PostgreSQL suite.
- Owner verification commands are `npm run lint` and `npm test`. Check the build and database steps in the GitHub Actions run.

## T-701 — Limitations

- Confirm the default branch used in the badge and fill in the copyright holder in the MIT license.
- The seeded browser checkpoint found an Assign owner form on the admin read-only page. The rejected referral stayed visible after a reassignment submission. The README retains the journey verification marker.

### D-095 — Local Docker is the primary hosting path, decided (T-702)

**Decision:** Local Docker is the primary hosting path, decided on Day 18

**Reason:** Keeps the primary run path reproducible and aligned with the project setup

## T-702 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-702 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

### D-096 — Demo pathway is “Adult comprehensive screening, abnormal finding” (T-703)

**Decision:** Demo pathway is “Adult comprehensive screening, abnormal finding”

**Reason:** Provides one consistent illustrative pathway for the demo

## T-703 — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-703 — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-703a — Progress

**2026-11-06** — Codex

T-703a completed on `task/T-703a-demo-seed`; merged `main` before implementation and again before final logs (already up to date). Added `server/src/demoSeed.ts`, which authenticates by HTTP and creates fourteen synthetic cases through the existing routes without advancing the demo clock; added twelve synthetic patient accounts through the existing seed upsert helper because `POST /patients` is documented but not mounted. Cases span both providers and every requested stage, including stuck cross-provider urgent referral `CL-1006`, Arabic/English approved explanations, two failed contacts, and both closure types. Added `demoSeed` idempotence marker, Compose `seed:demo`/guarded destructive `demo:reset`, patient decline endpoint already listed in docs/05, reset/demo DB tests, README and docs/07; completed docs/08 limitations. `npm run lint`, root `npm run build`, `npm test` (205/205), and `npm run test:db` (186/186) pass. Live `npm run demo:reset` reset database `careloop`, printed the 14-row table, and left `CL-1006` pending. Coordinator login and `/api/v1/attention/cases?limit=100` returned HTTP 200; the queue showed `CL-1001` MEDIUM for unassigned + urgent tier and `CL-1006` LOW before the clock advance. The API attention response is included in the task report.

*Next: Owner reviews the seeded workflow and demo-account map; clock advance remains a presentation-stage action.*

### D-097 — T-703a adds demo patient accounts through the existing (T-703a)

**Decision:** T-703a adds demo patient accounts through the existing seed upsert helper because `POST /patients` is listed in docs/05 but has no mounted implementation

**Reason:** Keeps the requested HTTP demo workflow on real endpoints while reusing the established account/patient upsert for the missing create-patient action; the API contract mismatch is recorded in docs/05

### D-098 — `npm run demo:reset` may destructively reset only a (T-703a)

**Decision:** `npm run demo:reset` may destructively reset only a non-production database when `ALLOW_DEMO_RESET=true`; local Compose enables the flag and the script prints the database name first

**Reason:** Makes the explicit local demo rebuild repeatable while refusing accidental production execution

## T-703a — Tests

Test evidence for this task is described in the Progress entries above and in `docs/07-Testing-and-Validation.md`.

## T-703a — Limitations

Known limitations for this task are described in the Progress entries above and in `docs/08-Assumptions-Dependencies-Limitations.md`.

## T-704 — Progress

**2026-12-06** — Captured nine seeded demo screenshots and linked them from the README. Ready for owner verification.

### D-099 — Use one case for the two tracker languages (T-704)

The English and Arabic tracker screenshots show CL-1002 using the same synthetic patient account. The English case list uses the English demo account.

## T-704 — Tests

- Re-ran the published Quick start from a GitHub checkout with a new PostgreSQL volume. The Compose build and base seed succeeded, health returned OK, and the scenario seed exited 0 with 15 cases. Verified role sign-in through the browser.
- Verified CL-1006 escalation, referral acceptance, scheduling, attendance, start of care, and documented closure. The English case list displayed care completed. Verified CL-1002 bilingual approval and dispatch, Arabic explanation notice, and right-to-left layout.
- Owner verification commands are the README Quick start and `npm run demo:reset`. Open the linked screenshots to review the requested views.

## T-704 — Limitations

- The admin case displayed Assign owner despite the read-only label. CL-1007 continued to display its rejected referral after reassignment was submitted.
- A demo video remains pending.

## T-705 — Progress

**2026-12-13** — Updated the production lockfile from Next.js 15.5.28 to 15.5.29 and recorded the audit and remaining exposures in docs/08. The follow-up audit reported 7 affected package entries (6 high, 1 moderate). The three Next.js framework advisories cleared. Ready for owner verification.

## T-705 — Tests

- `npm ci`, `npm run lint`, both workspace typechecks after Prisma generation, and `npm run build` exited 0. The first server typecheck exited 2 because the Prisma client had yet to be generated.
- `npm test` exited 0, with 472 passes. `npm run test:db` exited 0, with 318 passes and 0 failures.
- Compose rebuild exited 0. The initial API start on a fresh volume preceded migrations, so the first demo reset reached the seed step before the API was available and exited 1. After the migrations applied, the restarted API passed health. The repeat reset exited 0 and seeded 15 cases. Doctor API login returned HTTP 200. Browser sign-in and case detail passed for patient CL-1006 and doctor CL-1002.
- Owner verification commands are `npm audit --omit=dev`, `npm test`, `npm run test:db`, and the README Quick start.

## T-705 — Limitations

- The remaining audit findings are listed in docs/08. npm's audit action is informational in CI.
- Browser verification covered two role sign-ins and case reads. The full end-to-end demo and localized browser paths were outside this smoke test.

