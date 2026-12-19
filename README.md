# VERDICT - Evidence-Grounded Policy Decision Engine

**VERDICT** is an evidence-grounded, deterministic policy decision platform for financial and customer-service operations. It evaluates refund requests against versioned company policies, authoritative transaction records, and official exception registers-returning exactly one outcome (`approve`, `reject`, `request_info`, or `escalate`) with provenance-tracked evidence IDs, simulated actions (zero live payment side effects), and an append-only audit trail.

---

## Core Design Principles

1. **Evidence outranks persuasion:** Customer messages are treated as untrusted input. AI extracts structured claims with exact quoted text, while deterministic policy rules make the final decision.
2. **Missing is not false:** An unavailable or partial exception-register query returns `request_info`, never a false `reject`.
3. **Conflict is not absence:** Conflicting authoritative records or overlapping policy versions return `escalate` and route to the human review queue without overwriting automated decisions.
4. **Immutable auditability:** PostgreSQL triggers enforce append-only `audit_events`, immutable `customer_messages`, immutable published `policy_versions`, and immutable historical `decisions`.
5. **Simulation only:** Every outcome records a `simulated_actions` row with `external_side_effect = false`.

---

## Repository Structure

```text
verdict/
├── client/                                      # React 19 + Vite + Tailwind CSS v4 SaaS frontend
│   ├── src/
│   │   ├── components/                          # Layout shell, modals, alerts, badges, pagination
│   │   ├── context/                             # AuthContext (JWT + refresh) & ThemeContext
│   │   ├── pages/                               # Landing, Auth, Dashboard, Cases, Policies, Records, Reviews, Evaluations, Org, Settings
│   │   ├── routes/                              # Protected & guest route guards with RBAC
│   │   ├── services/                            # Centralized Axios client & API service modules
│   │   └── utils/                               # Role capabilities, formatters, constants
│   ├── .env.example
│   ├── vercel.json                              # SPA rewrite rules for Vercel
│   └── README.md
│
├── server/                                      # Node.js ES Modules + Express + PostgreSQL backend
│   ├── migrations/                              # node-pg-migrate schema & immutability triggers
│   ├── seeds/                                   # Northstar Commerce demo & paired-case seed script
│   ├── src/
│   │   ├── ai/                                  # Groq & Gemini server-side extraction + deterministic fallback
│   │   ├── config/                              # Zod env loader, pg pool (SSL), Pino logger
│   │   ├── constants/                           # Enums, reason codes, RBAC, rule DSL allow-lists
│   │   ├── controllers/                         # Thin HTTP handlers
│   │   ├── decision-engine/                     # Pure deterministic policy & rule DSL AST evaluator
│   │   ├── docs/                                # OpenAPI 3.1 specification
│   │   ├── evidence-engine/                     # SHA-256 integrity, source coverage & conflict detection
│   │   ├── middleware/                          # JWT auth, RBAC, Zod validation, rate limits, error handler
│   │   ├── repositories/                        # Tenant-scoped parameterized PostgreSQL queries
│   │   ├── routes/                              # Express /api/v1 routers
│   │   ├── services/                            # Transactional business orchestration
│   │   ├── utils/                               # Crypto, timezone-safe calendar-day math, pagination, errors
│   │   └── validators/                          # Strict Zod schemas
│   ├── tests/
│   │   ├── unit/                                # Date/DST, Rule DSL, AI guardrails, Decision matrix
│   │   └── integration/                         # Supertest + PostgreSQL end-to-end API & trigger tests
│   ├── .env.example
│   ├── API.md                                   # Complete REST API contract
│   └── README.md
│
├── VERDICT-PRD.md                               # Product Requirements Document
├── VERDICT-SRS.md                               # Software Requirements Specification
└── VERDICT-Backend-Architecture-Database-API.md # Technical Architecture & Data Design
```

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router v7, Axios, Recharts, Lucide React |
| **Backend** | Node.js (>=20, ES Modules), Express, Zod, Pino, Helmet, CORS, `express-rate-limit` |
| **Database** | PostgreSQL 16+ (Neon in production), `pg` (parameterized SQL), `node-pg-migrate` |
| **AI Extraction** | Server-side `fetch` adapter for Groq (`llama-3.3-70b-versatile`) or Gemini (`gemini-2.0-flash`) with deterministic fallback |
| **Testing** | Jest 30 + Supertest |
| **Deployment** | Render Free Web Service (API) + Vercel Hobby (Frontend) + Neon Free PostgreSQL |

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 20+ (tested on Node 24)
- PostgreSQL 16+ (local PostgreSQL for isolated integration tests and/or Neon for cloud dev)

### 1. Backend Setup (`server/`)

```bash
cd server
npm install
cp .env.example .env
```

Edit `server/.env`:
- Set `DATABASE_URL` (e.g. your Neon PostgreSQL connection string) and optionally `TEST_DATABASE_URL` (local PostgreSQL database for integration tests).
- Set strong random `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values.
- Set `LLM_PROVIDER=groq` and `GROQ_API_KEY=...` (or `LLM_PROVIDER=gemini` with `GEMINI_API_KEY=...`, or `LLM_PROVIDER=none` for deterministic-only extraction).

Apply database migrations and optionally seed demo data:

```bash
# Migrate primary DATABASE_URL (skip if already applied on Neon)
npm run migrate

# Optional: load Northstar Commerce demo dataset (demo password: VerdictDemo123!)
npm run seed

# Start API server on http://localhost:4000
npm run dev
```

Verify health endpoints:
- `GET http://localhost:4000/health`
- `GET http://localhost:4000/ready`
- `GET http://localhost:4000/api/v1/openapi.json`

### 2. Frontend Setup (`client/`)

```bash
cd client
npm install
cp .env.example .env   # sets VITE_API_URL=http://localhost:4000
npm run dev            # starts Vite on http://localhost:5173
```

Open **http://localhost:5173** to register a new organization and administrator account, or sign in.

---

## Running Tests

`server/src/config/env.js` blocks integration tests from silently falling back to a remote `DATABASE_URL` (such as Neon) when `NODE_ENV=test`. Always use a local database in `TEST_DATABASE_URL` for integration tests.

```bash
cd server

# 1. Unit tests (pure logic, no DB required)
npm run test:unit

# 2. Apply migrations to local TEST_DATABASE_URL
npm run migrate:test

# 3. Integration tests (Supertest + local PostgreSQL)
npm run test:integration

# 4. Run full backend test suite
npm test
```

Frontend production build check:

```bash
cd client
npm run build
```

---

## Documentation

- **API Reference:** [server/API.md](./server/API.md)
- **Backend & Database Guide:** [server/README.md](./server/README.md)
- **Frontend Guide:** [client/README.md](./client/README.md)
- **Architecture & Requirements:** [VERDICT-PRD.md](./VERDICT-PRD.md), [VERDICT-SRS.md](./VERDICT-SRS.md), [VERDICT-Backend-Architecture-Database-API.md](./VERDICT-Backend-Architecture-Database-API.md)

---

## Security Notes

- Never commit `.env` files or API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `JWT_*`, `DATABASE_URL`).
- Never place backend secrets in `client/.env` or `VITE_*` variables.
- All tenant isolation, RBAC authorization, and deterministic policy rules are enforced server-side. 
