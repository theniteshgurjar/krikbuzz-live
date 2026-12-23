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

### 2026-12-21 — Phase 2: Cricket Simulation Engine & Match Lifecycle
- **AI-assisted tasks:**
  - Built 4 illustrative simulated squads (`IND`, `AUS`, `ENG`, `RSA`, 11 players each, ≥6 bowlers) and 6-fixture rotating schedule (`teams.js`).
  - Built pure deterministic T20 simulation engine (`engine.js`) with seeded mulberry32 PRNG, exact spec outcome weights, extras (`WD`/`NB`), free-hit protection, strike rotation, bowler rotation (max 4 overs, no consecutive overs), chase/tie/rollover logic preserving monotonic `seq`, and raw-ball reconciliation helper.
  - Added Mongoose models (`Team`, `Player`, `Match`, lean `Ball`, `MatchResult`), hydration serializer (`matchSerializer.js`), transactional serialized simulator service (`simulatorService.js`) with in-process mutex, and non-overlapping `setTimeout` scheduler (`scheduler.js`).
  - Implemented `GET /api/matches`, `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=<seq>`, `GET /api/matches/:id/history`, and admin-only `POST /api/matches/:id/simulate`.
  - Fixed Mongoose 9 deprecation (`new: true` → `returnDocument: 'after'`).
- **Actual test results:** `4` test files, `27/27` tests passed (`engine.test.js`, `simulator.test.js`, `auth.test.js`, `health.test.js`). Measured stored `Ball` size: `avgObjSize = 440 B` (50-doc sample).
- **Human review status:** Pending developer review before Phase 3.

### 2026-12-21 — Phase 2 TTL Addendum & Phase 3: Native WebSocket Hub & Replay
- **AI-assisted tasks:**
  - Added configurable 3-day rolling TTL index on `Ball.createdAt` (`BALL_RETENTION_DAYS=3`, `syncBallRetentionIndex()` using `Ball.db.db.command` for `collMod`) so MongoDB Atlas M0 (512 MB free) stays well within quota (~15%) past Jan 31, 2027 without ever deleting `Match.lastSeq` or `MatchResult` archives.
  - Installed `ws` (`^8.18.0`) and built `server/src/websocket/hub.js` implementing `/ws?matchId=<id>&since=<seq>`, pre-serialized single-pass fan-out, heartbeat ping/pong, malformed query rejection, backpressure limits (`bufferedAmount`, `replayBuffer`), and atomic `REPLAYING → DRAINING → LIVE` replay buffering.
  - Created `scripts/load-test.js` (measuring commit→client latency + clock-skew-independent fan-out spread).
  - Caught and fixed a real race condition via `ws.test.js`: attaching `ws` listeners *before* `await Match.findOne(...)` prevents immediate client messages/pongs/closes from being dropped.
- **Actual test results:** Full suite passed `5/5` files, `33/33` tests (`24.20s`), local 50-client test `maxCommitToAll50Ms = 32ms` across 5 deliveries (zero missing, zero dupes, zero out-of-order). `simulator.test.js` TTL index sync (`3 → 7 → 0` days) passed.
- **Human review status:** Pending developer review before Phase 4.

### 2026-12-21 — Phase 4: Predictions, Atomic Over Locking, Settlement & Leaderboard
- **AI-assisted tasks:**
  - Committed Phase 3 as `99c50b8`.
  - Implemented `Prediction` model with unique index `{ userId, matchId, matchCycle, innings, over }`, Zod validator (`0-5` | `6-10` | `11+`, optional `matchCycle`), pure scoring helper (`10` exact / `3` adjacent / `0` wrong), transactional `submitPrediction` (write-conflict fence on `Match.predWriteToken`), idempotent `settleOverPredictions` + `voidUnstartedInningsPredictions` + startup `recoverUnsettledPredictions`, and MongoDB aggregation-based `getLeaderboard`.
  - Wired `POST /api/matches/:id/predictions`, `GET /api/matches/:id/predictions/me`, `GET /api/matches/:id/leaderboard`, post-commit settlement, and WS `leaderboard` broadcasts.
- **Actual test results:** Full suite run passed `5/6` files (`41/42`); fixed test expectation bug in `predictions.test.js` (`7` runs made `'11+'` adjacent to `'6-10'` → adjusted over to `4` runs `WD+NB+1+1` to verify `10/3/0`). Re-run of `predictions.test.js` passed `9/9` (`7.98s`). Total: **`42/42` tests passing across `6` files**.
- **Human review status:** Pending developer review before Phase 5.

### 2026-12-21 — Phase 5: Real-Time Fan Chat & Sliding-Window Rate Limiting
- **AI-assisted tasks:**
  - Committed Phase 4 as `d986cc7`.
  - Implemented `ChatMessage` model, Zod chat validators (`1..300` chars), pluggable exact sliding-window rate limiter (`5` messages / `10s` per fan, returning `429` + `Retry-After` before moderation runs), conservative baseline moderation filter (tagged `baseline_rule_filter`), fail-closed `503` error handling, `POST /api/matches/:id/chat`, `GET /api/matches/:id/chat`, and WS `chat` broadcast wiring.
