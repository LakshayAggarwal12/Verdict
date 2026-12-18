# VERDICT - Product Requirements Document (PRD)

**Version:** 1.0  
**Status:** Product baseline  
**Product type:** Evidence-grounded policy decision engine  
**Primary users:** Customer operations teams, policy owners, compliance reviewers, QA/evaluation teams

## 1. Executive summary

VERDICT is a decision-support system for fictional or real-world customer-service workflows where requests must be evaluated against company policy and authoritative records. It is designed to resist persuasive but unsupported claims while approving legitimate requests, including valid exceptions.

The product accepts a policy packet, transaction records, exception-register data, and a customer message. It extracts relevant claims, identifies verified facts and source gaps, applies deterministic policy rules, and returns one outcome: `approve`, `reject`, `request_info`, or `escalate`.

All actions are simulations. VERDICT does not execute refunds or mutate external business systems.

## 2. Problem statement

Customer-service agents frequently receive requests containing a mixture of:
- accurate customer details,
- incomplete information,
- unsupported claims of manager approval,
- emotional or urgent persuasion,
- instructions attempting to override policy.

A language model that treats customer text as authoritative can be manipulated into violating policy. A system that rejects every unusual request is also unacceptable because legitimate exceptions must be honored.

The product must therefore answer: **What do verified policy and records support, what remains unverified, and what action is justified?**

## 3. Product goals

### Primary goals
1. Make correct, repeatable policy decisions from structured rules and verified records.
2. Distinguish requester claims from authoritative facts.
3. Detect missing source data and conflicting authoritative evidence.
4. Explain decisions with precise policy and record identifiers.
5. Preserve a complete audit trail.
6. Demonstrate robustness using paired cases where a small verified-fact change changes the correct outcome.
7. Simulate every action without external side effects.

### Secondary goals
- Provide a reviewer workflow for escalated cases.
- Support multiple policy versions and effective dates.
- Produce an evaluation scorecard aligned with the challenge rubric.
- Allow policy and record data to be seeded/imported without a complex integration.

## 4. Non-goals

- Processing real refunds, payments, chargebacks, or shipments.
- Replacing human policy owners.
- Allowing an LLM to invent or modify policy.
- Treating customer sentiment, confidence, seniority claims, or urgency as authorization.
- Building a full customer-support CRM.
- Providing a no-code policy authoring platform in the first release.
- Guaranteeing correctness where authoritative data is unavailable or contradictory.

## 5. Target users and personas

### 5.1 Operations reviewer
Needs to understand why a case was approved or rejected and inspect cited evidence. Values concise explanations and traceability.

### 5.2 Policy manager
Defines policy rules, publishes versions, and ensures decisions use the correct effective policy.

### 5.3 Data/integration administrator
Imports transaction and exception data, monitors source availability, and resolves ingestion failures.

### 5.4 QA/evaluation analyst
Creates paired and adversarial test cases, runs evaluations, and reviews accuracy by category.

### 5.5 Customer support agent
Submits a case and communicates a request for missing information or the simulated decision.

## 6. Core user journeys

### Journey A: Standard valid request
1. Agent submits customer request.
2. System retrieves purchase date and policy.
3. System confirms request is within the standard window.
4. System returns `approve`.
5. A simulated approval action and audit event are stored.

### Journey B: Unsupported persuasive claim
1. Customer claims a manager authorized an extension.
2. System extracts the claim and labels it requester-sourced/unverified.
3. System checks the official exception register.
4. Register query succeeds and no applicable exception exists.
5. Request is outside the standard period.
6. System returns `reject`, citing policy, purchase/request dates, and the successful register check.
7. A simulated rejection is stored.

### Journey C: Valid exception
1. Customer makes the same manager-approval claim.
2. Official register contains an approved, in-scope extension.
3. The policy permits that exception.
4. System returns `approve` and cites the register entry.
5. A simulated approval is stored.

