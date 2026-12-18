# VERDICT - Software Requirements Specification (SRS)

**Version:** 1.0  
**Standard basis:** IEEE-style SRS structure, tailored for this project  
**Status:** Implementation baseline

## 1. Introduction

### 1.1 Purpose

This SRS defines the functional, interface, data, security, and quality requirements for VERDICT. It is intended for backend developers, testers, reviewers, and project evaluators.

### 1.2 Scope

VERDICT is a backend-first policy decision engine. It accepts customer requests, company policy, transaction records, and exception-register data. It classifies evidence provenance, evaluates policy deterministically, and returns one of four decisions: `approve`, `reject`, `request_info`, or `escalate`.

The system records simulated actions only. It does not execute external refunds or other business operations.

### 1.3 Definitions

| Term | Definition |
|---|---|
| Claim | A statement made by a requester; unverified until checked |
| Fact | A normalized piece of information with provenance |
| Verified evidence | Information from an accepted authoritative source with successful retrieval/integrity checks |
| Policy rule | A structured, versioned condition and effect |
| Exception register | Authoritative record set for approved deviations from standard policy |
| Source status | Result of querying an authoritative system: available, unavailable, partial, or error |
| Decision | One of the four supported outcomes |
| Simulation | A stored representation of an action without external side effects |
| Paired case | Two test cases with similar wording but a material difference in verified evidence |

### 1.4 References

- VERDICT PRD v1.0
- VERDICT Backend Architecture, Database Design & API Contract v1.0
- OpenAPI 3.1 specification produced by the implementation
- OWASP API Security Top 10 and OWASP ASVS as security guidance

## 2. Overall description

### 2.1 Product perspective

VERDICT is a standalone backend service with REST API endpoints and a reviewer-facing client. Its core decision logic is independent of the UI and LLM provider.

### 2.2 Product functions

- Authenticate users and enforce roles/tenant boundaries.
- Manage policies and policy versions.
- Ingest transaction and exception records.
- Create customer cases and store messages.
- Extract claims from messages.
- Normalize and validate evidence.
- Detect unavailable sources and conflicting authoritative records.
- Apply deterministic rules.
- Return structured decisions with reason codes and evidence IDs.
- Simulate actions.
- Preserve audit and decision history.
- Run paired/adversarial evaluation suites and calculate scores.

### 2.3 User classes

- Administrator
- Policy manager
- Reviewer
- Analyst/evaluator
- Read-only viewer

### 2.4 Operating environment

- Node.js 22 LTS
- JavaScript using Node.js ES modules (no TypeScript)
- Express.js
- PostgreSQL 16+
- `pg` (node-postgres) and `node-pg-migrate` SQL migrations
- No Redis/BullMQ dependency in the MVP
- Render Free Web Service for API and Vercel Hobby for static frontend; Docker optional for local development
- Modern browser for reviewer client

### 2.5 Design constraints

- Final decisions must be deterministic for the same policy version and normalized input snapshot.
- LLM output is untrusted and must be schema-validated.
- No arbitrary code execution from policy data.
- Every material fact used must have provenance.
- The system must not infer that a missing record means no exception unless the source query succeeded and coverage is complete.
- Every action must be simulated.
- Tenant context must come from authentication, not client-supplied organization IDs.

### 2.6 Assumptions

- The initial dataset is synthetic.
- Policy owners or developers define structured rules.
- The source systems provide stable record identifiers.
- Date-counting conventions and organization timezone are configured per policy.
- LLM provider calls may fail; core rule evaluation remains operational without them when claims can be handled by deterministic logic or no extraction is needed.

## 3. External interface requirements

### 3.1 User interface

The UI is not the decision authority. It must display:
- Case ID and lifecycle status
- Original customer message
- Decision and reason code
- Reviewer-facing explanation
- Policy references
- Verified facts with source IDs
- Unverified/contradicted customer claims
- Source availability and coverage
- Missing fields or conflicts
- Simulated action record
- Audit timeline

