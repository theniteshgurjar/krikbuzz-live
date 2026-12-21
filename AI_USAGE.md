# AI Usage Log — Krikbuzz Live

> Accurate, ongoing log of AI-assisted development, human review, architectural decisions, and verification performed for India AI Open 2026 Round 2.
> **Rule:** Never fabricate entries, human reviews, or test results. Update incrementally per phase.

---

## Summary of AI Tools Used

| Tool | Role / Usage |
|---|---|
| Google Antigravity (Gemini Helium) | Architecture planning, documentation drafting, code generation & review assistance (from Phase 0 onward) |

*(Additional tools or LLM runtime providers integrated into the app — e.g., Gemini API / Groq / OpenRouter — will be recorded here as they are configured.)*

---

## Chronological Log

### 2026-12-21 — Phase 0: Workspace Inspection & Planning
- **AI-assisted tasks:**
  - Inspected empty workspace (`d:\Development\krikbuzz-live`) and local Node/npm toolchain (`v26.15.0`, `11.21.3`).
  - Extracted official competition requirements, API contract, evaluation rubric, and submission checklist from the 8 competition specification screenshots provided by the developer.
  - Drafted planning documents: `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md`, `REQUIREMENTS.md`, and `AI_USAGE.md`.
- **Key architectural decisions proposed:**
  - Same-origin Node.js/Express + `ws` server serving built React SPA, REST API, and WebSocket hub from one always-on host.
  - Race-free WS replay state machine (`REPLAYING → DRAINING → LIVE`) with batched cursor queries and sequence deduplication.
  - Single-document MongoDB write serialization (`Match.lockedOverKey`) + unique compound index for prediction locking.
  - Persistent `ai_jobs` queue with micro-batching and tagged deterministic fallback to handle ~34,560 daily deliveries sustainably.
  - Flagged MongoDB Atlas M0 512 MB storage risk over 41 days of continuous simulation.
  - Documented 12 ambiguities in the official specification for developer review.
- **Code written:** None (planning gate only).
- **Tests run:** None (no application code yet).
- **Human review status:** Pending developer approval of Phase 0 plan before starting Phase 1.

---

### 2026-12-21 — Phase 1: Setup, Config, Database, Authentication & Roles
- **AI-assisted tasks:**
  - Initialized Git repo (`main`), `.gitignore`, `.env.example`, npm workspace (`package.json`, `server/package.json` pinned to `node >=22.0.0`).
  - Implemented Zod environment validation, Mongoose connection & index verification, Pino redacted structured logging, `User` model (`email` unique/normalized, `passwordHash` hidden, `role: fan|admin`), JWT HS256 helpers, Bearer auth + RBAC middleware, auth rate limiter, centralized safe error handler, env-based admin bootstrap script, and `GET /api/health`.
  - Upgraded `mongoose` (`^9.13.6`) and `zod` (`^4.6.7`) after `npm audit --omit=dev` flagged driver/validation advisories; re-verified **0 production vulnerabilities**.
  - Added Vitest + Supertest + `MongoMemoryReplSet` test suite (`health.test.js`, `auth.test.js`).
- **Actual test results:** `2` test files passed, `12/12` tests passed (7.95 s). `npm audit --omit=dev`: `0` vulnerabilities.
- **Human review status:** Pending developer review before Phase 2.

---

## Known Limitations (Updated Per Phase)
- Dev-dependency `npm audit` still reports 6 advisories inside test-only tooling (not bundled into production runtime; to monitor before Phase 8).
- `POST /api/matches/:id/simulate` admin route arrives in Phase 2 (RBAC middleware verified with test route in Phase 1).
- No `.env` committed; developer creates local `.env` from `.env.example` when running server manually.
