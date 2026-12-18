# VERDICT Backend & Database

**VERDICT** is an evidence-grounded, deterministic policy decision engine built with Node.js (ES Modules), Express, PostgreSQL (`pg` + `node-pg-migrate`), Zod, Pino, Jest, and Supertest.

It evaluates customer requests against versioned company policies, authoritative transaction records, and exception-register checks-distinguishing requester-supplied claims from verified facts, preserving provenance, simulating actions without external side effects, and recording an append-only audit trail.

---

## Architecture Overview

```text
server/
├── src/
│   ├── config/          # Env validation (Zod), PostgreSQL pool, Pino logger
│   ├── constants/       # Domain enums, reason codes, role capabilities, DSL allow-lists
│   ├── controllers/     # Thin HTTP handlers
│   ├── decision-engine/ # Pure deterministic rule DSL evaluator & decision precedence engine
│   ├── docs/            # OpenAPI 3.1 specification
│   ├── evidence-engine/ # Integrity verification, source coverage checks, claim reconciliation
│   ├── ai/              # Server-side Gemini/Groq extraction adapters + deterministic fallback
│   ├── middleware/      # Auth, RBAC, Zod validation, rate limiting, request IDs, error handling
│   ├── repositories/    # Tenant-scoped parameterized PostgreSQL queries
│   ├── routes/          # Express v1 route definitions
│   ├── services/        # Business orchestration & DB transactions
│   ├── utils/           # Crypto (SHA-256), timezone-safe calendar days, pagination, errors
│   ├── validators/      # Strict Zod input & Rule DSL schemas
│   ├── app.js           # Express app assembly
│   └── server.js        # HTTP server & graceful SIGTERM/SIGINT shutdown
├── migrations/          # node-pg-migrate PostgreSQL schema & immutability triggers
├── seeds/               # Northstar Commerce demo & paired-case seed data
├── tests/
│   ├── unit/            # Decision, evidence, date/DST, DSL, and AI guardrail unit tests
│   └── integration/     # Supertest + PostgreSQL end-to-end integration tests
├── API.md               # Detailed REST API endpoint contract documentation
├── .env.example
├── jest.config.js
└── package.json
```

---

## Environment Variables

Copy `.env.example` to `.env`:

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | Yes | `development` | `development`, `test`, or `production` |
| `PORT` | Yes | `4000` | HTTP port bound on `0.0.0.0` |
| `DATABASE_URL` | Yes | - | PostgreSQL connection URI |
| `TEST_DATABASE_URL` | Test only | - | Isolated PostgreSQL connection URI for integration tests |
| `DATABASE_SSL` | No | `auto` | `auto`, `true`, or `false` |
| `DATABASE_POOL_MAX` | No | `10` | Max `pg` pool connections |
| `JWT_ACCESS_SECRET` | Yes (prod) | dev fallback | Secret for signing 15m JWT access tokens |
| `JWT_REFRESH_SECRET` | Yes (prod) | dev fallback | Secret for signing refresh tokens |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Refresh token TTL |
| `COOKIE_SECURE` | No | `false` (`true` in prod) | Secure cookie flag |
| `ALLOW_PUBLIC_REGISTER` | No | `true` | Allow self-serve organization signup |
| `CLIENT_ORIGIN` | Yes (prod) | `http://localhost:5173` | Comma-separated CORS allow-list |
| `FRONTEND_URL` | No | - | Optional additional CORS origin |
| `LLM_PROVIDER` | No | `none` | `gemini`, `groq`, or `none` (deterministic fallback) |
| `GEMINI_API_KEY` | If `gemini` | - | Server-side Gemini API key |
| `GROQ_API_KEY` | If `groq` | - | Server-side Groq API key |
| `LLM_MODEL` | No | Provider default | Override model ID |
| `LLM_TIMEOUT_MS` | No | `10000` | External AI fetch timeout (ms) |
| `APP_TIMEZONE` | No | `Asia/Kolkata` | Default organization timezone |
| `LOG_LEVEL` | No | `info` | Pino log level |

---

## Local Setup

1. **Install dependencies**
   ```bash
   cd server
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Update DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET
   ```

3. **Run PostgreSQL migrations**
   ```bash
   npm run migrate
   ```

4. **Load development seed data (Northstar Commerce demo)**
   ```bash
   npm run seed
   ```
   Seeded demo users (password: `VerdictDemo123!`, org slug `northstar-commerce`):
   - `admin@northstar.demo` (`admin`)
   - `policy@northstar.demo` (`policy_manager`)
   - `reviewer@northstar.demo` (`reviewer`)
   - `analyst@northstar.demo` (`analyst`)
   - `viewer@northstar.demo` (`viewer`)

5. **Run the server**
   ```bash
   npm run dev
   ```
   Verify `GET http://localhost:4000/health` and `GET http://localhost:4000/ready`.

6. **Run tests**
   ```bash
   npm run test:unit
   npm run migrate:test
   npm run test:integration
   ```

---

## Render + Neon Deployment Guide

### 1. Neon PostgreSQL Setup
1. Create a free Neon project and database (e.g. `verdict`).
2. Copy the pooled Neon connection string (`postgresql://user:pass@ep-...neon.tech/verdict?sslmode=require`).
3. Run migrations against Neon from your workstation or CI:
   ```bash
   DATABASE_URL="postgresql://user:pass@ep-...neon.tech/verdict?sslmode=require" npm run migrate
   ```

### 2. Render Free Web Service Setup
1. Create a new **Web Service** on Render pointing to this repository.
2. Configure:
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
3. Add Environment Variables in Render:
   - `NODE_ENV=production`
   - `DATABASE_URL=<Neon pooled URL with sslmode=require>`
   - `DATABASE_SSL=auto`
   - `DATABASE_POOL_MAX=5`
   - `JWT_ACCESS_SECRET=<random 64-char secret>`
   - `JWT_REFRESH_SECRET=<random 64-char secret>`
   - `CLIENT_ORIGIN=https://<your-vercel-app>.vercel.app`
   - `LLM_PROVIDER=gemini` or `groq` (or `none` for deterministic-only mode)
   - `GEMINI_API_KEY` / `GROQ_API_KEY`
   - `LOG_LEVEL=info`
4. Render automatically injects `PORT`; the server binds `0.0.0.0:$PORT`, uses no local filesystem storage, runs no background workers, and handles `SIGTERM` gracefully.

---

## Engineering Decisions & Notes

- **Refresh tokens & idempotency tables:** Added `refresh_tokens` (hashed token storage + rotation/revocation for `/auth/refresh` and `/auth/logout`), `review_notes` (structured sequential reviewer notes for `POST /reviews/:reviewId/note`), and `idempotency_keys` (atomic idempotent replay for case creation and case evaluation) alongside all 22 core schema tables.
- **Database-level immutability:** Added PostgreSQL triggers in migration `1760000001000_immutability_triggers.js` to enforce append-only `audit_events`, immutable `customer_messages`, immutable published `policy_versions`, and immutable `decisions` content (allowing only `is_current` transitions during re-evaluation).
- **Overlapping policy versions:** Publishing a draft version rejects same-document effective-date overlaps (`409 Conflict`) by default; passing `{ "allowOverlap": true }` or having two separate active policy documents covering the same timestamp triggers `POLICY_VERSION_AMBIGUOUS` (`escalate`) during evaluation as required by AT-011.
- **API Documentation:** See [API.md](./API.md) and live OpenAPI 3.1 JSON at `GET /api/v1/openapi.json`.
