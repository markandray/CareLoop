# System Architecture

CareLoop is a modular monolith. HTTP controllers validate requests against `@careloop/shared`, then call services. Services use the pure state-machine evaluator before writing case state, immutable events, and audit entries together through Prisma transactions. The Next.js client calls the Express REST API; PostgreSQL is reachable only from the Compose network.

```mermaid
flowchart LR
  Browser[Next.js client] -->|JSON REST /api/v1| API[Express API]
  API --> Auth[Authentication and RBAC]
  API --> Services[Domain services]
  Services --> Machine[Pure transition evaluator]
  Services --> Core[Clock, event log, audit]
  Services --> Prisma[Prisma data access]
  Prisma --> DB[(PostgreSQL)]
  Shared[@careloop/shared schemas] -. validates .-> API
  Shared -. transition keys/evidence .-> Machine
```

The workflow policy is kept in a single TypeScript table. The following section is generated from `server/src/core/stateMachine/transitionTable.ts`; regenerate it with `npm run docs:state-machine` after changing the policy.

The staff transition preview uses the same state, actor, provider, and recorded fact checks as execution. The preview is honest. An allowed action means the server would accept a correctly filled form while those facts still hold. Preview reads the current case and records a read audit. It reports whether the form needs a delay reason and identifies checks that depend on form choices, such as consent for a new receiving provider. Execution reloads facts under the case lock, validates the submitted evidence, and writes the outcome atomically.

The attention module is a read-time operational projection. `attentionEngine.ts` is pure; `attentionService.ts` batch-loads referrals, appointments, contacts, consultations, and follow-ups for a page of cases, then applies `workflowConfig.ts`. Role visibility reuses `caseVisibility`. Scores and levels are not persisted, and staff case projections carry only the summary needed by their worklists.

The escalation module shares the attention engine's pure `overdueInfo` function and adds a threshold policy plus a periodic transactional sweep. A PostgreSQL transaction advisory lock prevents overlapping sweep passes. The sweep loads operational snapshots in batches and writes only level increases; failed-contact, referral-reassignment, and consent-revocation triggers remain in their originating transactions. `server.ts` owns the interval and uses the injected persisted demo clock. Resolve and owner assignment routes keep event, case update, and audit writes together.

## Frontend application shell

The Next.js App Router client is a UI for the Express REST API. `middleware.ts` redirects requests without the httpOnly session cookie to `/login`. For a cookie-bearing request to a role area it asks Express `/api/v1/auth/me` to validate the session and obtains the current role before redirecting mismatched areas to the user's landing route. Each role page also loads `/api/v1/auth/me` through `AuthProvider`; `RoleGuard` repeats the client-side route check after navigation. The Express role middleware remains authoritative for every data endpoint.

`client/next.config.ts` rewrites browser requests from relative `/api/v1/...` paths to `API_INTERNAL_URL` (Compose defaults to `http://server:4000`; local development defaults to `http://localhost:4000`). This keeps API calls same-origin in the browser, so login's `Set-Cookie` response passes through the Next server without browser CORS configuration. `client/lib/api.ts` sends JSON with same-origin credentials, parses the shared error envelope, validates successful payloads against shared Zod schemas when supplied, and redirects on protected-call 401 responses.

`AuthProvider` owns session, login and logout state. The shell provides role-specific planned navigation, identity/provider details, a patient-only language toggle, and a 30-second poll of the demo clock. Patient language dictionaries live in `client/lib/i18n`; the provider sets the document language and direction (`ar`/RTL or `en`/LTR). Staff screens remain English. `client/components/ui` contains keyboard-operable shared controls with visible focus treatment and semantic error/status output. Role landing pages call the live case or attention APIs and display returned counts.

The login page's seeded account helper is included only when `NEXT_PUBLIC_DEMO_MODE=true`; because Next.js embeds public environment values in browser assets, production builds must set it to `false` and must not provide a demo password. This helper is for local synthetic demos only.

<!-- BEGIN GENERATED STATE MACHINE -->

## Lifecycle state diagram

