# Krikbuzz Live — Implementation Plan

> **Competition:** India AI Open 2026 — Round 2 (Full Stack Developer track)
> **Track:** Solo | **Deadline:** Sunday, December 27, 2026, 11:59 PM IST
> **Uptime Requirement:** Live public HTTPS/WSS URL must operate unattended until **January 31, 2027**
> **Current Date (Phase 0):** December 21, 2026 (late evening IST)
> **Status:** Planning complete — awaiting review before Phase 1

---

## 1. Guiding Principles & Scope Discipline

1. **Automated test contracts first:** Every mandatory endpoint (`/api/health`, auth, matches, `/balls?since=`, `/ws?matchId=&since=`, predictions, leaderboard, chat, ask, simulate) will be preserved verbatim and verified with automated contract tests before polish or bonus work.
2. **Modular monolith, not microservices:** One Node.js/Express + `ws` server serving the API, WebSocket hub, authoritative simulator, AI workers, and (in production) the built React SPA on the **same origin**.
3. **Authoritative server, never LLM math:** Match outcomes, scores, overs, run rates, locking, points, and numeric Q&A answers are strictly computed in deterministic JS/MongoDB code.
4. **Honest engineering:** No fabricated benchmarks, no fake commit history, no hidden secrets, and clear labeling of simulated fixtures/players and deterministic AI fallbacks.
5. **Interview defensibility:** Every module is kept simple enough that a solo developer familiar with React, Express, MongoDB, Mongoose, and JWT can trace and explain every line.

---

## 2. Mandatory Requirements vs. Enhancements

| Tier | Items | Priority |
|---|---|---|
| **Mandatory (Core 100 pts)** | M1 Auth & roles (10 pts), M2 Live feed & scorecard (12 pts), M3 Native WS 50-client <1 s & replay (20 pts), M4 Next-over predictions & leaderboard (15 pts), M5 Fan chat, 5/10 s limit, AI moderation 422 (10 pts), M6 Async grounded commentary + grounded Ask the Match w/ refusal (18 pts), M7 Mobile-first UI, loading/empty/error, a11y, tests, docs, commits (15 pts) | **Must pass 100%** |
| **Good-to-Have** | G1 Two WebSocket instances with Redis Pub/Sub; G2 AI innings summary with 3 verified highlights | High value after M1–M7 pass |
| **Bonus (+3 pts max)** | Offline scorecard PWA; Voice "Ask the match" (Web Speech API w/ text fallback); Web Push wicket notifications | Only after M1–M7 + G1/G2 are verified live |
| **Proposed Product Enhancements** | 4 simulated teams / 6 rotating fixtures, innings comparison & over-runs Recharts, partnership stats, win-probability estimate (labeled as estimate), admin observability panel, match history browser | Incremental polish |

---

## 3. Technology Stack & Justification

- **Frontend:** React 18+ (Vite), JavaScript, Tailwind CSS, shadcn/ui primitives (selective), Redux Toolkit + RTK Query (auth/session + REST cache), React Router, Lucide icons, Recharts, native browser `WebSocket`.
- **Backend:** Node.js (**pin LTS 22.x** in Docker/`engines` for hosting stability; local dev currently runs `v26.15.0` — verify dependencies in Phase 1), Express, `ws` (native WebSocket), MongoDB + Mongoose, `bcryptjs`, `jsonwebtoken`, `zod`, `helmet`, `cors`, `pino` (structured logs).
- **Distributed / Scale-Out (Phase 9):** Redis (Pub/Sub for multi-instance WS fan-out + shared sliding-window chat rate limit).
- **AI:** Provider abstraction (`gemini`, `groq`, `openrouter`/OpenAI-compatible) using native fetch/SDK with strict timeouts, Zod-validated structured JSON outputs, and allowlisted backend tool calling.
- **Testing:** Vitest, Supertest, native `ws` integration tests, custom concurrent load test script (`scripts/load-test.js`), Playwright E2E tests.
- **CI/CD:** GitHub Actions (lint, unit + integration tests, build check).

