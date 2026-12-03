# CareLoop database design

This schema stores the lifecycle state and the records needed to explain each handoff. `CaseEvent` is the patient timeline; `AuditLog` records security and administrative actions. Both logs are immutable at the PostgreSQL layer. Overdue status and attention level are derived by queries; attention score/level/reasons are never stored. Only the configured case `dueAt` and escalation overlay are stored.

## Entity relationship diagram

```mermaid
erDiagram
    Provider o|--o{ User : employs
    User ||--o| Patient : profile
    Patient ||--o{ ScreeningCase : has
    Provider ||--o{ ScreeningCase : originates
    User ||--o{ ScreeningCase : creates
    User o|--o{ ScreeningCase : owns
    Provider o|--o{ ScreeningCase : queue_owns
    ScreeningCase ||--o{ CaseEvent : timeline
    User o|--o{ CaseEvent : acts
    ScreeningCase ||--o{ Evidence : requires
    User ||--o{ Evidence : records
    ScreeningCase ||--o{ Referral : routes
    Provider ||--o{ Referral : sends
    Provider ||--o{ Referral : receives
    Referral ||--o{ Appointment : schedules
    ScreeningCase ||--o{ ContactAttempt : tracks
    User ||--o{ ContactAttempt : records
    Referral o|--o{ ContactAttempt : milestone
    Appointment o|--o{ ContactAttempt : milestone
    ScreeningCase ||--o{ FollowUp : plans
    User ||--o{ FollowUp : owns
    ScreeningCase ||--o{ Consult : discusses
    User ||--o{ Consult : requests
    User ||--o{ Consult : receives
    ScreeningCase ||--o{ Notification : communicates
    User ||--o{ Notification : receives
    ScreeningCase ||--o{ ExplanationDraft : explains
    User o|--o{ ExplanationDraft : approves
    Patient ||--o{ Consent : grants
    Provider ||--o{ Consent : receives_scope
    User o|--o{ AuditLog : acts
    User o|--o{ SystemSetting : updates
```

A case owner is one user **or** one role/provider queue. Both may be absent for an explicitly unassigned open case; PostgreSQL checks reject simultaneous user and queue ownership and incomplete queue ownership. `CLOSED` cases must have a closure reason and timestamp, and have no owner or due date.

## Tables

- **User** — login identity, role, provider affiliation, and preferred language. `Patient` is a one-to-one profile for patient users.
- **Provider** — simulated screening centre, hospital, or clinic. It stores a unique `name` and optional Arabic display name `nameAr`. It anchors provider-scoped access, case origin, referral routing, queue ownership, and consent.
- **Patient** — synthetic MRN, date of birth, preferred language/channel, and the patient account link.
- **ScreeningCase** — one actionable screening result and its current state, clinical approval fields, owner, due date, acknowledgement timestamps, escalation level, escalation start time, and closure facts. `reviewDraftSummary`, `reviewDraftNextStep`, `reviewDraftResultCategoryCode`, `reviewDraftNextStepCode`, `reviewDraftUrgencyLabel`, and `reviewDraftDoctorNote` store clinician review inputs. Edits are allowed only in `NEW`. Approval writes the approved fields and retains the structured inputs for current-hash explanation checks. `reviewRoute` stores the selected `CONFIRMATION` or `REFERRAL` route and remains available after review. `escalatedAt` is set while the case is above `LEVEL_0` and cleared at `LEVEL_0`; its PostgreSQL sequence generates public IDs such as `CL-1001` (starting at 1001).
- **CaseEvent** — append-only lifecycle and in-state events, with optional state endpoints, actor type and user actor ID, timestamp, and structured payload. System events use `actorType = SYSTEM`; user events require a user actor ID.
- **Evidence** — structured supporting records for transitions and closure decisions, attributed to the user who recorded them.
- **Referral** — a provider-to-provider handoff with nullable `reason` and `respondedAt` recording when the receiving provider accepts or rejects it. Reassignment creates a new row; the former row can be retained as `SUPERSEDED` with any rejection reason intact.
- **Appointment** — scheduled, attended, missed, or rescheduled appointment attached to a referral. It stores nullable `location`, `attendedAt`, and `delayReason` for appointment details, the attendance time, and corrective-action context. The additive attendance migration adds `attendedAt` without changing prior records.
- **ContactAttempt** — outreach channel and outcome tied to a case milestone and, when applicable, its referral or appointment. This makes failed attempts queryable for the current milestone.
- **FollowUp** — an owned action and due date during care. Its status is `OPEN`, `COMPLETED`, or `CANCELLED`.
- **Consult** — patient-to-clinician or clinician-to-clinician question, response, participants, and status.
- **Notification** — in-app outbox entry with recipient, channel label, language, template key, queued/sent timestamps, and nullable per-notification `acknowledgedAt`; it does not store clinical message text. Acknowledgement time is set once for that notification, independently of the case-level `acknowledgedAt` used for the initial `result_reviewed` attention rule.
- **ExplanationDraft** — localized template output with a stored source enum that also reserves `LLM` and its draft/approval state, including the approving clinician and approval time. `inputHash` binds each row to the canonical structured review draft; prior hash rows are retained as stale history. History allows multiple rows per case/language even when the injectable clock gives them the same timestamp.
- **Consent** — patient authorization for a receiving provider and scope, with separate grant rows. Revocation timestamps the existing grant in `revokedAt`.
- **AuditLog** — append-only record of actor type, optional user actor ID, action, entity type/id, and time for security and administrative auditing. `SYSTEM` identifies automation; `USER` requires an actor ID.
- **SystemSetting** — keyed JSON configuration with update time and optional user attribution. The demo clock stores its millisecond offset here as a JSON number under `demoClockOffsetMs`, so the offset survives a server restart. General admin configuration endpoints are planned.

