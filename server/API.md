# VERDICT REST API Documentation (v1)

Base path: `/api/v1` (except `/health` and `/ready`, which are available at both root and `/api/v1`).
OpenAPI 3.1 specification JSON: `GET /api/v1/openapi.json`.

## Response & Error Conventions

- **Single-resource success:** `{ "data": { ... } }`
- **Paginated list success:** `{ "data": [...], "pagination": { "page": 1, "pageSize": 20, "total": 0 } }`
- **Error response:**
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

---

## 1. Operational Endpoints

| Method | Path | Auth | Permissions | Purpose |
|---|---|---|---|---|
| `GET` | `/health` (`/api/v1/health`) | None | Public | Liveness probe (`200 OK`) |
| `GET` | `/ready` (`/api/v1/ready`) | None | Public | PostgreSQL readiness probe (`200 OK` / `503`) |
| `GET` | `/api/v1/metrics` | Required | `admin`, `policy_manager`, `reviewer`, `analyst` | Tenant decision, reason-code, source-failure, and review counts |
| `GET` | `/api/v1/openapi.json` | None | Public | OpenAPI 3.1 JSON specification |

---

## 2. Authentication Endpoints (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Auth:** Optional (`admin` token creates a user inside their org; unauthenticated creates a new organization + `admin` when `ALLOW_PUBLIC_REGISTER=true`).
- **Body:** `{ organizationName?, organizationSlug?, name, email, password, role? }`
- **Response `201`:** `{ data: { user, organization, accessToken, refreshToken } }` + sets HTTP-only cookies `verdict_access_token`, `verdict_refresh_token`.
- **Errors:** `400`, `403`, `409` (duplicate slug or email).

### `POST /api/v1/auth/login`
- **Auth:** None (rate-limited).
- **Body:** `{ email, password, organizationSlug? }`
- **Response `200`:** `{ data: { user, organization, accessToken, refreshToken } }` + HTTP-only cookies.
- **Errors:** `400`, `401` (`INVALID_CREDENTIALS`), `403` (disabled user/suspended org), `429`.

### `POST /api/v1/auth/refresh`
- **Auth:** Refresh token in body (`{ refreshToken }`) or cookie (`verdict_refresh_token`).
- **Response `200`:** `{ data: { accessToken, refreshToken } }` (rotates refresh token).
- **Errors:** `401`, `403`.

### `POST /api/v1/auth/logout`
- **Auth:** Optional. Revokes refresh token and clears auth cookies.
- **Response `200`:** `{ data: { loggedOut: true } }`.

### `GET /api/v1/auth/me`
- **Auth:** Required.
- **Response `200`:** `{ data: { userId, organizationId, role, email, name, organizationSlug, organizationName, organizationSettings } }`.

---

## 3. Cases Endpoints (`/api/v1/cases`)

### `POST /api/v1/cases`
- **Permissions:** `admin`, `policy_manager`, `reviewer`, `analyst`
- **Headers:** Optional `Idempotency-Key`
- **Body:** `{ caseNumber?, caseType, subject?, sourceChannel?, receivedAt?, externalReference?, customer?: { externalCustomerRef?, displayName?, email?, metadata? }, message, senderType?, messageMetadata? }`
- **Response `201`:** `{ data: { case, customer, initialMessage } }`.
- **Errors:** `400`, `401`, `403`, `409` (duplicate caseNumber or mismatched idempotency key).

### `GET /api/v1/cases`
- **Permissions:** All authenticated roles.
- **Query:** `status?`, `caseType?`, `sourceChannel?`, `search?`, `sortBy?`, `sortOrder?`, `page=1`, `pageSize=20`
- **Response `200`:** Paginated list of tenant cases with current decision summary.

### `GET /api/v1/cases/:caseId`
- **Permissions:** All authenticated roles.
- **Params:** `caseId` (UUID)
- **Response `200`:** `{ data: { case, messages, claims, evidenceItems, sourceChecks, currentDecision, decisionHistory, simulatedActions, reviews } }`.
- **Errors:** `400`, `404` (including cross-tenant IDs).

### `POST /api/v1/cases/:caseId/messages`
- **Permissions:** `admin`, `policy_manager`, `reviewer`, `analyst`
- **Body:** `{ senderType?, body, receivedAt?, metadata? }`
- **Response `201`:** `{ data: message }`.