---

## 4. Phased Implementation Plan

Every phase follows the loop: **objective → files → design notes → code → tests → actual results → matrix update → interview notes → genuine Git commit → review gate.**

### Phase 0 — Workspace Inspection & Planning (Current)
- **Deliverables:** `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md`, `REQUIREMENTS.md`, `AI_USAGE.md`.
- **Key Findings:** Empty workspace (`d:\Development\krikbuzz-live`), no `.git` repo yet, Node `v26.15.0`, npm `11.21.3`.

### Phase 1 — Setup, Config, Database, Auth & Roles
- Initialize Git repo, monorepo structure (`client/`, `server/`, `scripts/`, `docs/`), `.gitignore`, `.env.example`, npm workspaces or dual `package.json`.
- Express app skeleton, Zod env validation, Helmet, CORS, structured logging, error handler, graceful shutdown, Mongoose connection + index verification before listen.
- `GET /api/health` → `{ "status": "ok" }`.
- Models: `User`. Auth endpoints: `POST /api/auth/signup`, `POST /api/auth/login`, optional `GET /api/auth/me`.
- Auth middleware (JWT Bearer verification), role middleware (`fan`, `admin`), auth rate limiter, seed script for admin (from env vars, never hardcoded in git).
- **Exit gate:** Auth unit + Supertest contract tests pass (signup, login, duplicate email, invalid creds, bad JWT, privilege escalation blocked, fan blocked from admin routes).

### Phase 2 — Cricket Simulation Engine & Match Lifecycle
- Models: `Team`, `Player`, `Match`, `Ball`, `MatchResult`, `PlayerMatchStats` (or derived + snapshot — documented in `ARCHITECTURE.md`).
- Pure deterministic state-transition engine (`server/src/simulator/engine.js`) supporting seeded RNG for tests.
- Start with **India vs Australia** (11 simulated players each, labeled illustrative/simulated). Expand to all 4 teams and 6 rotating fixtures once core rules pass.
- T20 rules: 2 innings × 20 overs, 6 legal balls/over, wides/no-balls (+1 extra, no legal ball increment, no-ball triggers free hit), strike rotation, end-of-over switch, next batter, bowler rotation (max 4 overs, no consecutive overs), free-hit dismissal rules, innings end at 10 wickets or 120 legal balls, target = inn1 + 1, immediate chase end, tie handling.
- Weighted outcome probabilities (dot 28%, 1: 30%, 2: 13%, 3: 2%, 4: 12%, 6: 6%, wicket 5%, wide 3%, no-ball 1%).
- Single authoritative serialized simulator targeting **2.5 s** per ball (margin under 3.0 s requirement) with global monotonic `seq` across rolling `matchCycle`s for public id `demo`.
- Atomic persistence (`Ball` + `Match` snapshot) with leader lease / single-instance guard and restart recovery (resumes unfinished match instead of resetting).
- Endpoints: `GET /api/matches`, `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=<seq>`, `POST /api/matches/:id/simulate` (admin only, shares serialized lock with auto simulator).
- **Exit gate:** Comprehensive cricket engine tests + scorecard reconciliation test + simulator restart recovery test + API contract tests pass.

### Phase 3 — Native WebSocket Hub, Replay & Reconnection
- Attach `ws` `WebSocketServer` to the Express HTTP server at `/ws`.
- Match subscription map, heartbeat ping/pong (25–30 s), dead socket cleanup, malformed query rejection, bounded `replayBuffer` and `bufferedAmount` backpressure checks.
- Race-free replay state machine: `REPLAYING` → `DRAINING` → `LIVE` (details in `ARCHITECTURE.md`).
- Batched cursor replay for large `since` gaps so the server never loads full DB history into memory.
- Every ball message includes `{ type: "ball", seq, ... }`.
- Wire committed simulator events (via event emitter / publisher interface ready for Redis in Phase 9) so only committed deliveries broadcast.
- **Exit gate:** Native `ws` tests for multi-client fan-out, match isolation, exact replay ordering, live-during-replay buffering without gaps/dupes, malformed params, slow client handling, and 50-client local load test <1 s max latency.