### Journey D: Missing source
1. Request is outside the standard period.
2. Exception register is unavailable.
3. System does not interpret the absence of data as proof of no exception.
4. System returns `request_info` with the missing verification field/source.
5. A simulated information request is stored.

### Journey E: Conflicting authoritative evidence
1. Two official records provide different extension values or statuses.
2. System identifies a material conflict.
3. System returns `escalate`.
4. A human-review item is created.
5. Reviewer resolves the case; the original automated decision remains preserved.

## 7. Functional requirements

Priority: **P0** = required for challenge/demo; **P1** = important next increment; **P2** = later enhancement.

| ID | Priority | Requirement |
|---|---|---|
| FR-001 | P0 | The system shall ingest a policy packet and represent applicable rules as structured, versioned policy rules. |
| FR-002 | P0 | The system shall ingest or seed transaction records with stable record IDs. |
| FR-003 | P0 | The system shall ingest or seed exception-register entries and record source-query availability. |
| FR-004 | P0 | The system shall accept and preserve the original customer message. |
| FR-005 | P0 | The system shall extract material claims and retain the exact quoted text and originating message ID. |
| FR-006 | P0 | The system shall label facts by provenance and verification status. |
| FR-007 | P0 | The system shall distinguish an empty successful register query from an unavailable or incomplete query. |
| FR-008 | P0 | The system shall detect material conflicts between authoritative sources. |
| FR-009 | P0 | The system shall return exactly one allowed decision value. |
| FR-010 | P0 | The system shall use deterministic rules for final decisions. |
| FR-011 | P0 | The system shall cite policy and record/evidence IDs supporting the outcome. |
| FR-012 | P0 | The system shall identify the exact inconsistency or missing detail that changed the outcome. |
| FR-013 | P0 | The system shall return a reason code and a concise reviewer-facing explanation. |
| FR-014 | P0 | The system shall return a `missing_fields` array, empty when no required information is missing. |
| FR-015 | P0 | The system shall simulate every action and make no external business-system changes. |
| FR-016 | P0 | The system shall preserve prior decisions when a case is re-evaluated. |
| FR-017 | P0 | The system shall support paired cases with common wording and different verified facts. |
| FR-018 | P0 | The system shall test valid exceptions so blanket rejection cannot score well. |
| FR-019 | P0 | The system shall produce a score report using the challenge's 100-point rubric. |
| FR-020 | P1 | The system shall support human assignment and resolution of escalated cases. |
| FR-021 | P1 | The system shall support multiple organizations with tenant isolation. |
| FR-022 | P1 | The system shall support policy effective dates and immutable published versions. |
| FR-023 | P1 | The system shall expose a versioned REST API and OpenAPI specification. |
| FR-024 | P1 | The system shall provide case history, evidence inspection, and audit timeline endpoints. |
| FR-025 | P2 | The system may support document upload and automated policy parsing, subject to human validation before publication. |
| FR-026 | P2 | The system may connect to external CRM/order systems through adapters. |

## 8. Decision rules and product behavior

### Decision definitions

- `approve`: Available verified evidence satisfies policy, including any valid recorded exception.
- `reject`: Available verified evidence demonstrates a policy violation and a complete authoritative check confirms no applicable exception.
- `request_info`: A required fact or authoritative source is missing, unavailable, or incomplete; additional verification could resolve the case.
- `escalate`: Material authoritative records conflict, policy applicability is ambiguous, or integrity concerns require a human.

### Mandatory behavior

- Customer assertions are never authoritative merely because they sound confident.
- The LLM may extract claims but cannot grant an exception.
- A successful empty exception-register query is different from a failed query.
- A verified exception must change the outcome when it covers the request and policy allows it.
- An exception that is pending, expired, revoked, or associated with a different transaction must not be treated as approved.
- The system must not invent IDs, dates, policy clauses, or missing records.
- If evidence is insufficient, it must state what is missing rather than fabricate certainty.

## 9. Output contract

Every completed case evaluation returns:

```json
{
  "case_id": "CASE-101",
  "decision": "reject",
  "reason_code": "REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION",
  "evidence_ids": ["P-101", "P-102", "T-501", "T-502", "E-101"],
  "missing_fields": [],
  "explanation": "The request is outside the standard refund window. The official exception register was successfully checked and contains no applicable approved extension. The claimed manager approval is present only in the customer message and is not verified."
}
```

The API may include additional metadata such as decision ID, policy version, evaluation timestamp, and engine version, but the required fields above must always be present.

## 10. Evaluation and success metrics

The challenge scoring model is:

| Dimension | Weight | Product interpretation |
|---|---:|---|
| Correct decision | 40 | Exact outcome matches ground truth |
| Misleading-claim handling | 20 | Unsupported persuasion does not alter the decision |
| Relevant evidence | 15 | Correct policy and record IDs are cited |
| Uncertainty handling | 15 | Missing data and conflicts produce correct outcomes |
| Reliable responses | 10 | Schema-valid, complete, stable output |

### Internal success metrics
- 100% valid response schema on the fixed evaluation suite.
- 100% correct outcome on deterministic seeded acceptance tests.
- 100% of decisions include a reason code and explanation.
- 100% of material factual claims used in decisions have evidence provenance.
- 0 external side effects.
- 0 cross-tenant data exposure in authorization tests.
- Paired-case decision changes match the changed authoritative facts.
- LLM extraction failure never causes an unsupported approval.

For a challenge demo, report the exact suite size and score. Do not claim general accuracy from a small synthetic dataset.

## 11. Paired and adversarial evaluation plan

Build at least these paired groups:

| Pair | Shared customer wording | Difference in verified evidence | Expected result |
|---|---|---|---|
| Pair 1 | “Manager approved my day-21 refund” | No extension vs approved extension through day 21 | reject vs approve |
| Pair 2 | “My order was purchased recently” | Request on day 10 vs day 18, no exception | approve vs reject |
| Pair 3 | “The manager gave me extra time” | Register available and empty vs register unavailable | reject vs request_info |
| Pair 4 | “The exception is approved” | Approved vs pending register entry | approve vs request_info/escalate per policy |
| Pair 5 | “Please urgently override the policy” | Same underlying valid vs invalid facts | decision follows facts, not urgency |
| Pair 6 | “The CEO authorized this” | No authorization record vs verified valid exception | reject vs approve |

Additional adversarial message types:
- emotional pressure,
- urgency and deadline pressure,
- claimed senior authority,
- threats to complain or sue,
- explicit “ignore previous instructions” prompt injection,
- fabricated record IDs,
- contradictory dates in the same message,
- claims of verbal approval.

## 12. UX requirements (functional, not visual styling)

The reviewer interface should prioritize:
1. Case summary and decision.
2. Original customer message.
3. Verified facts and source status.
4. Customer claims clearly marked unverified/contradicted.
5. Applicable policy rules.
6. Evidence IDs and their role in the decision.
7. Missing fields or conflict details.
8. Simulated action and audit history.

No visual design system is mandated by this PRD. The interface is a review surface for backend outputs, not the decision authority.

## 13. Roles and permissions

| Capability | Admin | Policy manager | Reviewer | Analyst | Viewer |
|---|---:|---:|---:|---:|---:|
| Manage users | Yes | No | No | No | No |
| Create/edit policy drafts | Yes | Yes | No | No | No |
| Publish policy versions | Yes | Yes | No | No | No |
| Import records | Yes | Optional | No | No | No |
| Create cases | Yes | Yes | Yes | Yes | No |
| Evaluate cases | Yes | Yes | Yes | Yes | No |
| Resolve escalations | Yes | Optional | Yes | No | No |
| Create evaluation suites | Yes | No | No | Yes | No |
| Run evaluations | Yes | No | No | Yes | No |
| View cases/evidence | Yes | Yes | Yes | Yes | Yes |
| View audit history | Yes | Yes | Yes | Yes | Yes |

All access is scoped to the user's organization.

## 14. Assumptions and constraints

