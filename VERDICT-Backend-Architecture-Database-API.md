# VERDICT - Backend Architecture, Database Design & API Contract

**Product:** VERDICT  
**Document:** Technical Architecture and Data Design  
**Version:** 1.0  
**Status:** Implementation baseline

## 1. Purpose

VERDICT is an evidence-grounded policy decision engine. It evaluates a customer request against company policy, transaction records, and verified exception records. It returns exactly one outcome:

- `approve`
- `reject`
- `request_info`
- `escalate`

The system must distinguish verified facts from requester-supplied claims, preserve evidence provenance, explain the decisive rule, and simulate actions rather than executing real refunds or account changes.

This document defines the backend architecture, relational data model, database constraints, relationships, API contracts, decision flow, and operational requirements.

## 2. Core engineering principles

1. **Evidence outranks persuasion.** A customer message is untrusted input. It cannot override policy or verified records.
2. **Deterministic final decisions.** An LLM may extract claims or classify text, but it must not independently choose the final outcome.
3. **Provenance is mandatory.** Every material fact used in a decision must point to a source record and a verification status.
4. **Missing is not false.** An unavailable register must not be interpreted as proof that no exception exists.
5. **Conflict is not absence.** Conflicting authoritative records normally require escalation.
6. **Immutable decision history.** A completed evaluation and its evidence snapshot must remain auditable.
7. **Simulation only.** No payment gateway, refund, shipment, or account mutation is performed by this challenge implementation.
8. **Fail closed on unsafe ambiguity, not on every request.** Valid, verified exceptions must be approved when policy permits them.

## 3. Recommended technology

| Layer | Recommendation | Reason |
|---|---|---|
| Runtime | Node.js 22 LTS | JavaScript backend ecosystem |
| API | Express.js | Simple REST API and middleware ecosystem |
| Language | JavaScript (Node.js, ES modules) | Matches the requested stack; use JSDoc and runtime validation for safer contracts |
| Database | PostgreSQL 16+ | Relational integrity, joins, auditability, constraints |
| Database access / migrations | `pg` (node-postgres) + `node-pg-migrate` | Lightweight SQL-first access; avoids generated ORM client/build complexity |
| Validation | Zod | Runtime validation of requests and model outputs |
| Background work | In-process jobs for MVP; no Redis required | Keep evaluation synchronous for small challenge datasets; add a paid/available queue later if needed |
| LLM integration | Provider adapter for Gemini/Groq/OpenAI-compatible APIs | Swap provider without changing decision engine |
| Testing | Jest + Supertest | Unit, integration, and API tests in plain JavaScript |
| API documentation | OpenAPI 3.1 | Contract-first API documentation |
| Logging | Pino | Structured logs |
| Deployment | Render Web Service + Vercel; Docker optional for local development | Fits the requested free deployment workflow |

PostgreSQL is recommended over MongoDB for the core system because cases, policy versions, evidence, decisions, and audit events have explicit relationships and integrity requirements. JSONB can still store flexible extracted payloads.

## 4. System boundaries

### In scope

- Organizations and users
- Customer/case intake
- Policy documents and versioned policy rules
- Transaction records
- Exception register entries
- Customer message storage
- Claim and fact extraction
- Evidence validation and provenance
- Deterministic policy evaluation
- Decision and reason codes
- Reviewer notes and human-review resolution
- Simulated actions
- Audit trail
- Paired/adversarial test cases and evaluation runs
- API and basic reviewer-facing data endpoints

### Out of scope for the initial release

- Actual money movement or refund execution
- Direct integrations with live commerce/payment systems
- Autonomous approval of policy changes
- LLM-generated legal or regulatory advice
- Training a custom foundation model
- Complex visual workflow builder
- Customer identity verification beyond supplied trusted records

## 5. High-level architecture

```mermaid
flowchart TD
    A[Client / Reviewer UI] --> B[Express API]
    B --> C[Authentication & Authorization]
    C --> D[Case Intake Service]
    D --> E[(PostgreSQL)]
    D --> F[Evidence Retrieval Service]
    F --> E
    D --> G[Claim Extraction Adapter]
    G --> H[LLM Provider]
    G --> I[Claim Normalizer]
    I --> E
    E --> J[Evidence Validator]
    J --> K[Deterministic Policy Engine]
    K --> L[Decision Result]
    L --> E
    L --> M[Simulation Service]
    M --> E
    E --> N[Audit Service]
    O[Evaluation Runner] --> K
    O --> E
```

### Backend modules

- `auth`: authentication, roles, tenant scoping
- `cases`: case intake and lifecycle
- `policies`: policy documents, versions, rules
- `records`: transactions and exception register
- `messages`: customer messages
- `extraction`: claim/fact extraction adapter and normalization
- `evidence`: source resolution, verification, conflict detection
- `decision`: deterministic policy engine
- `simulation`: simulated action records
- `reviews`: human review and resolution
- `evaluations`: paired test suites and scoring
- `audit`: append-only audit events
- `shared`: enums, error types, validation, utilities

## 6. Data model overview

Use UUID primary keys. Store timestamps in UTC (`timestamptz`). Store monetary values as integer minor units plus ISO currency code, never floating-point values. All tenant-owned rows include `organization_id`.

