# CareLoop

[![CI](https://github.com/markandray/CareLoop/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/markandray/CareLoop/actions/workflows/ci.yml)

An actionable screening result can still fail to reach care. After screening, a patient may need an explanation, a confirmatory result, a referral, or an appointment. Each handoff creates an opportunity for the next action to go unassigned or for a delay to go unnoticed.

CareLoop is a screening-to-care coordination prototype. It turns each actionable result into a case with one responsible owner and one due date while it is open. A timeline records the handoffs, operational rules flag stalled work, and closure requires documented evidence or authorized clinician sign-off, depending on the reason. The demo uses synthetic records.

## Demo screenshots

- [Login and demo accounts](docs/images/login.jpg)
- [English case list](docs/images/patient-en-cases.jpg), [English case tracker](docs/images/patient-en-case.jpg), and [Arabic view of the same case](docs/images/patient-ar-case.jpg)
- [Doctor worklist](docs/images/doctor-worklist.jpg) and [bilingual review](docs/images/doctor-review.jpg)
- [Coordinator escalation queue](docs/images/coordinator-escalation.jpg) and [blocked workflow action](docs/images/case-blocked-action.jpg)
- [Admin clock and headline totals](docs/images/admin-clock.jpg)

## Results

> **Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.**

Central scenario with 4,000 paired cases observed through day 120 (seed 20261206).

| Outcome | Baseline | CareLoop |
| --- | ---: | ---: |
| Care started by day 30 | 55.3% | 70.0% |
| Care started by day 60 | 56.9% | 73.6% |
| Care started by day 90 | 56.9% | 73.6% |
| Care started by day 120 | 56.9% | 73.6% |
| Documented outcome by day 120 | 56.9% | 82.0% |
| Unresolved at day 120 | 43.1% | 18.0% |

With the default stall assumptions, CareLoop care starts range from **64.9% to 81.8%** across recovery scenarios. In the central scenario, the modeled care-start advantage is smaller when stalls are half as common (10.6 percentage points) and larger when they are 1.5 times as common (21.7 points).

The zero-recovery control yields identical arms. Reproduce with `npm run simulate`. See the [model, sensitivity scenarios, and language-group results](docs/10-Simulation.md).

## Features

- Role-scoped workspaces for patients, doctors, coordinators, and admins.
- Clinician review, bilingual explanation templates, in-app dispatch, and patient acknowledgement.
- English and Arabic patient views, including right-to-left layout and a patient-safe timeline.
- Consent-scoped referrals, acceptance and rejection, scheduling, attendance, and contact attempts.
- Case ownership, due dates, operational attention with reasons, and human escalation resolution.
- Evidence-gated closure, append-only events and audit records, and a simulated clock for showing stalled cases.

## Architecture

```mermaid
flowchart LR
    Client["Next.js client"] -->|"REST and session cookie"| API["Express API"]
    subgraph Server["Node.js server"]
        API --> Workflow["State machine"]
        API --> Engine["Attention engine at read time"]
        API -->|"Demo clock advance"| Sweep["Periodic escalation sweep"]
        Sweep --> Engine
    end
    subgraph DB["PostgreSQL"]
        Cases["Cases, owners, due dates and escalation"]
        Events["Append-only CaseEvent log"]
    end
    Engine -->|"Reads workflow facts"| Cases
    Workflow -->|"Writes through Prisma"| Cases
    Workflow -->|"Appends lifecycle events"| Events
    Sweep -->|"Raises escalation"| Cases
    Sweep -->|"Appends escalation events"| Events
    API -->|"Reads timelines"| Events
```

The npm workspaces use TypeScript. The client uses Next.js, React and Tailwind CSS. The Express API uses shared Zod contracts, Prisma and PostgreSQL, bcryptjs password hashing, and JWT sessions in an HTTP-only cookie. Vitest runs the database-free suite and Node's test runner runs the database suite. Docker Compose runs the local stack.

## Quick start

From the repository root, with Docker Compose, Node.js 22 and npm 10 or later:

```sh
cp .env.example .env
docker compose build
npm run seed
docker compose up -d
```

The first seed applies migrations and creates demo accounts so the API can start. Once the [API health check](http://localhost:4000/health) returns `{"status":"OK"}`, populate the demo cases through the running API.

```sh
npm run seed:demo
```

Use the reset only against a disposable local demo database. It deletes all data in the configured development database and reseeds the synthetic scenario. It requires `ALLOW_DEMO_RESET=true` and is blocked in production.

The client container uses `http://server:4000` for internal API requests. The `localhost` addresses below are for your browser and terminal.

Open the [login page](http://localhost:3000/login). REST routes use the base URL `http://localhost:4000/api/v1`.

All accounts use the configured `DEMO_PASSWORD`. The example is **`CareLoopDemo2026!`**, a public credential for local synthetic demos only.

| Role | Demo account | Workspace |
| --- | --- | --- |
| Patient, English | `patient.en@careloop.local` | `/patient` |
| Patient, Arabic | `patient.ar@careloop.local` | `/patient` |
| Screening doctor | `doctor.screening@careloop.local` | `/doctor` |
| Hospital doctor | `doctor.hospital@careloop.local` | `/doctor` |
| Screening coordinator | `coordinator.screening@careloop.local` | `/coordinator` |
| Hospital coordinator | `coordinator.hospital@careloop.local` | `/coordinator` |
| Clinic coordinator | `coordinator.clinic@careloop.local` | `/coordinator` |
| Admin | `admin@careloop.local` | `/admin` |

## The demo story

1. As the screening doctor, create a case for a seeded patient. Save the review draft, generate and approve the English and Arabic explanations, then mark the case reviewed.
2. As the screening coordinator, dispatch the queued result update from **Updates to send**. As the patient, open the portal in English or Arabic, mark the update seen, and use **I understand** on the approved explanation.
3. Switch to seeded case **CL-1006** to show a pending cross-provider referral with consent already recorded. In the admin clock panel, advance **25 hours** from a fresh seed. In the hospital coordinator's queue, expect **MEDIUM** attention and **LEVEL_1** escalation.
4. Leave it open and advance **47 more hours**, to **72 hours total**. Expect **HIGH** attention and **LEVEL_2** escalation. These levels describe workflow delay.
5. The coordinator logs outreach. The screening doctor resolves LEVEL_2 with an action plan and an overdue delay reason. To show a coordinator resolving LEVEL_1, use a separate fresh run and stop at +25 hours.
6. As the hospital coordinator, accept the referral, schedule a future appointment and record attendance. As the hospital doctor, record the care plan to start care, then close with `COMPLETED_CARE` and completion evidence. Review the timeline and resulting case state.

Manually verified on December 6, 2026 from a clean clone through the stuck-case journey, including both clock thresholds, the English and Arabic patient views, attendance, and evidence-backed closure. CL-1007 reassignment and the CL-1014 consent request were verified after rebuilding and reseeding T-306b.

### Seeded consent scenarios

Sign in as `coordinator.screening@careloop.local` for either case. Select **Al Bateen Community Health Clinic** as the destination.

| Case | Starting point | Action |
| --- | --- | --- |
| CL-1007 | Rejected hospital referral. The patient has granted Al Bateen consent. | Reassign the referral. Confirm the new pending referral, queue and due date, and check Referral history for the superseded hospital referral. |
| CL-1014 | Reviewed and notified. The patient has yet to grant Al Bateen consent. | Start a referral. The action panel explains the missing consent and lets you send a request to the patient. |

## Tests

Run each test command on its own. With workspace dependencies installed, `npm test` runs database-free tests for workflow rules, transition previews, explanation safety, shared contracts and UI helpers.

For database-backed HTTP, authorization, audit, transaction and escalation coverage, start the Compose database and create the test database once if it is absent. The suite resets `careloop_test`.

```sh
docker compose up -d db
docker compose exec -T db createdb -U careloop careloop_test
npm run test:db
```

## Continuous integration

GitHub Actions runs lint, the build, unit tests, and the database suite on Node.js 22. The database suite uses a disposable PostgreSQL 17 service. The production dependency audit reports findings without gating the checks.

## Project structure

| Path | Purpose |
| --- | --- |
| `client/` | Next.js workspaces for the four roles |
| `server/` | Express modules, workflow engine, Prisma schema, migrations, seed and DB tests |
| `shared/` | API types and Zod contracts |
| `scripts/` | Documentation generation |
| `docs/` | Technical write-up, validation evidence and task history |

## Documentation

- [01 Problem statement](docs/01-Problem-Statement.md)
- [02 Product requirements](docs/02-Product-Requirements.md)
- [03 System architecture](docs/03-System-Architecture.md)
- [04 Database design](docs/04-Database-Design.md)
- [05 API reference](docs/05-API-Documentation.md)
- [06 Rules and explanation design](docs/06-AI-Design.md)
- [07 Testing and validation](docs/07-Testing-and-Validation.md)
- [08 Assumptions, dependencies, and limitations](docs/08-Assumptions-Dependencies-Limitations.md)
- [09 Design decisions](docs/09-Design-Decisions.md)
- [10 Screening-to-care simulation](docs/10-Simulation.md)
- [Reviewer reading order](docs/README.md)
- [Project log](docs/PROJECT-LOG.md) and [change notes](docs/changes/)