### Phase 4 — Predictions, Atomic Locking, Settlement & Leaderboard
- Model: `Prediction` with unique index `{ userId, matchId, matchCycle, innings, over }`.
- Endpoints: `POST /api/matches/:id/predictions`, `GET /api/matches/:id/leaderboard`, optional `GET /api/matches/:id/predictions/me`.
- Atomic over-lock coordination with simulator delivery start (transaction touching `Match` doc to prevent write-skew; documented in `ARCHITECTURE.md`).
- Buckets: `0-5`, `6-10`, `11+` (extras included in over total). Points: exact = `10`, adjacent = `3`, opposite = `0`.
- Idempotent settlement after over completion (and on startup recovery for any completed unsettled overs).
- Leaderboard aggregated directly from `SETTLED` prediction records (eliminates double-award drift).
- **Exit gate:** Tests for valid/invalid bucket, duplicate & concurrent duplicate requests, late prediction, race near over start, exact/adjacent/wrong scoring, idempotent retries, match-cycle isolation.

### Phase 5 — Real-Time Fan Chat & Rate Limiting
- Model: `ChatMessage`.
- Endpoints: `POST /api/matches/:id/chat`, `GET /api/matches/:id/chat` (paginated recent approved history).
- Exact sliding-window rate limiter: **5 messages per 10 seconds per user** (6th returns HTTP `429`). Abstracted behind a store interface (in-memory for single-instance, Redis Lua script/sorted set for Phase 9 multi-instance).
- Zod length & sanitization checks, safe React rendering (no `dangerouslySetInnerHTML`), WS broadcast for approved messages only (`type: "chat"`).
- Pre-wired moderation hook (strict stub in Phase 5 unit tests; full LLM moderation enabled in Phase 6).
- **Exit gate:** Chat persistence, broadcast, rate-limit `429` boundary (5 pass, 6th rejected), validation, and safe error handling tests pass.

### Phase 6 — AI Features (Commentary, Ask the Match, Moderation, Summaries)
- Provider abstraction (`server/src/ai/provider.js`) supporting Gemini / Groq / OpenRouter with timeouts, Zod schema validation, token/cost logging, and prompt-injection hardening.
- **A. Async Ball-by-Ball Commentary:** Persistent `AiJob` queue in MongoDB (atomic claim, bounded retries, exponential backoff, dead-letter status). Supports single-ball or micro-batch mode (e.g., 3–5 balls/batch) to survive free-tier rate limits. Strictly grounded in stored ball payload. Deterministic fallback clearly tagged `source: "fallback"`. Broadcasts `type: "commentary"` independently without blocking live balls.
- **B. Ask the Match (`POST /api/matches/:id/ask`):** Allowlisted backend tools (`getMatchScore`, `getTopScorer`, `getTopBowler`, `getPlayerStats`, `getRecentBalls`, `getOverSummary`, `getRequiredRunRate`, `getMatchResult`, `getTeamStats`, `getPartnership`). LLM selects intent/tool + args; backend validates args & runs exact DB/engine calculations; numeric answers deterministically formatted from verified tool output; clear refusal for out-of-scope or unanswerable questions; pinned to consistent `(matchCycle, asOfSeq)`.
- **C. AI Chat Moderation:** Structured JSON `{ allowed, category, reason }`. Abusive/hateful/threatening messages return HTTP `422` and are never persisted or broadcast. Injection-resistant system framing (user text placed in delimited untrusted slot). **Fail-closed:** if moderation provider errors/times out, return HTTP `503` (never publish unmoderated text).
- **D. AI Innings Summary (G2):** Asynchronous job at innings end producing exactly 3 grounded highlights from verified innings aggregates.
- **Exit gate:** Grounding tests, non-blocking latency tests (simulated 5 s LLM delay), refusal tests, prompt injection tests, moderation `422` + fail-closed `503` tests, fallback tagging verification.