```mermaid
stateDiagram-v2
[*] --> NEW : CREATE_CASE
NEW --> CLINICIAN_REVIEWED : REVIEW_CASE
CLINICIAN_REVIEWED --> CONFIRMATION_PENDING : REQUEST_CONFIRMATION
CLINICIAN_REVIEWED --> REFERRAL_PENDING : CREATE_REFERRAL_FROM_REVIEW
CLINICIAN_REVIEWED --> CLOSED : CLOSE_AFTER_REVIEW_PATIENT_DECLINED
CONFIRMATION_PENDING --> REFERRAL_PENDING : CREATE_REFERRAL_AFTER_CONFIRMATION
CONFIRMATION_PENDING --> CLOSED : CLOSE_NOT_CONFIRMED
CONFIRMATION_PENDING --> CLOSED : CLOSE_CONFIRMATION_PATIENT_DECLINED
CONFIRMATION_PENDING --> CLOSED : CLOSE_CONFIRMATION_UNREACHABLE
REFERRAL_PENDING --> REFERRAL_ACCEPTED : ACCEPT_REFERRAL
REFERRAL_PENDING --> REFERRAL_PENDING : REASSIGN_REFERRAL
REFERRAL_PENDING --> CLOSED : CLOSE_REFERRAL_PATIENT_DECLINED
REFERRAL_PENDING --> CLOSED : CLOSE_REFERRAL_UNREACHABLE
REFERRAL_PENDING --> CLOSED : CLOSE_REFERRAL_TRANSFERRED_OUT
REFERRAL_ACCEPTED --> APPOINTMENT_SCHEDULED : SCHEDULE_APPOINTMENT
REFERRAL_ACCEPTED --> CLOSED : CLOSE_ACCEPTED_REFERRAL_PATIENT_DECLINED
REFERRAL_ACCEPTED --> CLOSED : CLOSE_ACCEPTED_REFERRAL_UNREACHABLE
REFERRAL_ACCEPTED --> CLOSED : CLOSE_ACCEPTED_REFERRAL_TRANSFERRED_OUT
APPOINTMENT_SCHEDULED --> CARE_STARTED : START_CARE
APPOINTMENT_SCHEDULED --> APPOINTMENT_SCHEDULED : RESCHEDULE_APPOINTMENT
APPOINTMENT_SCHEDULED --> CLOSED : CLOSE_SCHEDULED_PATIENT_DECLINED
APPOINTMENT_SCHEDULED --> CLOSED : CLOSE_SCHEDULED_UNREACHABLE
APPOINTMENT_SCHEDULED --> CLOSED : CLOSE_SCHEDULED_TRANSFERRED_OUT
CARE_STARTED --> CLOSED : CLOSE_COMPLETED_CARE
CARE_STARTED --> CLOSED : CLOSE_CARE_TRANSFERRED_OUT
```
## Transition policy table

