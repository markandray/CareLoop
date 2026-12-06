# CareLoop design decisions

## Why use an explicit state machine?

The transition table lets a reviewer trace each action to its starting state, permitted actors, required evidence, and result. A shared evaluator applies those rules consistently across requests. [Transition table](../server/src/core/stateMachine/transitionTable.ts)

## Why append events?

A case row answers what is true now, while the event history shows how it got there. PostgreSQL triggers reject updates and deletes on event and audit rows, including changes issued outside the application layer. [Append-only migration](../server/prisma/migrations/20261103042000_append_only_logs/migration.sql)

## What happens if two staff members click at once?

The transition transaction takes a row lock and evaluates the case after it acquires the lock. The second request sees the committed result of the first, and the duplicate-action test expects one success and one conflict. [Transition service](../server/src/modules/cases/transitionService.ts) · [HTTP tests](../server/tests/transitions.routes.db.ts)

## Why is escalation separate from workflow state?

A pending referral still needs a provider response when it escalates. Keeping escalation as a separate field lets the system flag the delay and record its history while preserving the referral's next valid actions. [System architecture](03-System-Architecture.md)

## Why is acknowledgement a timestamp?

Acknowledgement records when the patient indicated they understood the update. Staff can continue coordinating care while the attention rules flag missing acknowledgement for outreach. [Database design](04-Database-Design.md) · [Attention engine](../server/src/modules/attention/attentionEngine.ts)

## Why use operational rules?

The prototype has synthetic data and lacks validated labels for predicting drop-off. Deterministic rules give coordinators a reason they can act on, and the seeded regression shows CL-1006 scoring 45 at 25 hours and 65 at 72 hours as delay conditions stack. [Rules design](06-AI-Design.md) · [Seeded regression](../server/tests/demo-seed.db.ts)

## How do transition previews stay accurate?

The preview and execution paths use the same transition evaluator. The property tests compare preview behavior across workflow inputs, and execution still rechecks current facts inside the transaction because the case can change after preview. [Evaluator tests](../server/tests/stateMachine.test.ts) · [Preview implementation](../server/src/modules/cases/transitionPreview.ts)

## How are patient responses kept private?

The server scopes patient queries to their own cases and constructs role-specific payloads from explicit fields. A recursive HTTP test checks that staff-only fields are absent even when they would occur inside nested objects. [Case visibility](../server/src/modules/cases/caseVisibility.ts) · [Projection](../server/src/modules/cases/caseProjection.ts) · [HTTP test](../server/tests/demo-seed.db.ts)

## Why inject a clock?

An injectable workflow clock lets the same rules use a fixed instant in tests and simulated time in the demo. Threshold tests can exercise overdue behavior in seconds without waiting for real deadlines. [Clock](../server/src/core/clock.ts) · [Seeded regression](../server/tests/demo-seed.db.ts)

## How does consent affect cross-provider access?

The receiving provider needs a qualifying referral relationship and active consent to see the relevant case information. The database-backed tests check that revocation immediately cuts access and that a later grant restores it. [Case visibility](../server/src/modules/cases/caseVisibility.ts) · [Consent tests](../server/tests/consent.providers.db.ts)

## Why use catalogs and validate explanations?

Approved structured fields select English and Arabic catalog content so both outputs are repeatable. The validator checks generated text against the permitted content, and the patient projection exposes approved explanations. [Catalog](../server/src/modules/explanation/catalog.ts) · [Validator](../server/src/modules/explanation/validator.ts) · [Projection](../server/src/modules/explanation/explanationProjection.ts)

## What changes when admin advances demo time?

The workflow clock changes how the system evaluates deadlines and escalation. Session issuance uses real system time, so advancing the demo clock leaves login expiration on the real clock. [Workflow clock](../server/src/core/clock.ts) · [Authentication service](../server/src/modules/auth/authService.ts)

## What are the trade-offs of the current architecture?

A modular monolith keeps deployment small and allows each workflow change and its audit event to share a database transaction. Polling keeps browser updates simple at the cost of freshness between requests. [System architecture](03-System-Architecture.md)

## Where is coverage still thin?

The login rate limiter stores state in process memory, so restarts clear its counters and separate API instances keep separate counters. Browser coverage still relies partly on manual checks, including the role handoffs and RTL presentation. [Rate limiter](../server/src/modules/auth/rateLimiter.ts) · [Testing and validation](07-Testing-and-Validation.md)

## What would I build next?

I would automate the seeded browser journey, including the rejected referral, bilingual dispatch, and evidence-gated closure. That would exercise the role handoffs currently verified through API tests and a manual browser checklist. [Testing and validation](07-Testing-and-Validation.md) · [Limitations](08-Assumptions-Dependencies-Limitations.md)