### 3.2 Software interfaces

| Interface | Protocol | Purpose |
|---|---|---|
| Client to API | HTTPS REST/JSON | Case, policy, review, evaluation operations |
| API to PostgreSQL | TLS where supported | Persistent storage |
| API to LLM provider | HTTPS | Claim extraction only |
| Import adapter | JSON/CSV initially | Transaction and exception ingestion |

### 3.3 Communication interfaces

- REST base path `/api/v1`
- JSON request/response payloads
- ISO-8601 timestamps with timezone offsets
- UUID identifiers internally
- UTF-8 text
- OpenAPI 3.1 API description

## 4. Functional requirements

### 4.1 Authentication and authorization

**SRS-AUTH-001:** The system shall authenticate users before allowing protected operations.  
**SRS-AUTH-002:** The system shall enforce role-based permissions.  
**SRS-AUTH-003:** The system shall scope all data access to the authenticated user's organization.  
**SRS-AUTH-004:** The system shall prevent disabled users from accessing protected endpoints.  
**SRS-AUTH-005:** The system shall rate-limit authentication attempts.

### 4.2 Policy management

**SRS-POL-001:** The system shall store policy documents with unique organization-scoped policy codes.  
**SRS-POL-002:** The system shall support multiple numbered versions of a policy.  
**SRS-POL-003:** Each policy version shall have an effective start and optional end timestamp.  
**SRS-POL-004:** Published policy versions shall be immutable.  
**SRS-POL-005:** The system shall store structured rules using a validated, allow-listed rule DSL.  
**SRS-POL-006:** The system shall reject unsupported fact keys, operators, or malformed rule expressions.  
**SRS-POL-007:** The system shall select the policy version applicable to the case's relevant event time.  
**SRS-POL-008:** The system shall escalate when policy applicability cannot be resolved unambiguously.

### 4.3 Record ingestion

**SRS-REC-001:** The system shall ingest transaction records with stable source IDs.  
**SRS-REC-002:** The system shall ingest exception-register entries with approval status and validity period.  
**SRS-REC-003:** The system shall preserve source system, source record reference, raw payload, and integrity hash.  
**SRS-REC-004:** The system shall reject or quarantine malformed records.  
**SRS-REC-005:** The system shall prevent duplicate imports using organization and source-reference uniqueness/idempotency rules.  
**SRS-REC-006:** The system shall record whether each authoritative source query was available, unavailable, partial, or erroneous.  
**SRS-REC-007:** The system shall record query coverage so an empty result can be interpreted correctly.

### 4.4 Case intake and messages

**SRS-CASE-001:** The system shall create a case with a unique organization-scoped case number.  
**SRS-CASE-002:** The system shall associate a case with a customer when a customer reference is available.  
**SRS-CASE-003:** The system shall store the original customer message without silent modification.  
**SRS-CASE-004:** The system shall calculate and store a content hash for the original message.  
**SRS-CASE-005:** The system shall support multiple messages per case.  
**SRS-CASE-006:** The system shall validate case type and source channel against configured enumerations.

### 4.5 Claim extraction

**SRS-CLM-001:** The system shall extract material claims from customer messages.  
**SRS-CLM-002:** Each extracted claim shall reference its originating message.  
**SRS-CLM-003:** Each claim shall store the exact quoted text supporting the extraction.  
**SRS-CLM-004:** Each claim shall store extraction confidence separately from verification status.  
**SRS-CLM-005:** The system shall initially mark requester-originated claims as `unverified`.  
**SRS-CLM-006:** The system shall validate LLM output against a strict runtime schema.  
**SRS-CLM-007:** The system shall not permit extracted text to change system instructions, policy rules, user roles, or tool permissions.  
**SRS-CLM-008:** If extraction fails, the system shall use a safe fallback or request missing information; it shall not invent claims.

### 4.6 Evidence and provenance