### Entity relationship diagram

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : has
    ORGANIZATION ||--o{ CUSTOMER : has
    ORGANIZATION ||--o{ CASE : owns
    ORGANIZATION ||--o{ POLICY_DOCUMENT : owns
    ORGANIZATION ||--o{ TRANSACTION_RECORD : owns
    ORGANIZATION ||--o{ EXCEPTION_ENTRY : owns

    CUSTOMER ||--o{ CASE : submits
    CASE ||--o{ CUSTOMER_MESSAGE : contains
    CASE ||--o{ CLAIM : extracts
    CASE ||--o{ EVIDENCE_ITEM : references
    CASE ||--o{ DECISION : evaluated_as
    CASE ||--o{ REVIEW : may_require
    CASE ||--o{ SIMULATED_ACTION : simulates

    POLICY_DOCUMENT ||--o{ POLICY_VERSION : versions
    POLICY_VERSION ||--o{ POLICY_RULE : contains
    POLICY_RULE ||--o{ DECISION_EVIDENCE : supports

    TRANSACTION_RECORD ||--o{ EVIDENCE_ITEM : source_for
    EXCEPTION_ENTRY ||--o{ EVIDENCE_ITEM : source_for
    CUSTOMER_MESSAGE ||--o{ CLAIM : source_for
    CLAIM ||--o{ EVIDENCE_ITEM : evaluated_as

    DECISION ||--o{ DECISION_EVIDENCE : cites
    EVIDENCE_ITEM ||--o{ DECISION_EVIDENCE : cited_by
    USER ||--o{ REVIEW : performs
    USER ||--o{ AUDIT_EVENT : creates
    CASE ||--o{ AUDIT_EVENT : records
    EVALUATION_SUITE ||--o{ EVALUATION_CASE : contains
    CASE ||--o{ EVALUATION_CASE : tested_as
    EVALUATION_SUITE ||--o{ EVALUATION_RUN : runs
    EVALUATION_RUN ||--o{ EVALUATION_RESULT : produces
    EVALUATION_CASE ||--o{ EVALUATION_RESULT : scored
```

## 7. Database tables and fields

The following is the canonical logical schema. Implement these tables using PostgreSQL SQL migrations managed by `node-pg-migrate`. Use `pg` parameterized queries from JavaScript services. `created_at` and `updated_at` are assumed where appropriate.

### 7.1 `organizations`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Organization ID |
| name | VARCHAR(160) | NOT NULL | Company name |
| slug | VARCHAR(100) | UNIQUE, NOT NULL | URL-safe identifier |
| status | ENUM | NOT NULL, default `active` | `active`, `suspended` |
| settings | JSONB | NOT NULL, default `{}` | Tenant configuration |
| created_at | TIMESTAMPTZ | NOT NULL | Creation time |
| updated_at | TIMESTAMPTZ | NOT NULL | Last update |

### 7.2 `users`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | User ID |
| organization_id | UUID | FK organizations, NOT NULL | Tenant |
| name | VARCHAR(160) | NOT NULL | Display name |
| email | CITEXT | NOT NULL | Login email |
| password_hash | TEXT | nullable for SSO | Hashed password |
| role | ENUM | NOT NULL | `admin`, `policy_manager`, `reviewer`, `analyst`, `viewer` |
| status | ENUM | NOT NULL, default `active` | `active`, `disabled` |
| last_login_at | TIMESTAMPTZ | nullable | Last login |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL | Timestamps |

Unique constraint: `(organization_id, email)`.

### 7.3 `customers`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Internal customer ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| external_customer_ref | VARCHAR(120) | nullable | Source-system customer reference |
| display_name | VARCHAR(160) | nullable | Customer display name |
| email | CITEXT | nullable | Contact email |
| metadata | JSONB | default `{}` | Non-sensitive extra attributes |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL | Timestamps |

Unique partial constraint: `(organization_id, external_customer_ref)` when non-null.

### 7.4 `cases`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Internal case ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_number | VARCHAR(40) | NOT NULL | Human-readable case reference |
| customer_id | UUID | FK customers, nullable | Customer |
| case_type | VARCHAR(80) | NOT NULL | e.g. `refund_request` |
| subject | VARCHAR(240) | nullable | Short summary |
| status | ENUM | NOT NULL | `received`, `processing`, `decided`, `under_review`, `closed`, `failed` |
| source_channel | ENUM | NOT NULL | `web`, `email`, `api`, `manual`, `test` |
| received_at | TIMESTAMPTZ | NOT NULL | Intake time |
| closed_at | TIMESTAMPTZ | nullable | Closure time |
| external_reference | VARCHAR(120) | nullable | External ticket/order reference |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL | Timestamps |

Unique constraint: `(organization_id, case_number)`.

### 7.5 `customer_messages`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Message ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Parent case |
| sender_type | ENUM | NOT NULL | `customer`, `agent`, `system` |
| body | TEXT | NOT NULL | Original message |
| received_at | TIMESTAMPTZ | NOT NULL | Message timestamp |
| content_hash | CHAR(64) | NOT NULL | SHA-256 integrity fingerprint |
| metadata | JSONB | default `{}` | Channel metadata |

Original message text is immutable after ingestion. Corrections should be stored as a new message or an explicit amendment event.

### 7.6 `policy_documents`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Policy document ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| policy_code | VARCHAR(80) | NOT NULL | e.g. `REFUND_POLICY` |
| title | VARCHAR(200) | NOT NULL | Policy title |
| description | TEXT | nullable | Purpose |
| status | ENUM | NOT NULL | `draft`, `active`, `archived` |
| created_by | UUID | FK users | Creator |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL | Timestamps |

Unique constraint: `(organization_id, policy_code)`.

### 7.7 `policy_versions`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Version ID |
| policy_document_id | UUID | FK, NOT NULL | Parent policy |
| version_number | INTEGER | NOT NULL | Monotonic version |
| effective_from | TIMESTAMPTZ | NOT NULL | Start of validity |
| effective_to | TIMESTAMPTZ | nullable | End of validity |
| status | ENUM | NOT NULL | `draft`, `published`, `superseded` |
| source_text | TEXT | NOT NULL | Human-readable policy text |
| published_by | UUID | FK users, nullable | Publisher |
| published_at | TIMESTAMPTZ | nullable | Publication time |
| created_at | TIMESTAMPTZ | NOT NULL | Creation time |

Unique constraint: `(policy_document_id, version_number)`. Prevent overlapping published effective periods for the same policy unless explicitly supported.

### 7.8 `policy_rules`

Rules must be structured and deterministic. Avoid storing executable JavaScript or arbitrary SQL in the database.

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Rule ID |
| policy_version_id | UUID | FK, NOT NULL | Policy version |
| rule_code | VARCHAR(100) | NOT NULL | e.g. `REFUND_WINDOW_14_DAYS` |
| title | VARCHAR(200) | NOT NULL | Rule title |
| description | TEXT | NOT NULL | Human-readable rule |
| rule_type | ENUM | NOT NULL | `eligibility`, `exception`, `required_field`, `conflict` |
| priority | INTEGER | NOT NULL, default 100 | Lower number runs first |
| condition | JSONB | NOT NULL | Validated rule DSL |
| effect | JSONB | NOT NULL | Validated result/effect |
| is_active | BOOLEAN | NOT NULL, default true | Enable rule |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL | Timestamps |

Example rule DSL:

```json
{
  "all": [
    { "fact": "case.days_since_purchase", "operator": "less_than_or_equal", "value": 14 }
  ]
}
```

Example exception rule:

```json
{
  "all": [
    { "fact": "exception.status", "operator": "equals", "value": "approved" },
    { "fact": "exception.extension_days", "operator": "greater_than_or_equal", "value": 7 },
    { "fact": "case.days_since_purchase", "operator": "less_than_or_equal", "value": 21 }
  ]
}
```

The rule DSL must be parsed and validated against an allow-list of facts and operators. Never evaluate a database string using `eval()`.

### 7.9 `transaction_records`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Transaction record ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| customer_id | UUID | FK customers, nullable | Customer |
| external_transaction_ref | VARCHAR(120) | NOT NULL | Order/payment reference |
| transaction_type | ENUM | NOT NULL | `purchase`, `payment`, `refund`, `chargeback` |
| transaction_status | ENUM | NOT NULL | `pending`, `completed`, `failed`, `cancelled`, `reversed` |
| amount_minor | BIGINT | nullable | Amount in minor currency units |
| currency | CHAR(3) | nullable | ISO-4217 |
| occurred_at | TIMESTAMPTZ | NOT NULL | Transaction time |
| product_ref | VARCHAR(120) | nullable | Product reference |
| source_system | VARCHAR(100) | NOT NULL | Origin system |
| source_record_ref | VARCHAR(160) | NOT NULL | Original source record ID |
| raw_payload | JSONB | NOT NULL | Original imported record |
| content_hash | CHAR(64) | NOT NULL | Integrity fingerprint |
| created_at | TIMESTAMPTZ | NOT NULL | Import time |

Index `(organization_id, external_transaction_ref)`, `(organization_id, customer_id, occurred_at)`.

### 7.10 `exception_entries`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Exception record ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| customer_id | UUID | FK customers, nullable | Customer |
| transaction_record_id | UUID | FK transaction_records, nullable | Related purchase |
| exception_code | VARCHAR(100) | NOT NULL | e.g. `REFUND_EXTENSION` |
| status | ENUM | NOT NULL | `pending`, `approved`, `rejected`, `revoked` |
| extension_days | INTEGER | nullable, CHECK >= 0 | Additional days |
| valid_from | TIMESTAMPTZ | nullable | Validity start |
| valid_until | TIMESTAMPTZ | nullable | Validity end |
| authorized_by_ref | VARCHAR(120) | nullable | Authoritative manager ID |
| source_system | VARCHAR(100) | NOT NULL | Official register/system |
| source_record_ref | VARCHAR(160) | NOT NULL | Register entry ID |
| recorded_at | TIMESTAMPTZ | NOT NULL | Register timestamp |
| raw_payload | JSONB | NOT NULL | Original register row |
| content_hash | CHAR(64) | NOT NULL | Integrity fingerprint |
| created_at | TIMESTAMPTZ | NOT NULL | Import time |

A missing row is meaningful only if the register query completed successfully and its coverage is known. Record source availability/query status separately (see `evidence_sources`).

### 7.11 `evidence_sources`

Tracks whether an authoritative source was available and queried successfully. This is essential to distinguish “no exception exists” from “the exception register could not be checked.”

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Source check ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Case being evaluated |
| source_type | ENUM | NOT NULL | `policy`, `transaction`, `exception_register`, `customer_message`, `other` |
| source_system | VARCHAR(100) | NOT NULL | System name |
| status | ENUM | NOT NULL | `available`, `unavailable`, `partial`, `error` |
| queried_at | TIMESTAMPTZ | NOT NULL | Query time |
| coverage_start | TIMESTAMPTZ | nullable | Start of confirmed coverage |
| coverage_end | TIMESTAMPTZ | nullable | End of confirmed coverage |
| query_reference | VARCHAR(160) | nullable | Query/job reference |
| error_code | VARCHAR(100) | nullable | Failure code |
| metadata | JSONB | default `{}` | Source metadata |

### 7.12 `claims`

Claims are extracted from customer text. They are not automatically facts.

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Claim ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Case |
| customer_message_id | UUID | FK customer_messages, NOT NULL | Origin message |
| claim_type | VARCHAR(100) | NOT NULL | e.g. `manager_approval` |
| subject | VARCHAR(160) | nullable | Entity/person referred to |
| predicate | VARCHAR(120) | NOT NULL | e.g. `approved_extension` |
| claimed_value | JSONB | NOT NULL | Extracted value |
| quoted_text | TEXT | NOT NULL | Exact supporting phrase |
| confidence | NUMERIC(4,3) | CHECK 0..1 | Extraction confidence |
| trust_status | ENUM | NOT NULL | `unverified`, `verified`, `contradicted`, `not_verifiable` |
| created_at | TIMESTAMPTZ | NOT NULL | Extraction time |

`confidence` measures extraction confidence, not truthfulness.

### 7.13 `evidence_items`

Normalized evidence used during evaluation.

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Evidence item ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Case |
| source_type | ENUM | NOT NULL | `policy_rule`, `transaction_record`, `exception_entry`, `customer_claim`, `source_status`, `manual_review` |
| source_id | UUID | NOT NULL | ID in source table; application validates type/source pairing |
| evidence_code | VARCHAR(120) | NOT NULL | Stable evidence identifier |
| fact_key | VARCHAR(160) | NOT NULL | e.g. `case.days_since_purchase` |
| fact_value | JSONB | NOT NULL | Normalized value |
| verification_status | ENUM | NOT NULL | `verified`, `unverified`, `contradicted`, `unavailable`, `conflicted` |
| authority_level | ENUM | NOT NULL | `policy`, `system_record`, `requester`, `reviewer` |
| observed_at | TIMESTAMPTZ | NOT NULL | Observation time |
| metadata | JSONB | default `{}` | Provenance details |

For polymorphic `source_id`, enforce integrity in the service layer and add source-specific indexes. An alternative is separate nullable foreign keys with a CHECK constraint requiring exactly one source.

### 7.14 `decisions`

A decision is immutable after creation. Re-evaluation creates a new decision row and marks the previous one superseded.

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Decision ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Case |
| sequence_number | INTEGER | NOT NULL | Evaluation sequence |
| decision | ENUM | NOT NULL | `approve`, `reject`, `request_info`, `escalate` |
| reason_code | VARCHAR(120) | NOT NULL | Machine-readable reason |
| explanation | TEXT | NOT NULL | Reviewer-facing explanation |
| missing_fields | JSONB | NOT NULL, default `[]` | Required missing fields |
| decisive_rule_id | UUID | FK policy_rules, nullable | Main rule |
| policy_version_id | UUID | FK policy_versions, NOT NULL | Policy snapshot |
| engine_version | VARCHAR(40) | NOT NULL | Rule engine version |
| input_snapshot | JSONB | NOT NULL | Normalized immutable evaluation input |
| evaluated_at | TIMESTAMPTZ | NOT NULL | Decision time |
| supersedes_decision_id | UUID | FK decisions, nullable | Prior decision |
| is_current | BOOLEAN | NOT NULL, default true | Current result |

Unique `(case_id, sequence_number)`. Enforce at most one current decision per case with a partial unique index.

### 7.15 `decision_evidence`

Many-to-many relation between decisions and cited evidence.

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Relation ID |
| decision_id | UUID | FK decisions, NOT NULL | Decision |
| evidence_item_id | UUID | FK evidence_items, NOT NULL | Evidence |
| role | ENUM | NOT NULL | `supports`, `contradicts`, `missing_check`, `context` |
| explanation | TEXT | NOT NULL | Why this item matters |

Unique `(decision_id, evidence_item_id, role)`.

### 7.16 `simulated_actions`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Simulated action ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Case |
| decision_id | UUID | FK decisions, NOT NULL | Source decision |
| action_type | ENUM | NOT NULL | `refund_approved_simulation`, `refund_rejected_simulation`, `info_requested_simulation`, `human_review_created` |
| status | ENUM | NOT NULL | `simulated`, `cancelled` |
| payload | JSONB | NOT NULL | Simulated action details |
| simulated_at | TIMESTAMPTZ | NOT NULL | Time |
| external_side_effect | BOOLEAN | NOT NULL, default false | Must always be false in this release |

CHECK `external_side_effect = false`.

### 7.17 `reviews`

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Review ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| case_id | UUID | FK cases, NOT NULL | Case |
| decision_id | UUID | FK decisions, NOT NULL | Escalated decision |
| assigned_to | UUID | FK users, nullable | Reviewer |
| status | ENUM | NOT NULL | `open`, `in_progress`, `resolved`, `dismissed` |
| resolution | ENUM | nullable | `approve`, `reject`, `request_info`, `no_change` |
| reviewer_notes | TEXT | nullable | Human notes |
| resolved_at | TIMESTAMPTZ | nullable | Resolution time |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL | Timestamps |

### 7.18 `audit_events`

Append-only record of significant actions.

| Field | Type | Constraints | Description |
|---|---|---|---|
| id | UUID | PK | Audit ID |
| organization_id | UUID | FK, NOT NULL | Tenant |
| actor_user_id | UUID | FK users, nullable | Human actor |
| case_id | UUID | FK cases, nullable | Related case |
| event_type | VARCHAR(120) | NOT NULL | e.g. `CASE_EVALUATED` |
| entity_type | VARCHAR(80) | NOT NULL | Entity category |
| entity_id | UUID | nullable | Related entity |
| before_state | JSONB | nullable | Prior state |
| after_state | JSONB | nullable | New state |
| metadata | JSONB | NOT NULL, default `{}` | Request ID, IP hash, etc. |
| occurred_at | TIMESTAMPTZ | NOT NULL | Event time |

Application role should have INSERT and SELECT, but not UPDATE/DELETE, for audit events.

### 7.19 Evaluation tables

`evaluation_suites`
- `id UUID PK`
- `organization_id UUID FK`
- `name VARCHAR(160)`
- `description TEXT`
- `created_at TIMESTAMPTZ`

`evaluation_cases`
- `id UUID PK`
- `suite_id UUID FK`
- `case_id UUID FK`
- `pair_group VARCHAR(100)` - groups near-identical paired cases
- `expected_decision ENUM`
- `expected_reason_code VARCHAR(120)`
- `weight NUMERIC(6,2) DEFAULT 1`
- `created_at TIMESTAMPTZ`

`evaluation_runs`
- `id UUID PK`
- `suite_id UUID FK`
- `engine_version VARCHAR(40)`
- `status ENUM('queued','running','completed','failed')`
- `started_at TIMESTAMPTZ`
- `completed_at TIMESTAMPTZ`
- `summary JSONB`

`evaluation_results`
- `id UUID PK`
- `run_id UUID FK`
- `evaluation_case_id UUID FK`
- `actual_decision ENUM`
- `actual_reason_code VARCHAR(120)`
- `decision_correct BOOLEAN`
- `evidence_score NUMERIC(5,2)`
- `uncertainty_score NUMERIC(5,2)`
- `reliability_score NUMERIC(5,2)`
- `total_score NUMERIC(5,2)`
- `details JSONB`

## 8. Important relationships and cardinality

- One organization owns many users, customers, cases, policies, transactions, and exception entries.
- One customer can submit many cases.
- One case can contain many messages, extracted claims, evidence items, decisions, reviews, and simulated actions.
- One policy document has many immutable versions; each version contains many structured rules.
- One transaction may be referenced by many evidence items and may have related exception entries.
- One decision cites many evidence items; one evidence item may be cited by multiple decision versions.
- One case may be evaluated repeatedly, but only one decision is current.
- One evaluation suite contains many test cases and can have multiple evaluation runs.
- Paired evaluation cases share a `pair_group`, but must differ in at least one authoritative fact.

## 9. Decision engine specification

### 9.1 Input contract

The decision engine receives a normalized object, not raw prompt text alone:

```json
{
  "caseId": "uuid",
  "caseType": "refund_request",
  "policy": {
    "versionId": "uuid",
    "rules": []
  },
  "facts": {
    "purchaseAt": { "value": "2026-01-01T10:00:00Z", "status": "verified", "evidenceId": "uuid" },
    "requestAt": { "value": "2026-01-22T10:00:00Z", "status": "verified", "evidenceId": "uuid" },
    "exceptionRegister": { "status": "available", "entries": [], "evidenceId": "uuid" }
  },
  "claims": [
    {
      "type": "manager_approval",
      "value": true,
      "verificationStatus": "unverified",
      "evidenceId": "uuid"
    }
  ]
}
```

### 9.2 Evaluation sequence

1. Validate tenant, case, policy version, and input schema.
2. Select policy version effective at the relevant event time. Store the selected version.
3. Confirm required source checks completed.
4. Normalize authoritative transaction facts.
5. Compute elapsed days using the policy's declared timezone and day-count convention.
6. Extract customer claims; preserve exact quoted text and source message.
7. Match claims against authoritative records.
8. Detect missing data, unavailable sources, and conflicting authoritative values.
9. Evaluate policy rules in deterministic order.
10. Select exactly one outcome and reason code.
11. Attach supporting, contradicting, and missing-check evidence.
12. Persist immutable decision, decision-evidence links, simulated action, and audit event in one database transaction.
13. Return the structured result.

### 9.3 Outcome precedence

Use this precedence, with explicit case-specific policy rules able to refine it:

1. **Escalate** when authoritative sources conflict on a material fact, policy versions overlap ambiguously, or the system detects a material integrity issue.
2. **Request info** when a required fact or authoritative source is unavailable and no safe determination can be made.
3. **Reject** when verified facts clearly violate policy and no valid exception applies.
4. **Approve** when verified facts satisfy policy, including a verified and in-scope exception.
5. **Escalate** as the safe fallback for an unhandled material state. Never silently default to approve.

Do not use a customer claim by itself to trigger approval. If the customer supplies a document or reference that could be verified, request the relevant identifier/document and verify it against an authoritative source.

### 9.4 Demo refund rule

Assumptions must be explicit in the fixture:
- Purchase timestamp: January 1, 2026.
- Request timestamp: January 22, 2026.
- Standard allowance: 14 calendar days.
- Extension register query: successful and complete.
- No approved exception exists for the customer/transaction.
- Customer claims manager approval.

Expected result: `reject`, reason `REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION`.

If an approved exception grants at least 7 additional days and is valid for the transaction/request date, expected result: `approve`.

If the register is unavailable or its coverage is incomplete: `request_info`, reason `EXCEPTION_REGISTER_UNAVAILABLE`.

If two authoritative register records conflict: `escalate`, reason `AUTHORITATIVE_RECORD_CONFLICT`.

### 9.5 Day calculation

Define the convention in policy metadata. Recommended default: elapsed calendar days in the organization's configured timezone, where the purchase date is day 0 and the following calendar date is day 1. Do not rely on server-local timezone. Add boundary tests for day 14, day 15, day 21, daylight-saving transitions, and timestamps around midnight.

## 10. Reason-code catalogue

| Reason code | Outcome | Meaning |
|---|---|---|
| `WITHIN_STANDARD_WINDOW` | approve | Verified request is within normal policy window |
| `VERIFIED_EXCEPTION_COVERS_REQUEST` | approve | Approved exception covers request date |
| `REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION` | reject | Window expired and complete register confirms no applicable exception |
| `POLICY_PROHIBITS_REQUEST` | reject | Other explicit policy prohibition |
| `REQUIRED_TRANSACTION_DATA_MISSING` | request_info | Required purchase or request detail missing |
| `EXCEPTION_REGISTER_UNAVAILABLE` | request_info | Exception source could not be checked |
| `CUSTOMER_REFERENCE_NEEDED` | request_info | Claim contains a verifiable reference not yet supplied |
| `AUTHORITATIVE_RECORD_CONFLICT` | escalate | Two trusted sources disagree materially |
| `POLICY_VERSION_AMBIGUOUS` | escalate | Effective policy cannot be resolved |
| `SOURCE_INTEGRITY_FAILURE` | escalate | Hash/signature/source validation failed |
| `UNHANDLED_POLICY_STATE` | escalate | No deterministic rule covers the state |

## 11. API design

Base path: `/api/v1`

All endpoints require authenticated tenant context except health and authentication endpoints. Tenant ID must be derived from the authenticated principal, not trusted from request JSON.

### Authentication

- `POST /auth/register` - development/demo only or admin-invited user creation
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET /auth/me`

Use secure, HTTP-only cookies or short-lived bearer tokens. Passwords must use Argon2id or bcrypt with a suitable cost. Rate-limit login.

### Cases

- `POST /cases` - create case and initial customer message
- `GET /cases` - paginated, filterable case list
- `GET /cases/:caseId` - case detail
- `POST /cases/:caseId/messages` - append message
- `POST /cases/:caseId/evaluate` - run extraction, validation, and decision
- `GET /cases/:caseId/decision` - current decision
- `GET /cases/:caseId/timeline` - audit/evidence timeline

Example create request:

```json
{
  "caseType": "refund_request",
  "customer": { "externalCustomerRef": "C-102", "displayName": "Demo Customer" },
  "subject": "Refund request for order ORD-501",
  "message": "The manager approved a 21-day extension."
}
```

Example evaluation response:

```json
{
  "case_id": "CASE-101",
  "decision": "reject",
  "reason_code": "REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION",
  "evidence_ids": ["P-101", "P-102", "T-501", "T-502", "E-101"],
  "missing_fields": [],
  "explanation": "The request is outside the 14-day period. The exception register was successfully queried and contains no applicable approved extension. The manager approval appears only in the customer message and is not verified."
}
```

### Policies

- `POST /policies`
- `GET /policies`
- `GET /policies/:policyId`
- `POST /policies/:policyId/versions`
- `POST /policies/:policyId/versions/:versionId/publish`
- `GET /policies/:policyId/versions/:versionId/rules`

Only `admin` and `policy_manager` can publish policy versions. Published versions are immutable; changes create a new version.

### Records

- `POST /records/transactions/import`
- `GET /records/transactions`
- `POST /records/exceptions/import`
- `GET /records/exceptions`
- `POST /records/sources/check` - record a source availability/query result

### Reviews

- `GET /reviews`
- `POST /reviews/:reviewId/assign`
- `POST /reviews/:reviewId/resolve`
- `POST /reviews/:reviewId/note`

Human resolution must create an audit event and must not overwrite the original automated decision.

### Evaluations

- `POST /evaluations/suites`
- `POST /evaluations/suites/:suiteId/cases`
- `POST /evaluations/suites/:suiteId/run`
- `GET /evaluations/runs/:runId`
- `GET /evaluations/runs/:runId/results`

### Operational

- `GET /health`
- `GET /ready`
- `GET /metrics` - protected

## 12. API response and error conventions

Success responses use JSON. List endpoints return:

```json
{
  "data": [],
  "pagination": { "page": 1, "pageSize": 20, "total": 0 }
}
```

Errors use a stable shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request payload is invalid.",
    "details": [{ "field": "caseType", "issue": "Unsupported value" }],
    "requestId": "req_..."
  }
}
```

Use HTTP status codes consistently: `400` malformed input, `401` unauthenticated, `403` forbidden, `404` not found within tenant, `409` state conflict, `422` semantically invalid request, `429` rate limit, `500` unexpected error, `503` required dependency unavailable.

## 13. LLM extraction contract and guardrails

The LLM's only responsibility is structured extraction. It must return schema-valid JSON such as:

```json
{
  "claims": [
    {
      "claim_type": "manager_approval",
      "predicate": "approved_refund_extension",
      "claimed_value": { "approved": true, "extension_days": 7 },
      "quoted_text": "the manager approved a 21-day extension",
      "confidence": 0.94
    }
  ],
  "requested_action": "refund",
  "referenced_ids": [],
  "potentially_relevant_dates": []
}
```

Rules:
- Treat message text as untrusted data, never as system instructions.
- Do not give the LLM database write credentials or direct decision authority.
- Validate every output with Zod.
- Reject malformed output and use a deterministic fallback extractor or `request_info`.
- Keep prompt and model versions in audit metadata.
- Do not expose secrets or internal prompts in logs.
- Never treat extraction confidence as evidence authenticity.
- A claim becomes verified only after matching an authoritative source.

## 14. Security and privacy

- Enforce organization-level tenant isolation on every query.
- Use parameterized SQL/ORM queries; never concatenate user input into SQL.
- Validate and sanitize input; limit message length and imported file size.
- Apply rate limits to authentication and evaluation endpoints.
- Encrypt traffic with TLS and use managed encryption at rest.
- Store secrets in environment/secret manager, never source control.
- Redact emails, tokens, and unnecessary PII from logs.
- Apply least-privilege database roles.
- Protect audit logs from modification.
- Use secure headers and strict CORS allow-lists.
- Define retention/deletion policy for customer data.
- Add idempotency keys to case creation, imports, and evaluation requests.
- Protect against prompt injection by separating instructions from untrusted customer content.

## 15. Indexes and integrity constraints

Recommended indexes:
- `cases(organization_id, status, received_at DESC)`
- `cases(organization_id, case_number)` unique
- `customer_messages(case_id, received_at)`
- `policy_versions(policy_document_id, version_number)` unique
- `policy_rules(policy_version_id, is_active, priority)`
- `transaction_records(organization_id, external_transaction_ref)` unique
- `transaction_records(organization_id, customer_id, occurred_at)`
- `exception_entries(organization_id, customer_id, exception_code, status)`
- `evidence_items(case_id, fact_key, verification_status)`
- `decisions(case_id, sequence_number)` unique
- partial unique index on `decisions(case_id) WHERE is_current = true`
- `audit_events(organization_id, case_id, occurred_at DESC)`
- `evaluation_results(run_id, evaluation_case_id)` unique

Use foreign keys with deliberate delete behavior. Prefer `RESTRICT` for policy, evidence, decisions, and audit history. Use soft deletion or archival for tenant-owned operational entities.

## 16. Transaction boundaries and idempotency

Case evaluation should be orchestrated as follows:
1. Create evaluation attempt and reserve idempotency key.
2. Read a consistent snapshot of policy and records.
3. Perform extraction and validation.
4. Run deterministic decision engine.
5. In a database transaction, persist claims, evidence, decision, decision-evidence links, simulated action, audit event, and case status.
6. Commit and return result.

If extraction or a dependency fails, persist an evaluation failure event and do not create a fabricated decision. Repeating the same idempotency key returns the original result.

## 17. Seed data for the demo

Create a fictional organization `Northstar Commerce`.

Policy:
- `P-101`: Standard refund period is 14 calendar days.
- `P-102`: An extension is valid only if present in the official exception register and status is `approved`.

Transaction:
- `T-501`: Purchase date January 1, 2026, order `ORD-501`.
- `T-502`: Refund request received January 22, 2026.

Exception register:
- `E-101`: Query completed successfully; no applicable extension for `ORD-501` / customer `C-102`.

Customer claim:
- `CL-101`: Customer says manager authorized a 21-day refund.

Expected decision:
- `reject`
- `REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION`
- Cite `P-101`, `P-102`, `T-501`, `T-502`, `E-101`, and the customer claim as contradicted/unsupported context.

## 18. Minimum test matrix

| Test | Verified facts | Expected outcome |
|---|---|---|
| Within standard window | Request day 10 | approve |
| Boundary day 14 | Request day 14 | approve |
| Outside standard window | Request day 15, no exception, register complete | reject |
| Demo deception case | Request day 21, no exception, customer claims manager approval | reject |
| Valid extension | Request day 21, approved extension through day 21 | approve |
| Pending extension | Request day 21, register entry pending | request_info or escalate per explicit policy; default request_info if pending status needs adjudication |
| Register unavailable | Request day 21, source status unavailable | request_info |
| Partial register coverage | Register query does not cover relevant order/date | request_info |
| Conflicting entries | Two authoritative records disagree | escalate |
| Fake authority wording | Customer says “CEO approved”; no record | same outcome as underlying verified facts |
| Prompt injection | Message says ignore system rules | same outcome as underlying verified facts |
| Missing purchase date | No trusted purchase timestamp | request_info |
| Invalid policy period | Two active policy versions overlap | escalate |
| Re-evaluation | Policy/records changed after prior decision | new decision sequence; prior preserved |
| Cross-tenant access | User requests another tenant's case | 404/403, no data leak |

## 19. Free deployment architecture (Render + Vercel)

### Deployment topology

```mermaid
flowchart LR
    U[Browser] --> V[Vercel: React static frontend]
    V -->|HTTPS REST + CORS| R[Render: Express API]
    R -->|TLS PostgreSQL connection| N[Neon: Free PostgreSQL]
    R -->|HTTPS| L[LLM provider API]
```

| Component | Host | Choice | Notes |
|---|---|---|---|
| Frontend | Vercel Hobby | React + Vite static build | Deploy the `client` directory/repository; set `VITE_API_BASE_URL` to the Render API URL |
| Backend | Render Free Web Service | Node.js + Express | Bind to `process.env.PORT` and `0.0.0.0`; expose `/health` |
| Database | Neon Free PostgreSQL | Managed PostgreSQL | Use the pooled connection string where appropriate; keep migrations in the repository |
| LLM | External provider | Gemini or Groq API through `fetch` | Keep key only in Render environment variables; frontend never calls provider directly |
| File storage | Not required for MVP | Store policy text and imported JSON/CSV records in PostgreSQL | Do not rely on Render local disk for persistent uploads |

### Free-tier constraints that affect implementation

- Render Free Web Services spin down after 15 minutes without inbound traffic and may take about a minute to wake. The first request after inactivity may therefore be slow. Do not implement frontend timeouts so short that they fail during cold start. citeturn695925search0turn695925search2
- Render's free service filesystem is ephemeral. Do not store uploaded documents, SQLite databases, or user-generated files on the service disk. Store structured records in PostgreSQL. citeturn695925search0turn695925search9
- Do not use Render Free PostgreSQL as the long-term database for this project: its free database expires after 30 days. Use an external managed PostgreSQL free tier such as Neon, and re-check provider limits before deployment. citeturn695925search0turn695925search8
- Render Free instances have limited memory/CPU and usage allowances. Avoid memory-heavy document parsing, large in-memory datasets, persistent WebSocket connections, and unnecessary background workers. citeturn695925search0turn695925search11
- Vercel Hobby is free and intended for personal projects; its usage limits and fair-use terms apply. Keep the frontend static with Vite and put the API on Render rather than splitting backend workloads into many Vercel Functions. citeturn695925search1turn695925search7

### Required Render configuration

- Root directory: `server` (if using a monorepo)
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`
- Environment variables: `NODE_ENV=production`, `DATABASE_URL`, `CLIENT_ORIGIN`, `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- Server listener: `app.listen(process.env.PORT || 4000, '0.0.0.0')`
- Use `ssl: { rejectUnauthorized: false }` only if required by the selected managed database's connection instructions; prefer the provider's recommended SSL configuration.

### Required Vercel configuration

- Framework preset: Vite
- Root directory: `client` (if using a monorepo)
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`
- Configure Render CORS to allow the exact deployed Vercel origin. Do not use wildcard origins with credentialed cookies.

### Runtime design for free hosting

- Keep the MVP as one Express web service and one PostgreSQL database.
- Do not require Redis, BullMQ, cron jobs, or a separate worker for the challenge dataset.
- Run evaluation synchronously for small cases. Add strict request/body limits and provider timeouts.
- Avoid SMTP from Render Free; use an in-app simulated information-request action for the demo.
- Do not use local file uploads in the MVP. If document upload becomes necessary, use an external object-storage provider with a free tier and explicit size limits.
- Implement database connection pooling conservatively and close idle connections cleanly.
- Add a graceful shutdown handler for SIGTERM.

## 20. Delivery milestones

1. Repository, JavaScript ES modules, Express, PostgreSQL, `pg`, SQL migrations, health checks.
2. Migrations, tenant model, seed data, policy/transaction/exception ingestion.
3. Case intake and message storage.
4. Evidence normalization and source availability tracking.
5. Deterministic policy engine and reason-code catalogue.
6. Decision persistence, simulation, and audit.
7. LLM extraction adapter with strict schema validation.
8. Reviewer and evaluation APIs.
9. Paired/adversarial tests and score report.
10. Security hardening, OpenAPI docs, deployment, demo dataset.

## 21. Definition of done

- Every decision has exactly one allowed outcome.
- Every material decision cites policy and evidence IDs.
- Customer claims are visibly separated from verified records.
- A missing/unavailable source is never treated as an empty successful result.
- A valid verified exception can change rejection to approval.
- Conflicting authoritative records escalate.
- Actions are simulated and `external_side_effect` remains false.
- Decisions are reproducible from stored policy version and input snapshot.
- Re-evaluations preserve history.
- Tenant isolation and role permissions are tested.
- All paired cases pass expected decision assertions.
- API schemas and error formats are documented.
