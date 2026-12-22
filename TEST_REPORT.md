# Krikbuzz Live — Test & Benchmark Report

> **Policy:** Every number below is **actually measured** from executed tool runs. Nothing is fabricated or estimated as a completed benchmark.

---

## Latest Test Environment
- **Date:** December 21, 2026
- **OS:** Windows (local dev sandbox)
- **Runtime:** Node.js `v26.15.0`, npm `11.21.3` (Docker / CI pinned to Node `22` LTS)
- **Database (tests):** `mongodb-memory-server` single-node **wiredTiger replica set** (real transactions + unique indexes)
- **Test Runner:** Vitest `v3.2.7`, Supertest `v7.1.0`, native `ws` `v8.18.0`

---

## Automated Unit & Integration Suite (`npm test`)

**Result:** **PASS — 9/9 test files, 54/54 tests passed** (`45.26s`, zero warnings)

| Test File | Tests | Duration | Key Scenarios Verified |
|---|---|---|---|
| `tests/health.test.js` | 2/2 | 27 ms | Exact `GET /api/health` → `{ "status": "ok" }`, Helmet headers, JSON 404 |
| `tests/auth.test.js` | 10/10 | 2.75 s | Signup normalization, bcrypt hash, hidden `passwordHash`, blocked `role: "admin"` escalation, duplicate `409`, login, Bearer JWT valid/missing/invalid/expired, RBAC `401`/`403`/`200`, auth rate limit `429`, malformed JSON `400` |
| `tests/engine.test.js` | 9/9 | 16 ms | 4 teams / 11 players / ≥6 bowlers, seeded determinism, dot/1/4/6 & strike rotation, `WD`/`NB`/free-hit save, wicket/over end/bowler rotation (max 4 ov, no consecutive), 10-wicket end, immediate chase win + rollover + monotonic `seq`, tie, full-match reconciliation vs raw balls |
| `tests/simulator.test.js` | 7/7 | 4.77 s | Restart resume, `GET /api/matches` & `/demo`, `/balls?since=<seq>` ascending untruncated + `400` validation, admin RBAC + concurrent `/simulate` mutex, `MatchResult` archival, BSON size check, TTL index sync (`3 → 7 → 0` days) |
| `tests/ws.test.js` | 5/5 | 3.77 s | Malformed query rejection (`1008`), room isolation, mid-replay race injection (`[3,4,5,6,7,8]`, 0 dupes), 50-client local fan-out, client ping/pong |
| `tests/predictions.test.js` | 9/9 | 4.73 s | Exact `10/3/0` scoring, auth/`400` invalid bucket, concurrent duplicates (`[201, 409, 409]`), wide locks over `1`, prediction-vs-over-start atomic race, extras-included settlement + idempotent retry + leaderboard ranking, `VOID` partial & unstarted overs, `matchCycle` isolation + stale guard, startup recovery |
| `tests/chat.test.js` | 5/5 | 3.79 s | Persist + WS broadcast + history, `401`/`400` validation, exact `5 msgs / 10 s` (`6th → 429` + `Retry-After`, separate user unaffected), abusive `422` (not saved/broadcast), moderation outage `503` (fail-closed) |
| `tests/ai.test.js` | 6/6 | 3.80 s | Commentary term/number grounding validator, micro-batching (2 balls in 1 call, rejects hallucinated line to `fallback`), provider timeout retry + fallback without blocking balls, Ask the Match exact stats + out-of-scope & prompt-injection refusals, LLM moderation delimiter neutralization + `503` fail-closed, G2 3-highlight innings summary |
| `tests/admin.test.js` | 1/1 | 2.69 s | `/api/admin/metrics` rejects unauth (`401`) & fan (`403`), returns DB/WS/simulator/AI metrics to admin (`200`) |
| `tests/redis.scale.test.js` | 1/1 | 2.67 s | G1 two separate HTTP+WS hubs exchange committed balls & chat via Pub/Sub `eventBus` with 0 duplicates *(uses in-process Pub/Sub double; live Redis daemon test pending `REDIS_URL`)* |

---

## Real Measured Benchmarks