### Phase 7 — Complete Mobile-First Frontend & Integration
- Premium dark sports editorial design (deep charcoal/navy surfaces, crisp tabular numerals, electric lime/emerald live accents, high contrast, mobile-first layout — no Cricbuzz branding).
- Home page (`/`) immediately opens the live `demo` match (zero login gate).
- Initial load handshake: REST snapshot (`lastSeq`) → WS `/ws?matchId=demo&since=<lastSeq>`. Client-side gap detection triggers automatic catch-up.
- Navigation tabs/views: Live Match, Scorecard (both innings, current/non-striker/dismissed/yet-to-bat, bowlers, extras, FoW), Commentary (AI vs fallback badge), Predictions (bucket picker, server lock state, results, history), Leaderboard, Fan Chat (timestamps, 422/429 inline feedback), Ask AI (suggested prompts, grounded badges, refusals), Match History & Analytics (Recharts: over-by-over runs, innings comparison, RRR trend, momentum, labeled win-prob estimate).
- Auth modal/pages (Signup/Login), Admin panel (trigger simulate, observability metrics).
- Accessibility: semantic HTML, keyboard focus rings, form labels, polite throttled `aria-live` updates (wicket/over/match-end only — not spamming every ball), `prefers-reduced-motion`, loading/empty/error states.
- **Deploy early:** Push first working end-to-end production build as soon as Phase 7 passes!

### Phase 8 — Automated Testing, Load Testing, Security Audit & Production Deployment
- Full contract test suite matching official rubric endpoints.
- Playwright E2E suite (open live match, signup, predict, receive WS ball, reconnect, leaderboard, chat, ask AI, mobile viewport).
- Custom `scripts/load-test.js`: 50+ simultaneous WS clients against the **deployed HTTPS/WSS URL**, verifying 0 missing, 0 duplicate, 0 out-of-order, **every single delivery ≤ 1,000 ms** (min/median/p95/p99/max logged honestly). Also test 30 s disconnect + reconnect replay while live balls arrive, concurrent prediction boundary race, and AI outage resilience.
- Security checklist review (npm audit, headers, authz matrix, CORS, rate limits, NoSQL injection, secret scan of git history).
- Update `TEST_REPORT.md` with real measured output only.

### Phase 9 — Redis Multi-Instance Scaling (G1) & Bonus Features
- **G1:** Event bus abstraction switched to Redis Pub/Sub across 2 backend instances (1 authoritative simulator via distributed Redis/Mongo lease, 2 WS hubs) + shared Redis sliding-window chat rate limiter. Verify with a real two-instance integration test!
- **Bonus (if time remains after G1 + deployed load test pass):**
  1. Offline scorecard PWA (manifest + service worker caching shell & last scorecard, explicit stale banner, WS catch-up on reconnect).
  2. Voice "Ask the match" (Web Speech API with text fallback + optional `speechSynthesis`).
  3. Web Push wicket notifications (VAPID, explicit opt-in, deduplicated by `(matchCycle, seq)`).

### Phase 10 — Final Documentation, Verification & Interview Prep
- Complete `README.md`, `ARCHITECTURE.md`, `REQUIREMENTS.md`, `AI_USAGE.md`, `TEST_REPORT.md`.
- Screenshots of live desktop + mobile views.
- Final incognito browser check + mobile phone check + live 50-client test check.
- Prepare concise walkthrough answers for the 3 explicit interview prompts + follow-ups (and draft the 3-line submission summary ≤ 600 chars for the user to review and submit manually).

---

## 5. Realistic Day-by-Day Schedule (Dec 21 – Dec 27, 2026)

