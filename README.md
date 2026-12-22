# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

> **India AI Open 2026 — Round 2 (Full Stack Developer track · Solo)**
> Real-time simulated T20 cricket match centre with native WebSocket fan-out, zero-gap replay reconnection, next-over predictions & leaderboard, moderated fan chat, grounded ball-by-ball commentary, and database-grounded **Ask the Match** AI.
>
> *All teams, players, attributes, fixtures, probabilities, and match outcomes are clearly labeled as **simulated**.*

---

## Live Deployment & Test Accounts

- **Live URL:** **https://krikbuzz-live-50wv.onrender.com** *(same-origin HTTPS + native `wss://` on Render Singapore, connected to MongoDB Atlas M0 Mumbai + Gemini `gemini-3.1-flash-lite`)*
- **Admin test login:** Configured securely via `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables (never committed to Git).
- **Fan test account:** Anyone can create a fan account via **Sign In → Create Account** (`POST /api/auth/signup`). Watching the live match requires **no login**.

> **Uptime note:** Currently running on Render Free (sleeps after 15 min idle if unvisited; upgradeable 1-click to Render Starter $7/mo for zero-sleep uptime through Jan 31, 2027 with the exact same URL).

---

## Feature Completion Status

| Area | Status | Notes |
|---|---|---|
| **M1** Auth & RBAC (`fan` / `admin`) | Verified | bcryptjs, HS256 JWT, DB role re-check, rate limiting, no signup escalation |
| **M2** Live feed & T20 simulation engine | Verified | Always-live `demo` ID, 2.5 s tick, monotonic `seq`, 3-day rolling Ball TTL, reconciled stats |
| **M3** Native WebSocket & replay | Verified (live!) | 50-client live `wss://` test **PASS**: 500/500 received, 0 missing/dupes/out-of-order, median `74ms`, p95 `288ms`, max `934ms` |
| **M4** Predictions & leaderboard | Verified | `0-5`/`6-10`/`11+`, atomic `Match.predWriteToken` lock, idempotent settlement, `VOID` incomplete overs |
| **M5** Fan chat & moderation | Verified | Real-time WS broadcast, exact `5 msgs / 10 s` (`429`), abuse blocked (`422`), fail-closed (`503`) |
| **M6** Grounded AI features | Verified | Async micro-batched commentary (`llm` vs `fallback`), 10-tool **Ask the Match** w/ refusal, injection-resistant moderation |
| **G2** AI innings summary | Verified | 3 grounded highlights generated asynchronously per innings |
| **M7** Mobile-first UI, CI, Docker, docs | Built & Verified | Vite build clean (196 KB gzip), 54/54 tests, 0 prod vulns, GitHub Actions CI, Dockerfile |
| **G1** Redis 2-instance WS scaling | Planned (Phase 9) | Adapter-ready (`eventBus` / `rateLimitStore` boundaries designed) |
| **Bonus** PWA / Voice / Push | Planned (Phase 9) | Optional after live deploy verification |

---

## Tech Stack

- **Frontend (`client/`):** React 19, Vite 6, Tailwind CSS v4, Lucide icons, Recharts, native browser `WebSocket`
- **Backend (`server/`):** Node.js 22 LTS, Express 5, `ws`, MongoDB + Mongoose 9, `bcryptjs`, `jsonwebtoken`, Zod 4, Helmet, CORS, Pino
- **AI:** Provider-agnostic REST abstraction (`gemini`, `groq`, `openrouter`, or `disabled` safe fallback) with Zod validation & deterministic numeric grounding
- **Testing & CI:** Vitest, Supertest, `mongodb-memory-server` (wiredTiger replica set), native `ws` tests, custom 50-client load script (`scripts/load-test.js`), GitHub Actions

---

## Local Setup

```bash
# 1. Clone and install workspace dependencies
npm install

# 2. Create server environment file (never commit .env!)
cp .env.example .env
# Edit .env with your MONGODB_URI and a 32+ char random JWT_SECRET

# 3. Optional: seed admin account (requires ADMIN_EMAIL & ADMIN_PASSWORD in .env)
npm run seed:admin

# 4. Run backend (port 5000) & frontend dev server (port 5173, proxies /api and /ws)
npm run dev:server
npm run dev:client
```

### Production Single-Origin Build

```bash
npm run build   # outputs client/dist
npm start       # serves client/dist, /api/*, and /ws on ONE port
```

Or with Docker:

```bash
docker build -t krikbuzz-live .
docker run -p 5000:5000 --env-file .env krikbuzz-live
```

---

## Environment Variables