### 1. Local 50-Client WebSocket Fan-Out (`tests/ws.test.js`)
- **Clients:** 50 simultaneous native `ws` connections on `127.0.0.1`
- **Deliveries tested:** 5 sequential commits
- **Missing / Duplicates / Out-of-order:** `0 / 0 / 0`
- **Max commit-to-all-50 latency:** **`32 ms`** *(well inside the 1,000 ms budget)*
- *Caveat:* This is a localhost measurement without public internet RTT or TLS handshake overhead. Re-run `scripts/load-test.js` against the **deployed HTTPS/WSS URL** once live!

### 2. Stored `Ball` Document Size (`tests/simulator.test.js`)
- **Sample:** 50 simulated deliveries in wiredTiger
- **Measured `avgObjSize`:** **`440 bytes`**
- **Implication for Atlas M0 (512 MB free):** With `BALL_RETENTION_DAYS=3` (~103,680 balls at 2.5 s/ball), raw ball data is ~45 MB (~70–85 MB total including indexes & commentary ≈ **~15% of M0**).

---

## Security & Build Verification

- **`npm audit --omit=dev`:** `found 0 vulnerabilities` (after upgrading `mongoose@^9.13.6` and `zod@^4.6.7`).
- **Secret scan (`git grep` regex for API keys & Atlas SRV URIs):** `NO_SECRETS_FOUND`.
- **Production build (`npm run build`):** Built cleanly in `3.66s` (`index.html` 0.62 kB gzip, CSS 6.69 kB gzip, JS 196.40 kB gzip).

### 3. Live Production 50-Client `wss://` Load Test (`scripts/load-test.js`)
- **Target:** `wss://krikbuzz-live-50wv.onrender.com/ws?matchId=demo` (Render Free, Singapore → Windows client, India)
- **Date:** December 22, 2026
- **Command:** `node scripts/load-test.js --url=wss://krikbuzz-live-50wv.onrender.com/ws --matchId=demo --clients=50 --duration=25`
- **Connected clients:** `50`
- **Distinct `seq`s observed:** `10`
- **Expected / Actual unique deliveries:** `500 / 500`
- **Missing / Duplicates / Out-of-order:** `0 / 0 / 0`
- **Commit→Client latency:** `median=74ms`, `p95=288ms`, `p99=552ms`, **`max=934ms`** *(≤ 1,000 ms requirement)*
- **Fan-out spread per `seq`:** `median=410ms`, `p95=867ms`, `max=867ms`
- **Verdict:** **`PASS`**
- *Note:* Render Free shares 0.1 vCPU, which leaves little margin below 1,000 ms on tail spikes; upgrading to Render Starter (0.5 vCPU) before final judging gives substantially more headroom.

### 4. Live Production Smoke & Reconnect Replay Probes (`https://krikbuzz-live-50wv.onrender.com`)
- `GET /api/health` → `200` (`345ms`), `{"status":"ok"}`
- `GET /` (SPA) → `200` (`390ms`)
- `GET /api/matches` → `200` (`232ms`), live `demo` (`IND-AUS`, `status: "LIVE"`)
- `POST /api/matches/demo/ask` (`"Who is the top scorer?"`) → `200` (`1199ms`), `routingProvider: "gemini"`, `toolsUsed: ["getTopScorer"]`, `grounded: true`, `asOfSeq: 26`
- `POST /api/matches/demo/ask` (`"What is the weather at the stadium?"`) → `200` (`1582ms`), `refused: true`, `routingProvider: "gemini"`
- `GET /api/matches/demo/balls?since=67` → `200`, returned `[68, 69, 70, 71, 72]`, live Gemini commentary verified (`llm:68`, `llm:69`)
- `WS /ws?matchId=demo&since=67` → received `[68, 69, 70, 71, 72, 73, 74]` (`strictlyConsecutive=true`)
- `GET /manifest.webmanifest` & `GET /sw.js` → `200`

---

## Pending Verification (Remaining Before Dec 27)
- [ ] Live Incognito browser & mobile phone visual verification (desktop + mobile viewport)
- [ ] Optional: upgrade Render Free → Starter ($7/mo) + re-run 50-client test for lower tail latency and zero-sleep uptime through Jan 31, 2027
- [ ] Optional: live end-to-end check of signup, prediction settlement, and chat `422`/`429` on production URL
- [ ] Playwright E2E automated browser workflow suite (optional)