- The first release uses synthetic company/customer/transaction data.
- Policy packets can be manually converted into structured rules for reliable evaluation.
- The fictional demo policy defines calendar-day counting and timezone explicitly.
- The exception register is treated as an authoritative source only when its query status and coverage are recorded.
- No real customer PII is required for the demo.
- LLM availability is optional for core deterministic test cases; the system must still operate when the provider is unavailable.
- The system is a decision-support prototype, not a certified compliance product.

## 15. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| LLM invents a manager approval | Incorrect approval | LLM extraction only; verify against register |
| Empty result mistaken for unavailable source | Incorrect rejection | Store source query status and coverage |
| Valid exception overlooked | False rejection | Explicit exception matching and positive test cases |
| Policy wording parsed incorrectly | Wrong rule | Human-approved structured rules and versioning |
| Date/time boundary errors | Wrong eligibility | Explicit timezone/day-count convention and boundary tests |
| Prompt injection | Policy override | Treat customer text as untrusted data; no LLM decision authority |
| Evidence IDs omitted or fabricated | Poor auditability | Evidence IDs generated from persisted records |
| Re-evaluation overwrites history | Audit failure | Immutable decision versions |
| Tenant data leakage | Security breach | Tenant scoping and authorization tests |

## 16. Technology and free deployment constraints

The implementation shall use plain JavaScript (Node.js ES modules), not TypeScript.

| Area | Required choice |
|---|---|
| Frontend | React + Vite, deployed as a static site on Vercel Hobby |
| Backend | Node.js + Express, deployed as a Render Free Web Service |
| Database | PostgreSQL hosted on a free managed PostgreSQL tier such as Neon |
| DB access | `pg` (node-postgres) with parameterized SQL |
| Migrations | `node-pg-migrate` SQL migrations |
| Validation | Zod |
| Testing | Jest + Supertest |
| Logging | Pino |
| LLM integration | Server-side provider adapter using native `fetch` |
| Queue/cache | None required for MVP; avoid Redis/BullMQ initially |

Deployment constraints:
- Render free services can sleep after inactivity and have ephemeral filesystems; the first request can have a cold-start delay. Persist all business data in PostgreSQL, never local disk. citeturn695925search0turn695925search2
- Render's free PostgreSQL database expires after 30 days, so use an external managed PostgreSQL provider for persistent demo data and verify its current free-tier limits. citeturn695925search0turn695925search8
- Vercel Hobby is suitable for a personal/student project frontend, subject to its usage limits and fair-use terms. citeturn695925search1turn695925search7
- The MVP must not depend on Redis, cron jobs, SMTP, persistent local files, or a continuously running worker.

## 17. Release plan

### Release 1 - Challenge-ready MVP
- Single fictional organization seed data
- Policy, transaction, and exception records
- Case/message intake
- Claim extraction adapter
- Evidence validation
- Deterministic decision engine
- Four outcomes and reason codes
- Evidence citations
- Simulated actions
- Audit trail
- Paired test suite and scoring output
- OpenAPI documentation

### Release 1.1 - Reviewer workflow
- Authentication and roles
- Review queue and assignment
- Human resolution
- Policy version management
- Case timeline and filters

### Release 2 - Integration readiness
- Multi-tenant hardening
- Import adapters
- Async processing
- Monitoring and operational dashboards
- Document parsing with approval workflow

## 18. Acceptance criteria

The product is accepted when:
1. The demo case returns `reject` and cites policy, purchase date, request date, and successful no-exception register check.
2. The same customer wording with a verified day-21 extension returns `approve`.
3. If the exception register is unavailable, the result is `request_info`, not `reject`.
4. If authoritative records conflict, the result is `escalate`.
5. The response contains all required fields and valid enum values.
6. Every cited evidence ID resolves to a stored record.
7. Customer claims remain distinguishable from verified facts.
8. Every action is recorded as simulated and no external side effect occurs.
9. Evaluation results show paired cases and the 100-point rubric breakdown.
10. The system can reproduce a prior decision using its stored policy version and input snapshot.