### `POST /api/v1/cases/:caseId/evaluate`
- **Permissions:** `admin`, `policy_manager`, `reviewer`, `analyst` (rate-limited).
- **Headers:** Optional `Idempotency-Key`
- **Body:** `{ policyCode?, policyVersionId?, eventAt?, useLlmExtraction? }`
- **Response `200`:**
  ```json
  {
    "data": {
      "case_id": "CASE-101",
      "decision": "reject",
      "reason_code": "REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION",
      "evidence_ids": ["P-101", "T-501", "E-101"],
      "missing_fields": [],
      "explanation": "...",
      "decision_id": "uuid",
      "sequence_number": 1,
      "policy_version_id": "uuid",
      "engine_version": "1.0.0",
      "evaluated_at": "2026-01-22T10:01:00.000Z",
      "simulated_action": {
        "id": "uuid",
        "action_type": "refund_rejected_simulation",
        "status": "simulated",
        "external_side_effect": false
      }
    }
  }
  ```
- **Errors:** `400`, `401`, `403`, `404`, `409`, `422` (no published policy version effective), `429`.

### `GET /api/v1/cases/:caseId/decision`
- **Permissions:** All authenticated roles.
- **Response `200`:** Current decision + `cited_evidence`. Returns `404` if unevaluated or cross-tenant.

### `GET /api/v1/cases/:caseId/timeline`
- **Permissions:** All authenticated roles.
- **Response `200`:** `{ data: { case, auditEvents, messages, sourceChecks, decisions, simulatedActions } }`.

---

## 4. Policies Endpoints (`/api/v1/policies`)

- `POST /api/v1/policies` (`admin`, `policy_manager`): `{ policyCode, title, description? }` -> `201`
- `GET /api/v1/policies` (all roles): Query `status?, page, pageSize` -> `200`
- `GET /api/v1/policies/:policyId` (all roles) -> `200` `{ data: { policy, versions } }`
- `POST /api/v1/policies/:policyId/versions` (`admin`, `policy_manager`): `{ effectiveFrom, effectiveTo?, sourceText, metadata?, rules: [...] }` -> `201` (validates strict allow-listed DSL)
- `POST /api/v1/policies/:policyId/versions/:versionId/publish` (`admin`, `policy_manager`): `{ allowOverlap? }` -> `200` (`409` if already published or overlapping effective dates unless `allowOverlap=true`)
- `GET /api/v1/policies/:policyId/versions/:versionId/rules` (all roles) -> `200` `{ data: { version, rules } }`

---

## 5. Records Endpoints (`/api/v1/records`)

- `POST /api/v1/records/transactions/import` (`admin`, `policy_manager`): `{ records: [...] }` -> `201` `{ data: { insertedCount, duplicateCount, records } }`
- `GET /api/v1/records/transactions` (all roles): Query `customerId?, externalTransactionRef?, transactionType?, transactionStatus?, page, pageSize` -> `200`
- `POST /api/v1/records/exceptions/import` (`admin`, `policy_manager`): `{ records: [...] }` -> `201` `{ data: { insertedCount, duplicateCount, records } }`
- `GET /api/v1/records/exceptions` (all roles): Query `customerId?, transactionRecordId?, status?, exceptionCode?, page, pageSize` -> `200`
- `POST /api/v1/records/sources/check` (`admin`, `policy_manager`, `reviewer`, `analyst`): `{ caseId, sourceType, sourceSystem, status, queriedAt?, coverageStart?, coverageEnd?, queryReference?, errorCode?, metadata? }` -> `201`

---

## 6. Reviews Endpoints (`/api/v1/reviews`)

- `GET /api/v1/reviews` (all roles): Query `status?, assignedTo?, caseId?, page, pageSize` -> `200`
- `POST /api/v1/reviews/:reviewId/assign` (`admin`, `policy_manager`, `reviewer`): `{ assignedTo }` -> `200`
- `POST /api/v1/reviews/:reviewId/resolve` (`admin`, `policy_manager`, `reviewer`): `{ resolution, reviewerNotes?, dismiss? }` -> `200` (records `REVIEW_RESOLVED` audit event; preserves automated decision)
- `POST /api/v1/reviews/:reviewId/note` (`admin`, `policy_manager`, `reviewer`): `{ note }` -> `201`

---

## 7. Evaluations Endpoints (`/api/v1/evaluations`)

- `GET /api/v1/evaluations/suites` (all roles) -> `200` `{ data: { suites, runs } }` listing tenant suites, case counts, and run history
- `POST /api/v1/evaluations/suites` (`admin`, `analyst`): `{ name, description? }` -> `201`
- `POST /api/v1/evaluations/suites/:suiteId/cases` (`admin`, `analyst`): `{ cases: [{ caseId, pairGroup?, expectedDecision, expectedReasonCode?, weight? }] }` -> `201`
- `POST /api/v1/evaluations/suites/:suiteId/run` (`admin`, `analyst`, rate-limited) -> `200` `{ data: { run, results } }` with 100-point rubric score and paired-case summary
- `GET /api/v1/evaluations/runs/:runId` (all roles) -> `200` `{ data: { run, results } }`
- `GET /api/v1/evaluations/runs/:runId/results` (all roles) -> `200` `{ data: { runId, summary, results } }`