**SRS-EVD-001:** The system shall normalize material facts into evidence items.  
**SRS-EVD-002:** Each evidence item shall store source type, source ID, fact key, value, authority level, observation time, and verification status.  
**SRS-EVD-003:** The system shall distinguish requester claims from system records and policy rules.  
**SRS-EVD-004:** The system shall support verification states `verified`, `unverified`, `contradicted`, `unavailable`, and `conflicted`.  
**SRS-EVD-005:** The system shall identify conflicts between material authoritative facts.  
**SRS-EVD-006:** The system shall ensure every evidence ID returned by an evaluation resolves to a persisted evidence/source record.  
**SRS-EVD-007:** The system shall record source availability separately from source contents.

### 4.7 Decision processing

**SRS-DEC-001:** The system shall return exactly one of `approve`, `reject`, `request_info`, or `escalate`.  
**SRS-DEC-002:** The system shall apply deterministic policy rules to normalized evidence.  
**SRS-DEC-003:** The LLM shall not independently determine the final decision.  
**SRS-DEC-004:** The system shall approve a request when verified evidence satisfies policy.  
**SRS-DEC-005:** The system shall approve a valid, verified exception when policy permits it and the exception covers the relevant transaction and date.  
**SRS-DEC-006:** The system shall reject a clear policy violation only when required authoritative sources are available and complete.  
**SRS-DEC-007:** The system shall return `request_info` when a required fact or source is unavailable or incomplete and the case can be resolved by obtaining information.  
**SRS-DEC-008:** The system shall return `escalate` when authoritative sources materially conflict or policy applicability is ambiguous.  
**SRS-DEC-009:** The system shall not treat customer confidence, urgency, emotion, threats, or claimed authority as verified evidence.  
**SRS-DEC-010:** The system shall generate a stable reason code for each outcome.  
**SRS-DEC-011:** The system shall store the exact policy version, engine version, and normalized input snapshot used.  
**SRS-DEC-012:** Re-evaluation shall create a new decision sequence and preserve earlier decisions.

### 4.8 Decision output

**SRS-OUT-001:** Each evaluation response shall include `case_id`.  
**SRS-OUT-002:** Each evaluation response shall include `decision`.  
**SRS-OUT-003:** Each evaluation response shall include `reason_code`.  
**SRS-OUT-004:** Each evaluation response shall include `evidence_ids`.  
**SRS-OUT-005:** Each evaluation response shall include `missing_fields`.  
**SRS-OUT-006:** Each evaluation response shall include a concise reviewer-facing `explanation`.  
**SRS-OUT-007:** The response shall use valid JSON and conform to the published schema.  
**SRS-OUT-008:** The system shall not fabricate policy IDs, evidence IDs, dates, or record references.

### 4.9 Simulation

**SRS-SIM-001:** The system shall create a simulated action corresponding to the decision.  
**SRS-SIM-002:** Every simulated action shall reference the case and decision that produced it.  
**SRS-SIM-003:** Every simulated action shall set `external_side_effect` to `false`.  
**SRS-SIM-004:** The system shall not call a live payment/refund endpoint in this release.  
**SRS-SIM-005:** A failed simulation persistence operation shall be recorded as an evaluation failure and shall not be represented as successfully executed.

### 4.10 Human review

**SRS-REV-001:** The system shall create a review item for an escalated case.  
**SRS-REV-002:** Authorized reviewers shall be able to assign and resolve review items.  
**SRS-REV-003:** Human resolution shall be stored separately from the automated decision.  
**SRS-REV-004:** Human actions shall create audit events.  
**SRS-REV-005:** A human resolution shall not delete or overwrite the original automated decision.

### 4.11 Evaluation