| Date | Focus | Target Deliverable & Commit Milestone |
|---|---|---|
| **Dec 21 (late night)** | Phase 0 (+ optionally kick off Phase 1) | Planning docs reviewed & approved; repo initialized |
| **Dec 22** | Phase 1 + Phase 2 | Auth/RBAC + Mongo models + full T20 engine + rolling `demo` simulator + unit/contract tests |
| **Dec 23** | Phase 3 + Phase 4 | Native `ws` hub + replay state machine + predictions/atomic lock/leaderboard + 50-client local test |
| **Dec 24** | Phase 5 + Phase 6 | Fan chat + 5/10 s limiter + AI provider, async commentary queue, Ask the Match tools, moderation `422`, innings summary (G2) |
| **Dec 25** | Phase 7 + **Early Deploy** | Complete mobile-first React UI + Recharts analytics + deploy same-origin HTTPS/WSS app live |
| **Dec 26** | Phase 8 + Phase 9 | Playwright E2E + deployed 50-client load test + security audit + G1 Redis 2-instance scaling + selected bonus (PWA / Voice) |
| **Dec 27** | Phase 10 + Buffer | Fix any load-test bottlenecks, push notifications (if buffer allows), final docs, incognito check, final live verification, user submits before **11:59 PM IST** |

*(Buffer built into Dec 27 so we are never scrambling near the deadline. Genuine commits made each day across Dec 21–27 satisfy the "commits across the 5 days" checklist naturally.)*

---

## 6. Deployment & Cost Considerations (Action Required Before Purchase)

### Crucial Architecture Choice: Same-Origin Always-On Hosting
Automated competition tests will likely hit both REST (`/api/...`) and WebSocket (`/ws?...`) on the **single submitted live URL**.
- **Avoid:** Vercel frontend + separate sleeping backend (Vercel rewrites do **not** proxy persistent WebSockets reliably; Render free tier sleeps after 15 min idle, killing the continuous simulator and breaking automated tests!).
- **Recommended Options (awaiting your approval before any paid signup):**

| Option | Estimated Cost (Dec 21 – Jan 31, ~1.5 mo) | Pros | Cons |
|---|---|---|---|
| **A. Railway (Hobby) + MongoDB Atlas** | ~$5/mo Railway + Atlas storage (see below) | Always-on Docker/Node, native WSS, built-in Redis add-on (~$1–2/mo), easy env vars, zero sleep | Usage-based billing requires monitoring |
| **B. Single VPS (Hetzner / DigitalOcean Droplet) + Caddy** | ~$6–12/mo total (can self-host Mongo + Redis!) | 25–50 GB SSD easily holds 41+ days of balls, zero DB quota surprises, full control, cheap | Requires basic Linux/Docker/systemd setup & automated backups |
| **C. Render Starter ($7/mo) + Atlas** | $7/mo Render + Atlas storage | Very simple Git deploy, native WSS, no sleep | Needs paid Redis or Upstash for G1; Atlas storage check still applies |

### Critical Math: Database Storage & AI Quota Until Jan 31, 2027
1. **MongoDB Atlas M0 (512 MB free) risk:**
   - At 2.5 s/ball → **34,560 balls/day**.
   - Over 41 days (Dec 21 → Jan 31) → **~1,416,960 ball docs**.
   - Even with lean documents (~400 B + ~120 B indexes ≈ 520 B/doc) → **~737 MB**, which **exceeds Atlas M0's 512 MB cap** around late January (before Jan 31!).
   - With full commentary strings stored per ball (+100–150 B) → **~950 MB**!
   - **Mitigations (pick before Phase 8 deploy):**
     - **Recommended:** Self-hosted MongoDB on a 25 GB VPS (Option B) **OR** Atlas Flex / M2 paid tier (approval needed), keeping 100% of balls forever with zero truncation.
     - Alternative if staying free: tune interval to ~2.85 s/ball? Still dangerously close to 512 MB with commentary + indexes + chat + predictions. **Do not risk a mid-January disk-full crash.**