| Key | From → to | Roles and provider scope | Required facts | Evidence fields | Closure | Owner after | Due-at rule | Notification | Event |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CREATE_CASE | none → NEW | DOCTOR: OWN_PROVIDER<br>ADMIN: ANY | None | patientId, originProviderId, pathway, screeningType, resultCategory, preliminarySummary, recommendedAction, intakeUrgency | — | User from evidence.assignedDoctorId (otherwise unassigned) | reviewAfterNew from now | None | CASE_CREATED |
| REVIEW_CASE | NEW → CLINICIAN_REVIEWED | DOCTOR: OWN_PROVIDER | caseAssignedToDoctor, reviewDraftExists, approvedExplanationExists | approvedExplanationIds | — | COORDINATOR queue at origin provider | notificationDispatch from now | result_reviewed | CASE_REVIEWED |
| REQUEST_CONFIRMATION | CLINICIAN_REVIEWED → CONFIRMATION_PENDING | COORDINATOR: OWN_PROVIDER | resultReviewedDispatched, reviewRoute | None | — | DOCTOR queue at origin provider | confirmatoryResult from now | awaiting_confirmation | CONFIRMATION_REQUESTED |
| CREATE_REFERRAL_FROM_REVIEW | CLINICIAN_REVIEWED → REFERRAL_PENDING | COORDINATOR: SENDING_PROVIDER | resultReviewedDispatched, reviewRoute | toProviderId, referralReason | — | COORDINATOR queue at receiving provider | referralAcceptance from now | referral_started | REFERRAL_CREATED |
| CLOSE_AFTER_REVIEW_PATIENT_DECLINED | CLINICIAN_REVIEWED → CLOSED | DOCTOR: OWN_PROVIDER | patientDeclineRecorded | closureReason=PATIENT_DECLINED, documentedReason, closureProposalId? | PATIENT_DECLINED | None | None | care_closed | CASE_CLOSED |
| CREATE_REFERRAL_AFTER_CONFIRMATION | CONFIRMATION_PENDING → REFERRAL_PENDING | DOCTOR: OWN_PROVIDER | confirmatoryResultNeedsReferral | toProviderId, referralReason | — | COORDINATOR queue at receiving provider | referralAcceptance from now | referral_started | REFERRAL_CREATED |
| CLOSE_NOT_CONFIRMED | CONFIRMATION_PENDING → CLOSED | DOCTOR: OWN_PROVIDER | confirmatoryResultNotConfirmed | closureReason=NOT_CONFIRMED, documentedReason, closureProposalId? | NOT_CONFIRMED | None | None | care_closed | CASE_CLOSED |
| CLOSE_CONFIRMATION_PATIENT_DECLINED | CONFIRMATION_PENDING → CLOSED | DOCTOR: OWN_PROVIDER | patientDeclineRecorded | closureReason=PATIENT_DECLINED, documentedReason, closureProposalId? | PATIENT_DECLINED | None | None | care_closed | CASE_CLOSED |
| CLOSE_CONFIRMATION_UNREACHABLE | CONFIRMATION_PENDING → CLOSED | DOCTOR: OWN_PROVIDER | failedContactAttemptsForMilestone, escalationEventExists | closureReason=UNREACHABLE_AFTER_ATTEMPTS, documentedReason, closureProposalId? | UNREACHABLE_AFTER_ATTEMPTS | None | None | care_closed | CASE_CLOSED |
| ACCEPT_REFERRAL | REFERRAL_PENDING → REFERRAL_ACCEPTED | DOCTOR: RECEIVING_PROVIDER<br>COORDINATOR: RECEIVING_PROVIDER | currentReferralExists | referralId | — | COORDINATOR queue at receiving provider | appointmentScheduling from now | referral_accepted | REFERRAL_ACCEPTED |
| REASSIGN_REFERRAL | REFERRAL_PENDING → REFERRAL_PENDING | COORDINATOR: SENDING_PROVIDER | currentReferralExists, currentReferralReassignable | toProviderId, referralReason, rejectionReason? | — | COORDINATOR queue at receiving provider | referralAcceptance from now | referral_reassigned | REFERRAL_REASSIGNED |
| CLOSE_REFERRAL_PATIENT_DECLINED | REFERRAL_PENDING → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | patientDeclineRecorded | closureReason=PATIENT_DECLINED, documentedReason, closureProposalId? | PATIENT_DECLINED | None | None | care_closed | CASE_CLOSED |
| CLOSE_REFERRAL_UNREACHABLE | REFERRAL_PENDING → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | failedContactAttemptsForMilestone, escalationEventExists | closureReason=UNREACHABLE_AFTER_ATTEMPTS, documentedReason, closureProposalId? | UNREACHABLE_AFTER_ATTEMPTS | None | None | care_closed | CASE_CLOSED |
| CLOSE_REFERRAL_TRANSFERRED_OUT | REFERRAL_PENDING → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | None | closureReason=TRANSFERRED_OUT, documentedReason, closureProposalId?, externalProviderName, facilityContact, handoverSummary | TRANSFERRED_OUT | None | None | care_closed | CASE_CLOSED |
| SCHEDULE_APPOINTMENT | REFERRAL_ACCEPTED → APPOINTMENT_SCHEDULED | COORDINATOR: RECEIVING_PROVIDER | currentReferralExists, currentReferralAccepted | scheduledAt, location | — | COORDINATOR queue at receiving provider | appointmentAttendanceGrace from scheduled_at | appointment_scheduled | APPOINTMENT_SCHEDULED |
| CLOSE_ACCEPTED_REFERRAL_PATIENT_DECLINED | REFERRAL_ACCEPTED → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | patientDeclineRecorded | closureReason=PATIENT_DECLINED, documentedReason, closureProposalId? | PATIENT_DECLINED | None | None | care_closed | CASE_CLOSED |
| CLOSE_ACCEPTED_REFERRAL_UNREACHABLE | REFERRAL_ACCEPTED → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | failedContactAttemptsForMilestone, escalationEventExists | closureReason=UNREACHABLE_AFTER_ATTEMPTS, documentedReason, closureProposalId? | UNREACHABLE_AFTER_ATTEMPTS | None | None | care_closed | CASE_CLOSED |
| CLOSE_ACCEPTED_REFERRAL_TRANSFERRED_OUT | REFERRAL_ACCEPTED → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | None | closureReason=TRANSFERRED_OUT, documentedReason, closureProposalId?, externalProviderName, facilityContact, handoverSummary | TRANSFERRED_OUT | None | None | care_closed | CASE_CLOSED |
| START_CARE | APPOINTMENT_SCHEDULED → CARE_STARTED | DOCTOR: RECEIVING_PROVIDER | attendedAppointmentExists | carePlan, followUpAt | — | DOCTOR queue at receiving provider | defaultFollowUpInterval from follow_up_at | care_started | CARE_STARTED |
| RESCHEDULE_APPOINTMENT | APPOINTMENT_SCHEDULED → APPOINTMENT_SCHEDULED | COORDINATOR: RECEIVING_PROVIDER | currentAppointmentExists, currentAppointmentReschedulable | scheduledAt, location, delayReason | — | COORDINATOR queue at receiving provider | appointmentAttendanceGrace from scheduled_at | appointment_rescheduled | APPOINTMENT_RESCHEDULED |
| CLOSE_SCHEDULED_PATIENT_DECLINED | APPOINTMENT_SCHEDULED → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | patientDeclineRecorded | closureReason=PATIENT_DECLINED, documentedReason, closureProposalId? | PATIENT_DECLINED | None | None | care_closed | CASE_CLOSED |
| CLOSE_SCHEDULED_UNREACHABLE | APPOINTMENT_SCHEDULED → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | failedContactAttemptsForMilestone, escalationEventExists | closureReason=UNREACHABLE_AFTER_ATTEMPTS, documentedReason, closureProposalId? | UNREACHABLE_AFTER_ATTEMPTS | None | None | care_closed | CASE_CLOSED |
| CLOSE_SCHEDULED_TRANSFERRED_OUT | APPOINTMENT_SCHEDULED → CLOSED | DOCTOR: ORIGIN_OR_RECEIVING | None | closureReason=TRANSFERRED_OUT, documentedReason, closureProposalId?, externalProviderName, facilityContact, handoverSummary | TRANSFERRED_OUT | None | None | care_closed | CASE_CLOSED |
| CLOSE_COMPLETED_CARE | CARE_STARTED → CLOSED | DOCTOR: RECEIVING_PROVIDER | attendedAppointmentExists | closureReason=COMPLETED_CARE, documentedReason, closureProposalId?, careCompletionSummary, postTreatmentFindings?, surveillancePlan? | COMPLETED_CARE | None | None | care_closed | CASE_CLOSED |
| CLOSE_CARE_TRANSFERRED_OUT | CARE_STARTED → CLOSED | DOCTOR: RECEIVING_PROVIDER | None | closureReason=TRANSFERRED_OUT, documentedReason, closureProposalId?, externalProviderName, facilityContact, handoverSummary | TRANSFERRED_OUT | None | None | care_closed | CASE_CLOSED |