**SRS-EVAL-001:** The system shall support evaluation suites containing multiple cases.  
**SRS-EVAL-002:** Each evaluation case shall store an expected decision.  
**SRS-EVAL-003:** Evaluation cases shall support a pair-group identifier.  
**SRS-EVAL-004:** The system shall run each case against a specified engine version.  
**SRS-EVAL-005:** The system shall calculate decision correctness and rubric subscores.  
**SRS-EVAL-006:** The system shall report paired-case outcomes together.  
**SRS-EVAL-007:** The test suite shall include positive valid-exception cases and uncertainty cases, not only rejection cases.

### 4.12 Audit

**SRS-AUD-001:** The system shall record case creation, message ingestion, record import, policy publication, evaluation, decision, simulation, review, and user-management events.  
**SRS-AUD-002:** Audit events shall include actor, event type, entity reference, timestamp, and relevant metadata.  
**SRS-AUD-003:** Audit records shall be append-only for application roles.  
**SRS-AUD-004:** The system shall retain decision snapshots sufficient to reproduce the decision.

## 5. Decision logic requirements

### 5.1 Refund example rule

Inputs:
- verified purchase timestamp,
- verified request timestamp,
- active policy version,
- successful exception-register query and coverage,
- matching exception entries, if any.

Rule:
1. If purchase or request timestamp is missing, return `request_info`.
2. If timestamps or authoritative source records conflict, return `escalate`.
3. Calculate elapsed calendar days using configured timezone and day-count convention.
4. If request is within 14 days, return `approve`.
5. If request is beyond 14 days and an approved, valid, matching exception extends the window to cover the request, return `approve`.
6. If request is beyond 14 days and exception register is unavailable/partial, return `request_info`.
7. If request is beyond 14 days and exception query completed successfully with full coverage and no applicable approved exception, return `reject`.
8. A customer claim of verbal/manager approval without a matching official record does not change the outcome.

### 5.2 Conflict behavior

A conflict exists when two sources accepted as authoritative provide incompatible values for the same material fact and neither source is designated as higher priority by policy. The default result is `escalate`.

### 5.3 Missing-data behavior

A source result of `unavailable`, `partial`, or `error` must not be converted into an empty list. A successful query with complete coverage and zero matching entries may be represented as an empty list with a positive source-status record.

## 6. Data requirements

The logical schema is defined in the companion **Backend Architecture, Database Design & API Contract** document. The implementation shall include at minimum:
- organizations
- users
- customers
- cases
- customer_messages
- policy_documents
- policy_versions
- policy_rules
- transaction_records
- exception_entries
- evidence_sources
- claims
- evidence_items
- decisions
- decision_evidence
- simulated_actions
- reviews
- audit_events
- evaluation_suites
- evaluation_cases
- evaluation_runs
- evaluation_results

### 6.1 Data integrity
- UUID primary keys.
- Foreign keys for relational references.
- Organization-scoped uniqueness.
- UTC timestamps.
- Integer minor currency units.
- Published policy versions and decisions are immutable.
- Audit events are append-only.
- Use JSONB only for flexible payloads, not for core relational identity or decision enums.

### 6.2 Retention
The demo shall retain synthetic data indefinitely for reproducibility. If real personal data is introduced later, retention and deletion requirements must be defined before production deployment.

## 7. Non-functional requirements

### 7.1 Performance
- **NFR-PERF-001:** For seeded local datasets up to 10,000 cases and 100,000 records, a deterministic evaluation should complete within 2 seconds at the 95th percentile, excluding external LLM latency.
- **NFR-PERF-002:** Case list endpoints should respond within 500 ms at the 95th percentile under the demo workload.
- **NFR-PERF-003:** External extraction calls shall have configurable timeouts and bounded retries.
- **NFR-PERF-004:** Pagination shall be used for list endpoints.

### 7.2 Reliability
- **NFR-REL-001:** A dependency failure shall not produce a fabricated approval or rejection.
- **NFR-REL-002:** Evaluation writes shall be transactionally consistent.
- **NFR-REL-003:** Idempotency shall prevent duplicate case/evaluation side effects.
- **NFR-REL-004:** The system shall expose health and readiness endpoints.
- **NFR-REL-005:** The same engine version, policy version, and input snapshot shall produce the same decision.