2. **LLM Daily Volume (~34,560 commentary lines/day):**
   - Free-tier RPM/RPD caps on Gemini/Groq can be exhausted within hours if called once per ball continuously.
   - **Mitigations:**
     - Bounded micro-batching (e.g., 5 deliveries per LLM call → ~6,912 calls/day, ~4.8 calls/min) plus low-cost fast model (e.g., Gemini 2.5 Flash-Lite / Groq Llama 8B / OpenRouter cheap model).
     - Strict circuit breaker + per-day budget cap + clearly labeled deterministic fallback commentary (`source: "fallback"`) when quota is exhausted, so the live match, Q&A, and moderation never break.
     - Separate API keys / quotas or reserved capacity for **Ask the Match** and **Moderation** (high evaluation visibility) so background commentary cannot starve interactive features!

---

## 7. Testing Strategy

| Layer | Tooling | What It Verifies |
|---|---|---|
| **Unit** | Vitest | Cricket engine rules (every edge case, seeded determinism), scoring buckets, run-rate math, prompt-injection sanitizer, fact-checker |
| **API Contract** | Vitest + Supertest | Exact status codes & JSON shapes for every mandatory endpoint, authz matrix, validation errors, `422` moderation, `429` chat limit |
| **DB Concurrency** | Vitest + `MongoMemoryReplSet` | Unique index enforcement, concurrent duplicate predictions, prediction vs over-start race, atomic ball+seq writes, idempotent settlement |
| **WebSocket** | Vitest + native `ws` | Fan-out, match isolation, exact replay ordering, live-event buffering during replay, dedup, malformed URL, heartbeat, backpressure |
| **AI Guardrails** | Vitest (mocked + live smoke) | Tool selection, exact numeric grounding, unsupported question refusal, prompt injection resistance, fail-closed moderation, non-blocking commentary |
| **E2E** | Playwright | Full mobile & desktop user journeys: watch live, signup, predict, reconnect, leaderboard, chat, ask AI |
| **Load / Perf** | `scripts/load-test.js` | 50+ concurrent WS clients on **live deployed URL**, max delivery latency ≤ 1,000 ms, 0 missing/dupe/out-of-order, 30 s disconnect + reconnect catch-up |
| **CI** | GitHub Actions | Automated lint, unit/integration tests, and Vite build on every push/PR |

---

## 8. Major Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **50-client WS max latency > 1 s** (network spikes, event-loop stalls, GC) | Medium | High (20 pts) | Pre-serialize JSON payload once per ball (not per client!), avoid per-client DB queries, run async AI off critical path, deploy in region close to MongoDB + test clients (e.g., Mumbai/Singapore), measure *max* latency not just avg |
| **MongoDB 512 MB cap filled before Jan 31** | High (if M0) | Critical | Lean ball docs + VPS/paid DB (approval required) + disk usage metric in admin health |
| **LLM quota exhausted by 34k balls/day** | High | High (18 pts) | Micro-batch commentary, reserve quota/fallback pool for Ask & Moderation, circuit breaker, tagged deterministic fallback |
| **Race condition during WS reconnect replay** | Medium | High (20 pts) | Register socket before DB query, `REPLAYING → DRAINING → LIVE` buffer with seq dedup, stress-tested with forced concurrent balls |
| **Race condition: prediction submitted right as over starts** | Medium | High (15 pts) | MongoDB transaction touching the `Match` document on both paths + unique compound index |
| **Wrong deployment topology (CORS / WS proxy failure)** | Medium | Critical | Same-origin Node server serving `client/dist`, `/api/*`, and `/ws` under one HTTPS/WSS domain |
| **Overlapping simulator ticks on restart or multi-instance** | Medium | High (12 pts) | Non-overlapping `setTimeout` scheduling (not `setInterval`), in-process mutex, DB/Redis leader lease, atomic `seq` unique index |
| **Unbounded replay query OOM on `since=0`** | Medium | Medium | Cursor/batched MongoDB streaming (`batchSize(100)`) with `ws.bufferedAmount` backpressure checks |
| **Scope creep running out of time before Dec 27** | Medium | High | Strict M1–M7 gate, early deploy on Dec 25, G1/G2 & Bonus isolated to Dec 26–27 |