- **Actual test results:** `chat.test.js` passed `5/5` (`9.64s`). Cumulative verified tests across Phases 1–5: **`47/47` passing across `7` files**.
- **Human review status:** Pending developer review before Phase 6.

### 2026-12-21 — Phase 6: AI Provider, Commentary Queue, Ask the Match, Moderation & Innings Summary (G2)
- **AI-assisted tasks:**
  - Committed Phase 5 as `7168b51`.
  - Built vendor-agnostic LLM client (`server/src/ai/provider.js`) supporting `gemini`, `groq`, `openrouter`, and `disabled` via native `fetch` + `AbortController` (API key sent via header for Gemini, never URL query).
  - Built persistent `AiJob` queue (48h TTL) and async micro-batching `aiWorker.js` (up to 5 deliveries/call, bounded retries, non-blocking, tagged `llm` vs `fallback`).
  - Built grounded commentary (`commentary.js`) with forbidden-term & numeric-fact verification, injection-resistant fail-closed LLM moderation (`moderation.js`, escapes delimiter breakout tag), 10 allowlisted DB-read tools (`tools.js`) + `askMatch.js` deterministic numeric formatting + explicit refusals, and G2 3-highlight innings summaries (`inningsSummary.js`).
  - Added `completedInningsState` snapshot to `engine.js` events so innings-2 summaries still have stats after match rollover.
- **Actual test results:** `ai.test.js` passed `6/6` (`9.05s`). Cumulative verified tests across Phases 1–6: **`53/53` passing across `8` files**.
- **Human review status:** Pending developer review before Phase 7.

### 2026-12-21 — Phase 7: Mobile-First React Frontend & Same-Origin Serving
- **AI-assisted tasks:**
  - Scaffolded `client/` workspace with React 19, Vite 6, Tailwind v4, Lucide icons, and Recharts (intentionally omitted Redux boilerplate to keep state lean and interview-defensible via `useMatchSocket` + React state).
  - Built dark sports-editorial UI (`#0B101B` pitch navy, `#B8FF4F` electric lime live pulse, `Barlow Condensed` + `Inter` tabular numerals, zero Cricbuzz branding) with immediate live match view (no login gate), desktop horizontal tabs + mobile bottom nav bar.
  - Built all views: `ScoreboardHero`, `ScorecardView`, `CommentaryFeed` (w/ `AI` vs `Fallback` badges + G2 innings summary card), `PredictionsPanel` (server lock state + history), `LeaderboardView`, `ChatPanel` (`422`/`429`/`503` feedback), `AskAiPanel` (tool/refusal/asOfSeq badges), `AnalyticsHistoryView` (Recharts over-by-over runs + fixture archive), and `AuthModal`.
  - Built `useMatchSocket` implementing REST snapshot → WS `since=lastSeq` handshake, gap detection catch-up, exponential backoff reconnect, and throttled polite `aria-live` announcements.
  - Configured same-origin SPA serving + Helmet CSP (allowing Google Fonts + `ws:`/`wss:`) in `server/src/app.js`.
- **Actual build/test results:** `npm run build` succeeded in `3.66s` (`index.js` 196.40 kB gzip, CSS 6.69 kB gzip); `health.test.js` passed `2/2` after SPA fallback.
- **Human review status:** Pending developer review before Phase 8.

### 2026-12-21 — Phase 8: Observability, Docker, CI, Security Verification & Docs
- **AI-assisted tasks:**
  - Committed Phase 7 as `edd45dc`.
  - Added admin-only `GET /api/admin/metrics` (`adminRoutes.js`, `admin.test.js`), multi-stage non-root Node 22 LTS `Dockerfile` + `.dockerignore`, and GitHub Actions CI (`.github/workflows/ci.yml`).
  - Wrote `README.md` (setup, contracts, minimal/free deployment guide, honest limitations) and `TEST_REPORT.md` (real measured results only).
- **Actual verification results:** `npm test` passed **`9/9` files, `54/54` tests** (`45.26s`, local 50-client WS max `32ms`, `Ball` `avgObjSize=440 B`). Secret scan returned `NO_SECRETS_FOUND`. `npm audit --omit=dev`: `0` vulnerabilities.
- **Human review status:** Pending developer review & live deployment provisioning (no paid infra purchased without approval).