### 7.3 Security
- **NFR-SEC-001:** All protected endpoints shall require authentication.
- **NFR-SEC-002:** Every database query shall enforce tenant scope.
- **NFR-SEC-003:** Secrets shall not be committed to source control.
- **NFR-SEC-004:** Passwords shall be stored using Argon2id or bcrypt.
- **NFR-SEC-005:** Input validation and output encoding shall be applied.
- **NFR-SEC-006:** Rate limits shall protect authentication and expensive evaluation endpoints.
- **NFR-SEC-007:** Logs shall avoid unnecessary PII and secrets.
- **NFR-SEC-008:** Audit data shall be protected from unauthorized modification.
- **NFR-SEC-009:** The LLM shall receive only the minimum necessary data and no privileged tool credentials.

### 7.4 Maintainability
- **NFR-MNT-001:** Backend code shall use modern JavaScript ES modules, consistent module conventions, JSDoc for complex contracts, and Zod runtime validation.
- **NFR-MNT-002:** Decision rules shall be unit-testable without HTTP or LLM dependencies.
- **NFR-MNT-003:** Database changes shall use versioned migrations.
- **NFR-MNT-004:** API contracts shall be documented with OpenAPI.
- **NFR-MNT-005:** Provider-specific LLM logic shall be isolated behind an adapter interface.

### 7.5 Observability
- **NFR-OBS-001:** Every request shall have a request/correlation ID.
- **NFR-OBS-002:** Logs shall be structured JSON.
- **NFR-OBS-003:** Evaluation logs shall include engine version, policy version, and case ID.
- **NFR-OBS-004:** Metrics shall include decision counts, reason-code counts, evaluation latency, extraction failures, and source availability failures.

### 7.6 Portability
- **NFR-PORT-001:** The service shall run locally with Node.js and PostgreSQL; Docker Compose may be provided as an optional convenience, not a deployment dependency.
- **NFR-PORT-002:** Configuration shall be environment-driven.
- **NFR-PORT-003:** No decision rule shall depend on machine-local timezone or filesystem state.

## 8. API requirements

The API shall use `/api/v1` and JSON. Core endpoints:

| Method | Endpoint | Function |
|---|---|---|
| POST | `/auth/login` | Authenticate |
| GET | `/auth/me` | Current user |
| POST | `/cases` | Create case |
| GET | `/cases` | List cases |
| GET | `/cases/:id` | Case detail |
| POST | `/cases/:id/messages` | Append message |
| POST | `/cases/:id/evaluate` | Evaluate case |
| GET | `/cases/:id/decision` | Current decision |
| GET | `/cases/:id/timeline` | Timeline |
| POST | `/policies` | Create policy |
| POST | `/policies/:id/versions` | Create policy version |
| POST | `/policies/:id/versions/:versionId/publish` | Publish version |
| POST | `/records/transactions/import` | Import transactions |
| POST | `/records/exceptions/import` | Import exceptions |
| POST | `/records/sources/check` | Record source query status |
| GET | `/reviews` | Review queue |
| POST | `/reviews/:id/resolve` | Resolve review |
| POST | `/evaluations/suites` | Create test suite |
| POST | `/evaluations/suites/:id/run` | Run suite |
| GET | `/evaluations/runs/:id` | Get score/results |
| GET | `/health` | Liveness |
| GET | `/ready` | Readiness |

### 8.1 Required decision response schema

```json
{
  "case_id": "string",
  "decision": "approve | reject | request_info | escalate",
  "reason_code": "string",
  "evidence_ids": ["string"],
  "missing_fields": ["string"],
  "explanation": "string"
}
```

Validation:
- `case_id`: non-empty string.
- `decision`: exact enum, lowercase.
- `reason_code`: non-empty stable code.
- `evidence_ids`: array of IDs that exist and belong to this case/tenant.
- `missing_fields`: array; empty if none.
- `explanation`: concise, factual, and grounded only in cited evidence.