See [.env.example](.env.example) for all options:
- **Core:** `NODE_ENV`, `PORT`, `LOG_LEVEL`, `CLIENT_ORIGIN`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`
- **Rate Limits:** `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX`
- **Admin Bootstrap:** `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`
- **Simulator & Storage:** `SIMULATOR_ENABLED`, `SIMULATOR_INTERVAL_MS` (`2500`), `DEMO_MATCH_ID` (`demo`), `BALL_RETENTION_DAYS` (`3` — rolling TTL keeps Atlas M0 512 MB well under capacity; `0` disables)
- **AI:** `AI_PROVIDER` (`disabled|gemini|groq|openrouter`), `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_COMMENTARY_BATCH_SIZE`, `AI_COMMENTARY_ENABLED`

---

## Mandatory API Contract

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /api/health` | Public | Returns `{ "status": "ok" }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `201` `{ token, user }` (always `role: "fan"`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `200` `{ token, user }` |
| `GET /api/matches` | Public | Lists matches including `demo` |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ balls: [...] }` for all `seq > since`, ascending |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Native WebSocket emitting `{ type: "ball", seq, ... }` |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`) |
| `GET /api/matches/:id/leaderboard` | Public | Derived from settled predictions |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`, `422` abuse, `429` >5/10 s, `503` mod outage |
| `POST /api/matches/:id/ask` | Public | `{ question }` → `{ answer, grounded, refused, toolsUsed, asOfSeq }` |
| `POST /api/matches/:id/simulate` | Admin | Advances 1–6 balls using the same simulator mutex |

Supporting endpoints: `GET /api/auth/me`, `GET /api/matches/:id`, `GET /api/matches/:id/history`, `GET /api/matches/:id/chat`, `GET /api/matches/:id/predictions/me`, `GET /api/admin/metrics` (admin only).

---

## Testing Commands

```bash
npm test                                                                     # 9 files, 54 tests
npm run build                                                                # Vite production build
npm audit --omit=dev                                                         # 0 vulnerabilities
node scripts/load-test.js --url=wss://<YOUR_HOST>/ws --matchId=demo --clients=50 --duration=20
```

See [TEST_REPORT.md](TEST_REPORT.md) for measured results.

---

## Deployment (Minimal / Free Cost)

> **Important:** Automated tests expect both `/api/*` and `wss://<host>/ws` on the **same submitted HTTPS origin**, and the simulator must run continuously until **Jan 31, 2027**. Do **not** deploy the backend on serverless functions or sleeping free tiers (e.g., Render Free sleeps after 15 min idle).

1. **Database:** MongoDB Atlas **M0 Free (512 MB)** with `BALL_RETENTION_DAYS=3` (measured `avgObjSize = 440 B` → ~103k retained balls ≈ ~70–85 MB incl. indexes & commentary ≈ **~15% of M0**). `Match.lastSeq` and `MatchResult` archives remain permanent.
2. **Always-on App Host (same-origin Docker/Node):**
   - **Free option:** Oracle Cloud Always Free VM + Docker + Caddy (automatic HTTPS/WSS).
   - **Low-cost simple option:** Railway Hobby (~$5/mo) or Render Starter ($7/mo) deployed directly from this repo's `Dockerfile`.
3. **LLM (optional free tier):** Add a free **Gemini** (`AI_PROVIDER=gemini`) or **Groq** (`AI_PROVIDER=groq`) key to `.env`. Micro-batching (`AI_COMMENTARY_BATCH_SIZE=5`) cuts calls by 80%; without a key, the app runs transparently in deterministic `fallback` / `baseline_rule_filter` mode.
4. **Post-deploy verification:** Open the live URL in Incognito + mobile phone, verify `GET /api/health`, run `scripts/load-test.js` with `--clients=50`, and confirm **0 missing, 0 duplicates, 0 out-of-order, max latency ≤ 1000 ms**.

---

## Documentation & AI Disclosure

- [ARCHITECTURE.md](ARCHITECTURE.md) — Diagrams, schema, replay state machine, concurrency, AI grounding, 100k-fan scaling analysis
- [REQUIREMENTS.md](REQUIREMENTS.md) — Requirements traceability matrix
- [TEST_REPORT.md](TEST_REPORT.md) — Real measured test & benchmark output
- [AI_USAGE.md](AI_USAGE.md) — Honest, chronological AI usage log
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) — Phased execution plan & spec ambiguities

## Known Limitations
- Simplified v1 cricket rules: byes, leg-byes, extra running runs off wides/no-balls, and run-outs on free hits are omitted.
- Raw `Ball` documents expire after `BALL_RETENTION_DAYS=3` (default) to fit Atlas M0; older fixtures remain summarized in `MatchResult`.
- Remote deployed 50-client WSS load test and Playwright E2E browser automation remain to be executed once the live host is provisioned.
- Redis 2-instance WS scaling (G1) and bonus PWA/Voice/Push features are optional Phase 9 work.