<!-- END GENERATED STATE MACHINE -->

## Resolved decisions

- Before a referral exists (`CLINICIAN_REVIEWED` and `CONFIRMATION_PENDING`), only a DOCTOR from the originating provider may close. From `REFERRAL_PENDING` through `APPOINTMENT_SCHEDULED`, either an originating-provider DOCTOR or current receiving-provider DOCTOR may close; the receiving provider requires active consent when it differs from the origin. In `CARE_STARTED`, only a receiving-provider DOCTOR may close, including `CLOSE_CARE_TRANSFERRED_OUT`.
- Entering `CONFIRMATION_PENDING` keeps the case's assigned doctor as the user owner. If no doctor is assigned, ownership falls back to the originating provider's DOCTOR queue.
- The evaluator actor includes the authenticated `userId`. Every `CLOSE_*` result contains `CLINICIAN_SIGN_OFF` derived evidence naming that user and the server supplied `now` timestamp.
- `START_CARE.followUpAt` is optional. When omitted, dueAt defaults to now + 30 days. When supplied, it must be in the future and no more than 180 days ahead; dueAt is the supplied date.
- Appointment attendance grace is 2 days for both routine and urgent cases. `SCHEDULE_APPOINTMENT` and `RESCHEDULE_APPOINTMENT` set dueAt to scheduledAt + 2 days using the centralized `appointmentAttendanceGrace` configuration.
- `RESCHEDULE_APPOINTMENT` accepts only a current `SCHEDULED` or `MISSED` appointment. The previous row changes from `SCHEDULED` to `RESCHEDULED`, or remains `MISSED`; the transition creates a new `SCHEDULED` row and always requires a delay reason.