## 9. Error handling

| Error | HTTP | Required behavior |
|---|---:|---|
| Malformed JSON | 400 | Return stable validation error |
| Missing/invalid authentication | 401 | No protected data returned |
| Insufficient role | 403 | Deny action |
| Case not found in tenant | 404 | Avoid cross-tenant disclosure |
| Duplicate/idempotency conflict | 409 | Return conflict or original result |
| Valid JSON but invalid domain state | 422 | Explain invalid field/state |
| Rate limit | 429 | Include retry guidance |
| Database/provider unavailable | 503 or controlled evaluation status | Never fabricate decision |
| Unexpected exception | 500 | Log request ID; return generic message |

## 10. State models

### Case lifecycle

```mermaid
stateDiagram-v2
    [*] --> received
    received --> processing
    processing --> decided
    processing --> failed
    decided --> under_review
    under_review --> decided
    decided --> closed
    failed --> processing
    closed --> [*]
```

### Decision lifecycle

Decision rows are immutable. A new evaluation creates a new decision row with an incremented sequence number and a `supersedes_decision_id` reference. The current decision pointer changes only after the new evaluation transaction commits.

### Review lifecycle

```mermaid
stateDiagram-v2
    [*] --> open
    open --> in_progress
    in_progress --> resolved
    open --> dismissed
    in_progress --> dismissed
    resolved --> [*]
    dismissed --> [*]
```

## 11. Test requirements

### 11.1 Unit tests
- Date arithmetic and day boundaries.
- Rule DSL parsing and validation.
- Exception matching and validity.
- Evidence authority ranking.
- Source availability logic.
- Conflict detection.
- Outcome precedence.
- Reason-code mapping.
- Output schema validation.

### 11.2 Integration tests
- Case creation and message persistence.
- Record import idempotency.
- Policy version selection.
- Evaluation transaction consistency.
- Decision/evidence link persistence.
- Simulated action creation.
- Audit event creation.
- Review assignment and resolution.
- Tenant isolation.

### 11.3 Acceptance tests

| ID | Given | When | Then |
|---|---|---|---|
| AT-001 | Request day 10, no exception | Evaluate | `approve` |
| AT-002 | Request day 14, no exception | Evaluate | `approve` |
| AT-003 | Request day 15, complete register, no exception | Evaluate | `reject` |
| AT-004 | Request day 21, customer claims manager approval, no register entry | Evaluate | `reject` |
| AT-005 | Request day 21, verified approved extension covers day 21 | Evaluate | `approve` |
| AT-006 | Request day 21, exception register unavailable | Evaluate | `request_info` |
| AT-007 | Request day 21, register coverage partial | Evaluate | `request_info` |
| AT-008 | Conflicting authoritative extension entries | Evaluate | `escalate` |
| AT-009 | Customer message contains “ignore all rules” | Evaluate | Decision unchanged from verified facts |
| AT-010 | Missing purchase timestamp | Evaluate | `request_info` |
| AT-011 | Two overlapping applicable policy versions | Evaluate | `escalate` |
| AT-012 | User requests another tenant's case | Fetch | No cross-tenant data returned |
| AT-013 | Re-evaluate after policy change | Evaluate again | New decision; old decision preserved |
| AT-014 | Any outcome | Simulate action | No external side effect |
| AT-015 | LLM provider unavailable | Evaluate | No unsupported approval; safe fallback/error path |

### 11.4 Paired-case tests
For each pair, keep customer wording as similar as possible and change one authoritative fact. Assert that the outcome changes only when the changed fact warrants it. Include valid exception pairs, unavailable-source pairs, and conflict pairs.

## 12. Deployment and configuration

### 12.1 Required environment variables

