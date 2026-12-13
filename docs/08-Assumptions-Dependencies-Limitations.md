# Assumptions, dependencies, and limitations

## Assumptions

- Patients, results, providers, laboratories, and workflow records are synthetic. A screening result already exists when a case is created.
- Clinicians enter or approve clinical content, urgency, next steps and patient explanations, and make closure decisions where sign-off is required.
- SLA values are illustrative operational targets. The workflow is a proposal for coordinating one adult screening pathway.
- Notifications use an in-app outbox with simulated channel labels.

- The [paired synthetic simulation](10-Simulation.md) assumes a routine direct-referral pathway and hypothetical staff responses. Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.

## Dependencies

- The Dockerfiles use Node.js 22. The documented local workspace setup uses Node.js 22 or later and npm 10 or later. The root package declares npm workspaces without an engines pin.
- Client package ranges include Next.js ^15.3.3, React and React DOM ^19.1.0, and Tailwind CSS and its PostCSS plugin ^4.1.8.
- Server package ranges include Express ^5.1.0, Prisma and Prisma Client ^6.9.0, bcryptjs ^3.0.3, jsonwebtoken ^9.0.3, cookie-parser ^1.4.7, Helmet ^8.3.0 and express-rate-limit ^8.7.3. The shared workspace uses Zod ^3.25.49.
- Development tooling includes TypeScript ^5.8.3, tsx ^4.19.4, Vitest ^5.1.0, ESLint ^9.28.0 and Prettier ^3.5.3.
- Docker Compose runs the client, API, and PostgreSQL 17. Prisma handles schema migrations. Runtime settings are documented in `.env.example`.
- The deterministic explanation provider runs locally. The optional LLM provider is unimplemented and the prototype requires no LLM key.
- Real deployment would require EHR or health information exchange integration, a messaging gateway, an identity provider, and hosting within the required data-residency boundary.

## Limitations

### Clinical

- No clinician has reviewed the patient-facing wording. Arabic explanation text is template-generated and clinically unreviewed. The Arabic names of synthetic providers are also unreviewed.
- The single pathway, placeholder wording and illustrative SLAs have no clinical validation. Operational attention flags workflow delay. A patient acknowledgement cannot establish clinical understanding. Fairness across real populations remains unverified.

### Privacy and security

- The demo accounts panel and shared demo password are public, synthetic-only credentials. Public Next.js environment values can be embedded in browser assets. Hosted production builds must disable the panel and omit the public demo password.
- Login rate limiting uses in-memory state for a single process. CareLoop has had no independent security audit.

#### Production dependency audit

Production dependency audit (`npm audit --omit=dev`), run on 2026-12-13 after fixes: 7 affected package entries (critical 0, high 6, moderate 1, low 0). npm includes packages affected through a dependency in this count. The lockfile updates Next.js from 15.5.28 to 15.5.29 and clears the image optimizer, Edge cookie and forwarded-response advisories. [SVG optimizer](https://github.com/advisories/GHSA-7qx7-33qx-rqx2), [Edge cookies](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2), [forwarded responses](https://github.com/advisories/GHSA-pc58-hwjq-p385).

| Remaining package | Advisory and exposure assessment |
|---|---|
| `zod` | Oversized array validation can exhaust memory. Zod validates API input, including array fields. Express's default JSON body limit constrains individual HTTP payloads. A separate Zod 4 migration should verify shared schemas and API validation behavior. [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). |
| `deepmerge-ts` | Recursive object merges can exhaust the stack. Prisma pins this dependency for configuration, which CareLoop loads from project configuration and environment. API request JSON has no cyclic object references and does not flow into Prisma configuration. Reassess when Prisma updates its pin. [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx). |
| `effect` | Template-literal schema matching can stall Node on untrusted input. The pinned copy is used by Prisma configuration. CareLoop uses Zod for request validation and has no request path into Effect's template-literal decoder. Reassess when Prisma updates its pin. [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw). |
| `@prisma/config`, `prisma` | npm counts both parent packages through the two pinned dependencies above. Prisma CLI runs during generation, migrations and seeding. The non-forced fix left Prisma 6.19.3 and both pins in place. |
| `postcss` | CSS stringification can allow script injection when untrusted CSS is embedded in HTML. CareLoop compiles repository styles and has no user CSS submission feature. [GHSA-qx2v-qp2m-jg93](https://github.com/advisories/GHSA-qx2v-qp2m-jg93). |
| `postcss` | Source-map comments in untrusted CSS can trigger local file reads or disclosure. CareLoop accepts no user-supplied CSS or source-map inputs. [GHSA-6g55-p6wh-862q](https://github.com/advisories/GHSA-6g55-p6wh-862q), [GHSA-fxqj-rqcc-2cmp](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp), [GHSA-r28c-9q8g-f849](https://github.com/advisories/GHSA-r28c-9q8g-f849). |
| `next` | npm still counts Next.js through its pinned PostCSS 8.4.31. npm proposes a Next.js 16 upgrade to replace that pin. Verify that upgrade separately. |

The full install audit also reported development-dependency findings excluded by the production audit. The production totals cover npm's production dependency graph. The local demo containers also install development tools.

### Data and integration

- There is no live lab, hospital, EHR, SMS, email or WhatsApp integration. The seed uses existing synthetic account creation logic. Patient search is mounted, while patient creation has no public route.
- Contact attempts link to a case and may also link to a referral or appointment. The API derives links and enforces milestone consistency. PostgreSQL foreign keys enforce row existence and leave same-case membership to the API.
- Dedicated live analytics are unimplemented. The admin overview derives counts from capped case and attention lists, with supplemental case reads. The [simulation](10-Simulation.md) runs independently of that data and assumes no shared capacity. The assumed language stall modifiers produce the modeled language gaps. Narrowing reflects those model assumptions and supplies no evidence of fairness in practice. Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.

### Operations

- Attention scores are recalculated as cases and time change. Rows can move across a pagination cursor between requests. The coordinator queue makes additional reads because the attention response omits some case display fields.
- The periodic sweep coordinates runs with an advisory lock and has no distributed queue. Event-driven escalations are written with their triggering action. Demo clock reset clears the offset and leaves previously recorded escalations intact.
- Local Docker is the primary demo path. The guarded reset deletes all data in the configured development database. A hosted deployment remains unverified.

### UI and accessibility

- The prototype has a web UI. Some confirmation and referral actions were deferred in earlier staff UI work. Consult and follow-up management remain planned.
- Complete browser, keyboard, responsive, English/Arabic and RTL verification remains manual. This includes doctor and provider headers at narrow widths, consent, notification and understanding actions, patient-safe rendering, and staff workflows through closure.

### Testing

- The change notes contain historical test results, partial builds, interrupted browser sessions, and DB runs that could not start. These apply to the revisions recorded there. The current check and pending work are in [Testing and validation](07-Testing-and-Validation.md).
- Earlier placeholder-based transition previews could block valid actions. The current fact-only evaluator uses persisted facts and defers submitted inputs such as the selected receiving provider to execution. It still needs live DB and browser verification, including referral creation and reassignment, closure, care start, and overdue delay reasons.
- Full seeded end-to-end browser coverage is manual. There is no verified Playwright run, production build, or fresh-machine setup result for this write-up.