---

## 9. Ambiguities in the Official Competition Specification

These items are **not** explicitly nailed down in the official competition screenshots and need our documented default choices:

1. **Over numbering (0-based vs 1-based):** Propose **1-based** (`over: 1` = balls `0.1`–`0.6`, matching cricket broadcasts; range `1..20`).
2. **Incomplete final over predictions** (innings ends via 10 wickets or chase completed mid-over): Propose **scoring based on actual runs scored in that partial over** if at least 1 delivery occurred (with `incompleteOver: true`), vs voiding the prediction. *(Confirm preference before Phase 4.)*
3. **`matchCycle` on prediction requests:** Automated tests send `{ innings, over, bucket }` without `matchCycle`. Server defaults to the active `matchCycle` (frontend optionally includes `matchCycle` to prevent stale-tab submissions across fixture rollovers).
4. **WS `since` omitted:** Propose starting at current `lastSeq` (live only) so casual page loads do not stream thousands of historical balls; explicit `since=0` replays everything.
5. **REST `GET /api/matches/:id/balls?since=<seq>` omitted/invalid:** Missing `since` defaults to `0`; non-integer/negative returns HTTP `400`.
6. **Exact response bodies for unspecified endpoints:** Keep all mandatory keys exact and add helpful extra fields consistently (`leaderboard`, `currentUserRank`, `matchCycle`, `asOfSeq`, `toolsUsed`, `grounded`, etc.).
7. **Chat history endpoint:** Spec lists `POST /api/matches/:id/chat`; we add `GET /api/matches/:id/chat` for loading persisted approved history on page load.
8. **`POST /api/matches/:id/simulate` behavior:** Propose advancing 1 ball per call using the same simulator lock (optional `{ count }` capped at e.g. 6 for admin convenience), returning `{ ball, match }`.
9. **Chat rate limit HTTP status:** Spec states 5 msgs / 10 s and `422` for abuse; standard HTTP `429 Too Many Requests` (with `Retry-After` header) is used for rate-limit breaches.
10. **AI moderation provider outage:** Spec doesn't say fail-open vs fail-closed. Security-first choice: **fail-closed (HTTP `503`)** so unmoderated/abusive text is never published.
11. **"Tool names kept exactly" checklist item:** No specific AI tool names were present in the provided screenshots. We will document our allowlisted tool names clearly and double-check if any competition addendum defines fixed names.
12. **Timeline wording ("5 days" vs Dec 21–27):** Dec 21 00:00 to Dec 27 23:59 IST spans 7 calendar days (~6 days remaining from now). Our schedule tracks the actual countdown to Dec 27, 11:59 PM IST.

---

## 10. Technical Interview Preparation Focus

Throughout implementation, we will build concise notes in `ARCHITECTURE.md` answering the three explicit walkthrough questions plus likely follow-ups:
1. **How a reconnecting fan gets missed balls** (snapshot `lastSeq`, `REPLAYING → DRAINING → LIVE` buffer, batched Mongo index query, dedup, zero race condition).
2. **How we stop the AI from inventing stats** (separation of LLM intent vs deterministic calculation, allowlisted tools, Zod schemas, fact-checking gate, deterministic numeric formatting, explicit refusal, `asOfSeq` snapshot pinning, fallback tagging).
3. **What breaks first at 100,000 fans** (single Node process socket memory ~1–2 GB+, outbound network bandwidth fan-out math: 100k × 500 B / 2.5 s ≈ 20 MB/s = 160 Mbps egress minimum, TLS overhead, single-thread serialization/write loops, slow clients consuming RAM buffers, DB read amplification on mass reconnect thundering herd, Redis Pub/Sub sharding & edge WS gateways — never claiming we tested 100k!).