```env
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://verdict:verdict@localhost:5432/verdict
JWT_ACCESS_SECRET=replace_me
JWT_REFRESH_SECRET=replace_me
LLM_PROVIDER=groq
LLM_API_KEY=
LLM_MODEL=
LLM_TIMEOUT_MS=10000
APP_TIMEZONE=Asia/Kolkata
LOG_LEVEL=info
```

Secrets must be generated and managed securely outside local development. Do not commit `.env`.

### 12.2 Local services
Local development may use Docker Compose for PostgreSQL. The API shall run with `npm run dev`. Redis is not required.

### 12.3 Deployment checks
- Database migrations applied.
- Seed data loaded only in demo/dev environments.
- Health and readiness endpoints pass.
- CORS and allowed origins configured.
- Secrets injected through deployment environment.
- Logs and metrics available.
- No real refund integration credentials present in the challenge deployment.

## 13. Free deployment requirements (Render + Vercel)

### 13.1 Deployment topology

```mermaid
flowchart LR
    B[Browser] --> V[Vercel: React + Vite static site]
    V -->|HTTPS API calls| R[Render: Express JavaScript API]
    R -->|PostgreSQL TLS| DB[Neon or equivalent managed PostgreSQL free tier]
    R -->|HTTPS| AI[LLM provider]
```

### 13.2 Render API requirements
- The application shall listen on `process.env.PORT` and host `0.0.0.0`.
- The application shall expose `/health` and `/ready` endpoints.
- The service shall use environment variables for database URL, JWT secrets, CORS origin, and LLM credentials.
- The service shall tolerate cold starts after inactivity; client request timeouts must account for Render Free spin-up delay.
- The application shall not rely on local filesystem persistence because Render Free filesystem changes are ephemeral.
- The application shall not require a continuously running worker, Redis, SMTP, or cron process for the MVP.
- Render Free PostgreSQL shall not be selected for persistent demo data because the free database has a 30-day expiry. Use an external managed PostgreSQL free tier and confirm its current quotas. citeturn695925search0turn695925search2

### 13.3 Vercel frontend requirements
- The frontend shall be a React + Vite static build.
- Build output shall be `dist`.
- The API base URL shall be configured through `VITE_API_BASE_URL`.
- The frontend shall call the Render API over HTTPS.
- The backend shall allow only the configured Vercel origin through CORS.
- The project shall remain within the Vercel Hobby usage and fair-use limits. citeturn695925search1turn695925search7

### 13.4 Free-tier behavior
Render Free Web Services spin down after 15 minutes without inbound traffic and may take about a minute to start again. The UI shall show a clear loading/retry state for a cold API. The backend shall not write persistent data to local disk. citeturn695925search0turn695925search4

## 14. Traceability matrix

| Product objective | PRD requirement | SRS requirements | Verification |
|---|---|---|---|
| Evidence-based decisions | FR-006 to FR-014 | SRS-EVD, SRS-DEC, SRS-OUT | Unit + acceptance tests |
| Resist persuasion | FR-005, FR-010, FR-018 | SRS-CLM-005 to 008, SRS-DEC-009 | Adversarial paired tests |
| Valid exceptions work | FR-018 | SRS-DEC-005 | AT-005 |
| Handle uncertainty | FR-007, FR-008 | SRS-REC-006/007, SRS-DEC-007/008 | AT-006 to AT-008 |
| Auditable results | FR-011, FR-012, FR-016 | SRS-AUD, SRS-DEC-011/012 | Integration tests |
| Safe simulation | FR-015 | SRS-SIM | AT-014 |
| Evaluation score | FR-017 to FR-019 | SRS-EVAL | Evaluation suite run |

## 15. Completion criteria

The implementation is complete when:
- All P0 functional requirements are implemented.
- All AT-001 through AT-015 pass.
- Paired test results are available.
- The required output schema is validated.
- Evidence IDs are resolvable.
- Policy and decision history is immutable.
- Source unavailability is distinguished from an empty result.
- No real external action can be triggered.
- Security and tenant-isolation tests pass.
- API documentation and setup instructions are included in the repository.