Escalation history is not stored in a mutable child table: each increase and clear is represented by an immutable `CaseEvent` row, with the corresponding `AuditLog` record. `ScreeningCase.escalationLevel` and `escalatedAt` are the current overlay projection; the sweep updates them only when the required level rises, and resolution clears them in the same transaction as its event and audit rows.

## Migrations in application order

1. `20261103041049_init` — Creates the initial tables, enums, indexes, constraints, and public case ID sequence.
2. `20261103041249_normalize_case_id_default` — Normalizes the SQL default for sequence-generated case IDs.
3. `20261103042000_append_only_logs` — Adds triggers that reject updates, deletes, and truncation of the two logs.
4. `20261103043000_open_case_due_at` — Requires a due date for every open case.
5. `20261103045000_actor_type_followup_status` — Adds actor attribution and the follow-up status enum, and ensures appointment delay reason exists.
6. `20261103052000_escalation_and_referral_response` — Adds escalation and referral response timestamps.
7. `20261103053147_system_setting` — Creates keyed JSON settings with optional user attribution.
8. `20261104000000_case_review_draft_fields` — Adds the nullable review summary, next step, urgency, and checked route.
9. `20261104010000_referral_reason_appointment_location` — Adds optional referral reason and appointment location.
10. `20261104020000_review_draft_catalog_codes` — Adds nullable result-category and next-step catalog codes.
11. `20261104030000_explanation_input_hash` — Adds explanation input hashes and a nullable review draft doctor note.
12. `20261104040000_explanation_history_index` — Makes the case/language/timestamp explanation history index non-unique.
13. `20261104050000_appointment_attended_at` — Adds the nullable appointment attendance timestamp.
14. `20261107010000_notification_acknowledged_at` — Adds nullable per-notification acknowledgement time independently of case acknowledgement.
15. `20261202000000_provider_arabic_name` — Adds nullable Arabic provider display names.

## Enum contract

The enums `Role`, `ActorType`, `CaseState`, `FollowUpStatus`, `Urgency`, `ClosureReason`, `EscalationLevel`, `ReferralStatus`, `AppointmentStatus`, `ConsultKind`, `ConsultStatus`, `ExplanationStatus`, `ExplanationSource`, `Language`, `ProviderType`, `ContactChannel`, `ContactOutcome`, `NotificationStatus`, `ConsentScope`, `DelayReason`, `NotificationTemplateKey`, and `CaseEventType` use the agreed names and values. `AttentionLevel` and overdue are not database fields.

The Prisma `EvidenceKind` enum includes the following values.

| Value                       | Evidence represented                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| `SCREENING_INTAKE`          | Screening type, finding category, preliminary summary, recommended action, and intake urgency. |
| `APPROVED_CLINICAL_PLAN`    | Clinician-approved summary, next step, urgency, and route.                                     |
| `APPROVED_EXPLANATION`      | Explanation reviewed and approved by a clinician.                                              |
| `CONFIRMATION_TASK_CREATED` | Confirmatory task and its routing.                                                             |
| `NOTIFICATION_DISPATCHED`   | Required patient notification dispatch.                                                        |
| `REFERRAL_CREATED`          | New referral and receiving provider.                                                           |
| `CONSENT_VERIFIED`          | Active cross-provider consent used for a referral.                                             |
| `PATIENT_DECLINE`           | Patient refusal and documented discussion/reason.                                              |
| `CONFIRMATORY_RESULT`       | Confirmatory diagnostic result, including a negative/normal result.                            |
| `REFERRAL_ACCEPTANCE`       | Receiving provider acceptance.                                                                 |
| `REFERRAL_REJECTION`        | Rejection and required reason.                                                                 |
| `REFERRAL_REASSIGNMENT`     | New referral row, selected provider, and reassignment count.                                   |
| `APPOINTMENT_SCHEDULED`     | Appointment date, time, location, and provider.                                                |
| `APPOINTMENT_ATTENDED`      | Attendance recorded by the receiving coordinator.                                              |
| `APPOINTMENT_MISSED`        | Missed appointment record.                                                                     |
| `DELAY_REASON`              | Required reason for a reschedule, missed appointment, or SLA breach.                           |
| `CONTACT_ATTEMPTS`          | Contact attempt history supporting an unreachable closure.                                     |
| `ESCALATION_RECORD`         | Escalation trail supporting an unreachable closure or action.                                  |
| `UNREACHABLE_STATUS`        | Final unreachable status documentation.                                                        |
| `EXTERNAL_TRANSFER`         | External destination, receiving facility, and handover summary.                                |
| `CARE_PLAN`                 | Treatment or ongoing surveillance plan.                                                        |
| `CARE_COMPLETION`           | Completed treatment, post-treatment findings, or completed surveillance evidence.              |
| `CLINICIAN_SIGN_OFF`        | Clinician closure decision/sign-off.                                                           |
| `CLOSURE_PROPOSAL`          | Coordinator's proposed closure rationale and evidence.                                         |