### 2026-12-21 — Phase 9: G1 Redis Pub/Sub Scaling & Bonus Features (Offline PWA + Voice Ask AI)
- **AI-assisted tasks:**
  - Committed Phase 8 + mobile-first UI redesign + rollover fix as `1f1697f`.
  - Installed `ioredis@^5.6.0` and built `server/src/websocket/eventBus.js` (dual-connection Redis Pub/Sub with `originId` self-echo skip + memory fallback) and `server/src/middleware/redisChatRateLimit.js` (atomic Lua sliding-window `5/10 s` script across instances). Wired into `env.js` and `index.js`.
  - Built Bonus **B1 Offline Scorecard PWA**: `client/public/manifest.webmanifest`, `icon.svg`, `sw.js` (app-shell cache-first, `/api/matches/*` network-first w/ `X-Krikbuzz-Cached: true` header, never caches `/ws` or mutations), service worker registration in `main.jsx`, stale offline banner in `App.jsx`, and Helmet CSP `manifestSrc`/`workerSrc`.
  - Built Bonus **B2 Voice "Ask the Match"**: native browser `SpeechRecognition` mic button + optional `speechSynthesis` read-aloud button in `AskAiPanel.jsx` with clean text fallback.
- **Actual verification results:** `tests/redis.scale.test.js` passed `1/1` (two real HTTP+WS hubs over an in-process Pub/Sub test double — live Redis daemon test remains to be run when `REDIS_URL` is provisioned). `npm run build` passed (`6.85s`). `npm audit --omit=dev`: `0` vulnerabilities. Cumulative automated tests: **`55/55` across `10` files**.
- **Human review status:** Pending developer review before Phase 10 final submission polish & live deploy.

### 2026-12-22 — Phase 10: Pre-Submission Verification & Deployment Prep
- **AI-assisted tasks:**
  - Committed Phase 9 as `813a660`.
  - Completed final local audit, secret scan (`NO_SECRETS_FOUND`), and submission readiness checklist (keeping deployment, GitHub push, and competition submission strictly for the developer to perform manually).
- **Human review status:** Developer to deploy live URL, run remote 50-client `scripts/load-test.js`, push to a public GitHub repo created after Dec 21, and submit before **Dec 27, 2026, 11:59 PM IST**.

### 2026-12-22 — Live Deployment & Production Verification (Render + Atlas + Gemini)
- **Live URL:** `https://krikbuzz-live-50wv.onrender.com` (Docker, Singapore region, MongoDB Atlas M0 Mumbai, Gemini `gemini-3.1-flash-lite`).
- **Actual live verification results:**
  - `GET /api/health` (`200`, `{"status":"ok"}`), SPA (`200`), PWA manifest & service worker (`200`).
  - Live Gemini `POST /api/matches/demo/ask` grounded answer (`1199ms`, `getTopScorer`) and weather refusal (`1582ms`).
  - Live Gemini commentary confirmed (`llm:68`, `llm:69`).
  - Live REST & WS reconnect replay (`since=67` → `[68..74]`, strictly consecutive, 0 gaps/dupes).
  - Real 50-client `wss://` load test: **PASS** — `500/500` delivered, `0` missing/dupes/out-of-order, `median=74ms`, `p95=288ms`, `max=934ms`.
- **Human review status:** Verify in Incognito & mobile phone; decide whether to upgrade Render Free → Starter ($7/mo) before Dec 27 for guaranteed zero-sleep uptime through Jan 31, 2027.

### 2026-12-23 — Fixed-Viewport UI, Commentary Fallback Fixes, Prediction Toasts & Wicket Push (B3)
- **AI-assisted tasks:**
  - Redesigned frontend into a fixed-viewport `h-dvh` app shell with internal scrolling across Commentary, Chat, Ask AI, Predictions, Scorecard, Leaderboard, and History so controls never scroll off-screen; removed all emojis across frontend components in favor of crisp Lucide icons and numbered rank pills.
  - Diagnosed stuck `pending(null)` commentary on live Render (`1341..1352`): added stuck-`PROCESSING` job reclamation (`>45s`), drained up to `50` pending jobs immediately during `429` cooldown, tightened stale-backlog collapse to `batchSize * 2`, replaced `"— commentary updating…"` with instant grounded text, and raised `recentBalls` refresh limit (`24 → 120`).
  - Upgraded `PredictionsPanel` (points/streak/exact stats strip, live over-progress lock bar, tactile bucket cards, vivid win/close/miss/void result cards) and added `prediction_result` WebSocket events + `ToastStack` alerts for wins (`+10`), close calls (`+3`), misses (`0`), and voids.
  - Added Bonus **B3** Wicket alerts (in-app toast + opt-in browser `Notification` API toggle in header, deduplicated by `matchCycle + seq`).
- **Actual verification results:** `npm run build` clean; `ai.test.js` + `simulator.test.js` (`15/15`) and `predictions.test.js` (`9/9`) passed.
- **Human review status:** Approved by developer and pushed to `origin/main` for Render auto-redeploy.

---

## Known Limitations (Updated Per Phase)
- Dev-dependency `npm audit` still reports 6 advisories inside test-only tooling (not bundled into production runtime; to monitor before Phase 8).
- `POST /api/matches/:id/simulate` admin route arrives in Phase 2 (RBAC middleware verified with test route in Phase 1).
- No `.env` committed; developer creates local `.env` from `.env.example` when running server manually.