## Index rationale

- `ScreeningCase(state, dueAt)` supports state worklists and query-time overdue filtering. `ownerUserId` and `(ownerQueueRole, ownerQueueProviderId)` support the user and queue ownership worklists.
- `CaseEvent(caseId, createdAt)` loads a case timeline in chronological order. Actor/time supports audit review.
- `Notification(userId, status)` supports a patient's queued/sent inbox. `(caseId, createdAt)` supports the case communication history. The nullable acknowledgement timestamp distinguishes unread and seen notifications without changing delivery status.
- `Referral(caseId)` is the required lookup for referral history by case; receiving/sending provider status indexes support provider queues.
- Patient/provider case indexes support patient history and provider-scoped lists. Referral, appointment, contact attempt, follow-up, consult, consent, explanation, and audit indexes align with their owner/status/time or parent-record lookups.
- Unique indexes on user email, patient user, synthetic MRN, provider name, prevent duplicate identities. The explanation history index on `(caseId, language, createdAt)` is non-unique.
- `SystemSetting.key` is the primary key, providing the unique lookup used by configuration and the clock.

## Append-only enforcement

Prisma has no schema syntax for PostgreSQL triggers or check constraints. The generated initial migration is created with `prisma migrate dev --create-only`; its SQL is amended to create the public-ID sequence and the owner, closure, reassignment, referral, appointment, contact, notification, explanation, and consult checks. A follow-up SQL migration requires `dueAt` for every open case. The custom append-only migration installs `BEFORE UPDATE OR DELETE` triggers on `CaseEvent` and `AuditLog` and also rejects `TRUNCATE`. The shared trigger function raises SQLSTATE `55000` for any such mutation.

## Demo seed

The demo seeds synthetic providers and accounts for all four roles, then creates cases through the API across the workflow. Cases use sequence-generated IDs. See the [README quick start](../README.md#quick-start) for the guarded local reset.

## Resolved decisions

1. **Actor attribution:** `ActorType` is `USER` or `SYSTEM` on both `CaseEvent` and `AuditLog`. `actorId` remains nullable for system actions; a database check requires a non-null `actorId` whenever `actorType = USER`. New rows default to `USER`. During migration, pre-existing rows with no `actorId` are classified as `SYSTEM`.
2. **Follow-up status:** `FollowUpStatus` is `OPEN`, `COMPLETED`, or `CANCELLED`; `FollowUp.status` uses this enum and defaults to `OPEN`.
3. **Delay reasons:** `Appointment.delayReason` is nullable. The API must require a delay reason for corrective actions on overdue cases and store it in the `DELAY_REASON_RECORDED` event payload. This keeps the reason with the corrective action in the append-only timeline.
4. **Escalation and referral response timestamps:** `ScreeningCase.escalatedAt` is set when `escalationLevel` rises above `LEVEL_0` and cleared when it returns to `LEVEL_0`; it supports the LEVEL_3 timer for LEVEL_2 cases uncleared for 48 hours. `Referral.respondedAt` is set when accepted or rejected; it starts the rejected-referral reassignment window and anchors the time-to-referral-acceptance metric.
5. **Review draft storage:** The review inputs live on `ScreeningCase`. After approval, the case retains `reviewRoute` so both `CLINICIAN_REVIEWED` exits can be checked against the doctor's choice. The retained structured review fields also let the API identify explanations for the current input hash.
6. **Contact-attempt milestone links:** Clients provide no milestone IDs. The server derives the case's current referral or appointment and writes a link from that same case; attempts at distinct workflow milestones are counted separately.

## Spec issues

1. PostgreSQL does not enforce that a nullable referral/appointment link on `ContactAttempt` belongs to its `caseId`. The API prevents client selection and derives the row from the same case, but a composite foreign-key migration would be needed for database-level enforcement.
2. The closure table requires `CLOSED` to be terminal and unowned with no due date, while the original lifecycle table does not spell out the `closedAt`, owner, and due-date database invariant. The schema encodes the closure requirements in a check constraint to make the explicit closure rules enforceable.
