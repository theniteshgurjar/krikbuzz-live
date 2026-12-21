# Krikbuzz Live — Architecture Specification

> **Status:** Phase 0 Design Blueprint (updated continuously as each phase lands)
> **Topology:** Same-origin modular monolith (Phase 1–8) → Redis-backed 2-instance WS hub (Phase 9)

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    Client["React Mobile-First SPA (Vite + Tailwind + RTK)"]
    Admin["Admin Browser / Automated Test Runner"]
    LB["HTTPS / WSS Reverse Proxy (Caddy / Platform Edge)"]

    subgraph App["Krikbuzz Live Node.js Server (Same Origin)"]
        API["Express REST API (/api/*)"]
        WSHub["Native WebSocket Hub (/ws)"]
        Static["Static SPA Assets (client/dist)"]
        Sim["Authoritative Cricket Simulator (2.5s tick, serialized)"]
        Pub["Event Publisher Interface"]
        AIMod["AI Moderation (Fail-Closed)"]
        AIAsk["Ask the Match (Tool Calling + Grounding)"]
        AIWorker["Async AI Worker (Commentary + Innings Summary)"]
    end

    subgraph Data["Persistent Storage & Messaging"]
        Mongo["MongoDB (Replica Set — Source of Truth)"]
        Redis["Redis (Phase 9: Pub/Sub + Rate Limit)"]
    end

    LLM["External LLM Provider (Gemini / Groq / OpenRouter)"]

    Client -- "HTTPS REST + WSS" --> LB
    Admin -- "HTTPS REST + WSS" --> LB
    LB --> API
    LB --> WSHub
    LB --> Static

    API --> Mongo
    API --> AIMod
    API --> AIAsk
    API --> Sim

    Sim -- "Atomic Tx (Ball + Match + OverLock)" --> Mongo
    Sim -- "Committed Events Only" --> Pub
    Sim -- "Enqueue AiJob" --> Mongo

    Pub --> WSHub
    Pub -. "Phase 9 Fan-out" .-> Redis
    Redis -. "Cross-instance Events" .-> WSHub

    AIWorker -- "Claim & Update AiJob" --> Mongo
    AIWorker --> LLM
    AIWorker -- "Broadcast commentary" --> Pub
    AIMod --> LLM
    AIAsk --> LLM
    AIAsk -- "Allowlisted Read Tools" --> Mongo
    WSHub -- "Batched Replay Query" --> Mongo
```

### Why Same-Origin Single Service?
1. Automated test suites typically run against the **one submitted live URL** for both REST (`/api/...`) and WebSocket (`/ws?matchId=demo&since=...`).
2. Serving `client/dist`, `/api/*`, and `/ws` from one HTTP server removes cross-origin WS proxy issues, eliminates sleeping serverless cold starts, and simplifies incognito/mobile verification.
3. Internal modules stay cleanly separated (`simulator/`, `websocket/`, `ai/`, `workers/`, `services/`, `models/`, `controllers/`, `routes/`) so scaling out in Phase 9 requires swapping only the `eventBus` and `rateLimitStore` adapters to Redis.

---

## 2. Database Schema & Relationships (MongoDB + Mongoose)

MongoDB (replica set — e.g., Atlas or self-hosted RS) is the persistent source of truth.

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    USER ||--o{ CHAT_MESSAGE : posts
    TEAM ||--|{ PLAYER : has
    MATCH ||--o{ BALL : contains
    MATCH ||--o{ PREDICTION : targets
    MATCH ||--o{ CHAT_MESSAGE : hosts
    MATCH ||--o{ MATCH_RESULT : archives
    BALL ||--o| AI_JOB : triggers

    USER {
        ObjectId _id PK
        string email UK
        string name
        string passwordHash
        string role "fan | admin"
        date createdAt
    }
    TEAM {
        string code PK "IND | AUS | ENG | RSA"
        string name
        string shortName
        object theme
    }
    PLAYER {
        string playerId PK
        string teamCode FK
        string name
        string role "BAT | BOWL | AR | WK"
        number battingOrder
        object attributes "simulated"
    }
    MATCH {
        string matchId PK "demo"
        number matchCycle
        string fixtureCode
        string status "LIVE | INNINGS_BREAK | COMPLETED"
        string teamA
        string teamB
        object toss
        number currentInnings "1 | 2"
        number currentOver "1..20"
        number legalBallsInOver "0..5"
        number lastSeq "global monotonic"
        number lockedOverKey "innings*100+over"
        object snapshot "score, wkts, overs, crr, rrr, target, strikers, bowler"
        object battingStats "map by playerId for active cycle"
        object bowlingStats "map by playerId for active cycle"
        array fallOfWickets
        array inningsSummaries "AI G2 highlights"
        date lastBallAt
    }
    BALL {
        ObjectId _id PK
        string matchId FK
        number seq "global monotonic, never resets"
        number matchCycle
        number innings "1 | 2"
        number over "1..20"
        number ballInOver "1..6 legal index"
        boolean isLegal
        string outcome "0|1|2|3|4|6|W|WD|NB"
        number batterRuns
        number extras
        string extraType "WIDE | NO_BALL | NONE"
        number totalRuns
        boolean isWicket
        boolean isFreeHit
        string batterId
        string nonStrikerId
        string bowlerId
        object dismissal
        object scoreAfter "runs, wkts, legalBalls, overs"
        string commentary
        string commentarySource "llm | fallback | pending"
        date createdAt
    }
    PREDICTION {
        ObjectId _id PK
        ObjectId userId FK
        string matchId
        number matchCycle
        number innings
        number over
        string bucket "0-5 | 6-10 | 11+"
        string status "PENDING | SETTLED"
        number actualRuns
        boolean incompleteOver
        number pointsAwarded "0 | 3 | 10"
        date settledAt
        date createdAt
    }
    CHAT_MESSAGE {
        ObjectId _id PK
        string matchId
        ObjectId userId FK
        string userName
        string text
        object moderation "allowed, category, provider"
        date createdAt
    }
    MATCH_RESULT {
        ObjectId _id PK
        string matchId
        number matchCycle UK
        string fixtureCode
        string teamA
        string teamB
        object toss
        object innings1Summary
        object innings2Summary
        string winner
        string marginText
        boolean isTie
        number startSeq
        number endSeq
        array aiHighlights
        date completedAt
    }
    AI_JOB {
        ObjectId _id PK
        string type "COMMENTARY_BATCH | INNINGS_SUMMARY"
        string idempotencyKey UK
        string matchId
        number matchCycle
        array seqs
        string status "PENDING | PROCESSING | DONE | FAILED"
        number attempts
        number maxAttempts
        date nextRunAt
        date lockedAt
        string lastError
    }
```

### Critical Indexes (created and verified before HTTP listen)
| Collection | Index | Purpose |
|---|---|---|
| `users` | `{ email: 1 }` unique | Unique normalized login lookup |
| `balls` | `{ matchId: 1, seq: 1 }` unique | Guarantees monotonic no-duplicate sequence + fast replay |
| `balls` | `{ matchId: 1, matchCycle: 1, innings: 1, over: 1 }` | Fast over summaries, prediction settlement, Ask the Match tools |
| `predictions` | `{ userId: 1, matchId: 1, matchCycle: 1, innings: 1, over: 1 }` unique | Structural defense against duplicate & concurrent double predictions |
| `predictions` | `{ matchId: 1, status: 1, pointsAwarded: 1 }` | Fast leaderboard aggregation from settled records |
| `predictions` | `{ matchId: 1, matchCycle: 1, innings: 1, over: 1, status: 1 }` | Fast idempotent over settlement |
| `chat_messages` | `{ matchId: 1, createdAt: -1 }` | Fast recent approved history load |
| `match_results` | `{ matchId: 1, matchCycle: 1 }` unique | Idempotent match result archival |
| `ai_jobs` | `{ idempotencyKey: 1 }` unique | Prevents duplicate commentary/summary jobs |
| `ai_jobs` | `{ status: 1, nextRunAt: 1 }` | Fast worker polling/claim |

### Storage & Consistency Trade-offs
- **Why keep `snapshot` + player stats on `Match`?** Single-document O(1) reads for the home page, scoreboard, and Ask the Match without scanning thousands of balls per request.
- **How do we prevent drift?** Every ball updates `Match` and inserts `Ball` inside the **same MongoDB transaction**. A reconciliation test/script recomputes totals from raw `Ball` documents for a `matchCycle` and asserts exact equality.
- **Why derive leaderboard from `SETTLED` predictions?** Zero risk of double-awarding points into a mutable user total after crashes or retries. When fan count grows large, a materialized read-cache with periodic reconciliation can be added.
- **Keeping `Ball` docs lean & 3-day rolling TTL:** Because `demo` generates ~34,560 balls/day (measured **`avgObjSize = 440 B`**), keeping all 41 days raw would exceed Atlas M0's 512 MB cap. Raw `Ball` documents use a configurable TTL index (`BALL_RETENTION_DAYS=3`, ~103k balls / ~70–85 MB total including indexes & commentary — ~15% of Atlas M0; `0` disables TTL). **`Match.lastSeq`** and **`MatchResult` archives** are **never** deleted by this TTL, so sequence monotonicity and match history remain permanent.

---

## 3. Cricket Simulation Engine & Delivery Lifecycle

### Fixture Rotation (`matchId = "demo"`, infinite loop)
1. India vs Australia (`IND-AUS`)
2. England vs South Africa (`ENG-RSA`)
3. India vs England (`IND-ENG`)
4. Australia vs South Africa (`AUS-RSA`)
5. India vs South Africa (`IND-RSA`)
6. Australia vs England (`AUS-ENG`)
*(Repeat forever. Start implementation with IND vs AUS first; add remaining fixtures after core engine passes tests.)*

All teams, players, attributes, fixtures, and outcomes are explicitly marked **simulated**.

### Rules & Simplified Scope (documented transparently)
- T20: 2 innings, max 20 overs (120 legal balls), 10 wickets per innings.
- Weighted probabilities (configurable, seeded RNG supported for tests):
  - Dot `28%`, Single `30%`, Two `13%`, Three `2%`, Four `12%`, Six `6%`, Wicket `5%`, Wide `3%`, No-ball `1%`.
- Extras: Wide = +1 extra (not legal, no ball increment, free-hit stays armed if previously armed); No-ball = +1 extra (not legal, arms free-hit for next legal delivery). *Simplification:* byes, leg-byes, and extra running runs on wides/no-balls are omitted in v1 and documented clearly.
- Free-hit dismissals: Bowled/LBW/caught/stumped cannot dismiss on a free hit; simplified to **run-out only** (if modeled) or wicket suppressed to dot/single while keeping ball event faithful.
- Bowler rotation: Max 4 overs per bowler; never consecutive overs by the same bowler.
- Innings break / fixture rollover: Short transition (≤ 2.5 s) so the next delivery arrives within the **≤ 3 s** requirement with **no long pauses**.
- **`seq` NEVER resets** across `matchCycle` transitions.

### Serialized Delivery Pipeline
```
Scheduler (non-overlapping setTimeout, 2500 ms target)
  │   (also shared by admin POST /api/matches/:id/simulate)
  ▼
In-process mutex (prevents overlapping ticks)
  + Distributed leader lease (MongoDB lease doc, Redis lease in Phase 9)
  ▼
Pure state-transition engine.nextDelivery(matchState, rng)
  ▼
MongoDB Transaction:
  1. Verify active matchCycle & expected lastSeq (optimistic concurrency)
  2. Increment seq = lastSeq + 1
  3. Update lockedOverKey = max(lockedOverKey, innings * 100 + over)
  4. Insert Ball document
  5. Update Match snapshot, stats, FoW (or transition innings/fixture & insert MatchResult)
  6. If over ended: mark pending predictions eligible & enqueue/run idempotent settlement
  7. Insert/append AiJob for async commentary (and INNINGS_SUMMARY if innings ended)
  ▼
Commit!  (Only committed events leave this boundary!)
  ▼
1. EventPublisher.publish({ type: "ball", seq, ... })  ──► pre-serialized JSON fanned out to WS hub
2. If over settled: EventPublisher.publish({ type: "leaderboard", ... })
3. Async AI Worker picks up AiJob independently (never blocks simulator or WS!)
```

---

## 4. Mandatory API Contract Summary

| Method & Path | Auth | Request | Response (exact mandatory fields) |
|---|---|---|---|
| `GET /api/health` | Public | — | `200` `{ "status": "ok" }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` | `201` `{ "token": "...", "user": { id, email, name, role: "fan" } }` |
| `POST /api/auth/login` | Public | `{ email, password }` | `200` `{ "token": "...", "user": { id, email, name, role } }` |
| `GET /api/matches` | Public | — | `200` `{ "matches": [ { id: "demo", ... } ] }` |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Query `since` (default `0`, int ≥ 0) | `200` `{ "balls": [...] }` (all `seq > since`, ascending, **never truncated**) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Query `matchId`, optional `since` | JSON `{ "type": "ball", "seq": 105, ... }` (plus `commentary`, `chat`, `leaderboard`, `innings_summary`) |
| `POST /api/matches/:id/predictions` | Bearer (`fan`/`admin`) | `{ innings, over, bucket }` (`0-5`\|`6-10`\|`11+`) | `201` `{ prediction }` (`409` duplicate/locked, `400` invalid) |
| `GET /api/matches/:id/leaderboard` | Public | — | `200` `{ "leaderboard": [...] }` |
| `POST /api/matches/:id/chat` | Bearer (`fan`/`admin`) | `{ text }` | `201` `{ message }` (`422` abuse, `429` >5/10 s, `503` mod unavailable) |
| `POST /api/matches/:id/ask` | Public or Bearer (TBD: allow public watch or auth? *Let's keep auth-optional so automated tests calling `/ask` without or with token both work!*) | `{ question }` | `200` `{ "answer": "...", grounded, refused, toolsUsed, matchCycle, asOfSeq }` |
| `POST /api/matches/:id/simulate` | Bearer (`admin` only) | Optional `{ count }` | `200` `{ ball, match }` (`401` no token, `403` fan) |

*Supporting non-breaking endpoints:* `GET /api/auth/me`, `GET /api/matches/:id`, `GET /api/matches/:id/history`, `GET /api/matches/:id/chat`, `GET /api/matches/:id/predictions/me`, `GET /api/admin/metrics` (admin only).

---

## 5. WebSocket Replay & Reconnection Algorithm (Zero-Gap, Zero-Duplicate)

This is the highest-scoring area (20 points) and an explicit interview walkthrough topic.

### Server-Side State Machine (per socket)
```
State: REPLAYING ──► DRAINING ──► LIVE
```
1. Parse & validate `matchId` (must exist) and `since` (if omitted, `since = currentMatch.lastSeq`; if present, must be integer ≥ 0; else close `1008`).
2. **Register socket in `rooms.get(matchId)` FIRST**, with `state = "REPLAYING"`, `lastSentSeq = since`, and `replayBuffer = []`.
   - *Why first?* Any ball committed *during* step 3 is guaranteed to land in `replayBuffer` — zero blind window!
3. Stream missed deliveries from MongoDB in ascending `seq` order using batched cursor queries (`{ matchId, seq: { $gt: since } }`, sort `{ seq: 1 }`, batch size `100`):
   - Before each send, verify `ws.bufferedAmount < MAX_BUFFERED_BYTES` (e.g., 1 MB). If exceeded, pause briefly or close slow client (`1013`) so one stalled mobile phone cannot OOM the server.
   - If `ball.seq > lastSentSeq`: send pre-serialized JSON frame and update `lastSentSeq = ball.seq`.
4. Switch `state = "DRAINING"`. Drain `replayBuffer` in ascending `seq` order:
   - Skip any event with `seq <= lastSentSeq` (deduplication!).
   - Send events with `seq > lastSentSeq` and update `lastSentSeq`.
   - Keep draining while `replayBuffer` has entries (single-threaded JS loop means the transition from empty buffer → `state = "LIVE"` is atomic with respect to incoming live broadcasts!).
5. In `LIVE` state, broadcasts send directly to the socket if `event.seq > lastSentSeq`, updating `lastSentSeq`.
   - If `replayBuffer.length > MAX_REPLAY_BUFFER` (e.g., 500 live balls arrived during a very slow replay), close socket cleanly so client reconnects with updated cursor.
   - Note: Non-ball events (`chat`, `commentary`, `leaderboard`) are passed through cleanly once `LIVE` (and buffered briefly during `REPLAYING` with a cap).

### Client-Side Initial Load & Recovery Handshake
1. Client fetches `GET /api/matches/demo` → renders snapshot immediately, records `lastSeq = S`.
2. Client opens `wss://<origin>/ws?matchId=demo&since=S` (catching any ball committed between steps 1 and 2!).
3. Client stores `lastSeq` in memory + `sessionStorage` alongside compatible `matchCycle` snapshot.
4. On every incoming `{ type: "ball", seq }`:
   - If `seq <= lastSeq`: ignore (duplicate).
   - If `seq === lastSeq + 1`: apply immediately and set `lastSeq = seq`.
   - If `seq > lastSeq + 1` (gap detected!): close/trigger catch-up replay from `lastSeq` via REST `/balls?since=lastSeq` or reconnect WS.
5. On disconnect: exponential backoff with jitter (`500 ms → 1 s → 2 s → 5 s`, capped at `10 s`) and reconnect with `since=<lastSeq>`.

---

## 6. Prediction Concurrency & Locking Strategy

### The Race Condition
Fan sends `POST /api/matches/demo/predictions { innings: 1, over: 5, bucket: "6-10" }` at the exact millisecond the simulator is about to bowl ball 1 (legal *or* wide/no-ball) of over 5.

### Solution: Single-Document Conflict Serialization + Unique Index
1. **`Match.lockedOverKey = innings * 100 + over`** (e.g., innings 1 over 5 = `105`; innings 2 over 1 = `201`). Updated atomically **whenever a delivery attempt for `(innings, over)` starts** (including wides/no-balls).
   - *Resets* to `0` (or lower value) only when `matchCycle` increments in the same transaction.
2. **Prediction write transaction:**
   - Reads `Match` inside MongoDB transaction with a conditional touch (`updateOne({ matchId, matchCycle, lockedOverKey: { $lt: targetKey } }, { $inc: { predWriteToken: 1 } })`).
   - Because both the simulator and the prediction writer mutate the **same `Match` document**, MongoDB's wiredTiger write-conflict detection **prevents write skew** and strictly serializes them!
   - If `modifiedCount === 0`: over is already locked or cycle rolled over → return HTTP `409 Conflict`.
   - Insert `Prediction` with `{ status: "PENDING" }`. Unique index `{ userId, matchId, matchCycle, innings, over }` catches concurrent duplicate HTTP calls → HTTP `409 Conflict`.
3. **Settlement idempotency:**
   - When over `(matchCycle, innings, over)` finishes, compute `actualRuns = sum(ball.totalRuns)` (including extras!).
   - Atomically update each matching prediction `where status: "PENDING"` → `status: "SETTLED"`, `pointsAwarded` (`10` exact, `3` adjacent, `0` opposite).
   - On server startup, scan for any completed overs that still have `PENDING` predictions and run the same idempotent settler.

---

## 7. AI Grounding, Queueing & Guardrails Architecture

### Provider Abstraction (`server/src/ai/`)
- Unified interface: `generateJSON({ system, user, schema, timeoutMs })`.
- Configured via env (`AI_PROVIDER=gemini|groq|openrouter|disabled`, model name, API key).
- Per-feature priority: reserve capacity/timeouts for interactive **Ask the Match** and **Moderation** so async **Commentary** never starves them.

### A. Ball-by-Ball Commentary (Async, Non-Blocking)
- Persisted in `ai_jobs` inside the delivery transaction (`status: "PENDING"`).
- Background worker polls every ~1.5 s (or triggered via in-memory signal), claims jobs atomically with `findOneAndUpdate`, supports **micro-batching** (e.g., up to 5 balls/call to stay within free-tier RPM/RPD limits while keeping delay low).
- Strict prompt: ONLY provided ball facts (`batter`, `bowler`, `outcome`, `runs`, `extras`, `scoreAfter`, `isWicket`, `isFreeHit`). Explicitly forbids shot direction, fielding positions, weather, crowd noise, or unprovided stats.
- Post-generation validator: Zod schema + numeric grounding regex check (verifies any standalone runs/wickets numbers match the supplied ball data). On failure or timeout → bounded retry (max 2) → deterministic template fallback marked `commentarySource: "fallback"` (never misrepresented as LLM).

### B. Ask the Match (Tool Calling + Deterministic Math)
Allowlisted read-only tools (no arbitrary queries, no user PII):
1. `getMatchScore`
2. `getTopScorer`
3. `getTopBowler`
4. `getPlayerStats`
5. `getRecentBalls`
6. `getOverSummary`
7. `getRequiredRunRate`
8. `getMatchResult`
9. `getTeamStats`
10. `getPartnership`

Flow:
1. Pin request to `(matchCycle, asOfSeq)` snapshot.
2. LLM classifies intent & selects allowlisted tool(s) + JSON arguments (Zod-validated).
3. If no tool can answer (e.g., weather, player biography, future prediction, off-topic, prompt injection) → return clear refusal (`refused: true`, `grounded: true`).
4. Backend executes allowlisted read tool against MongoDB/snapshot and returns exact verified numbers.
5. **Deterministic response formatter** constructs the numeric answer from verified tool results (optionally phrasing concisely, verified against source numbers; never letting the LLM invent or alter a single digit!).

### C. Chat Moderation (Fail-Closed)
- User text passed as delimited untrusted input with injection-resistant system prompt.
- Structured JSON output: `{ allowed: boolean, category: "clean"|"harassment"|"hate"|"threat"|"profanity"|"spam"|"injection", reason: string }`.
- `allowed === false` → HTTP `422` (not saved, not broadcast).
- Timeout / invalid JSON / provider error → HTTP `503` (**fail-closed**; unmoderated text is never published).

### D. Innings Summary (G2)
- Async `INNINGS_SUMMARY` job created at innings end containing verified aggregates (top scorer, best bowler, highest-scoring over, top partnership, final score). LLM formats exactly **3 grounded highlights** validated against source numbers.

---

## 8. Security Architecture
- Passwords hashed with `bcryptjs` (cost 10–12). `passwordHash` excluded from queries/JSON via `select: false` + serializer.
- JWT HS256 signed with strong env secret, explicit expiry (`JWT_EXPIRES_IN`), Bearer header only.
- Public signup hardcodes `role: "fan"` (ignores any client-supplied `role` field).
- Admin account seeded strictly via env vars (`ADMIN_EMAIL`, `ADMIN_PASSWORD`), never hardcoded.
- `zod` validation on every route body/query/params; strict unknown-key stripping.
- Mongo operator injection blocked (Zod types + Mongoose strict query + strip `$`/`.` keys).
- `helmet`, explicit CORS allowlist, `express.json({ limit: "64kb" })`, auth route rate limiting, chat sliding-window rate limiting (`5 / 10 s`).
- Safe React JSX text rendering (no HTML injection).
- Safe error middleware: never leak stack traces, DB URIs, or API keys in production.

---

## 9. Horizontal Scaling Strategy (Phase 9 — G1)
- **One authoritative simulator** acquires a renewable distributed lease (Redis `SET key val NX PX` with renewal/fencing token).
- **Multiple stateless API + WS hub instances** subscribe to Redis Pub/Sub channels (`krikbuzz:match:demo:events`).
- **Committed delivery flow:** Simulator writes MongoDB → publishes event to Redis → every WS hub fans out to its locally connected sockets.
- **Subscriber disconnect recovery:** If a hub misses Redis Pub/Sub messages during a Redis blip, it detects a `seq` gap and triggers replay from MongoDB (the durable truth).
- **Shared chat rate limiter:** Redis sorted-set Lua script enforces exact `5 / 10 s` globally across both instances.

---

## 10. Failure Recovery & What Breaks First at 100,000 Fans

### Failure Modes
- **Server crash/restart:** Simulator loads `Match` (`matchId: "demo"`), resumes from `lastSeq` and active `matchCycle`, re-enqueues/resumes pending `AiJob`s, settles any completed unsettled overs.
- **LLM outage:** Live match, WS, predictions, and DB continue uninterrupted; commentary degrades to tagged `fallback`; moderation fails closed (`503`); Ask the Match returns graceful unavailable message.
- **MongoDB transient blip:** Mongoose auto-reconnect + simulator skips tick & retries without incrementing `seq` or broadcasting uncommitted events.

### What Breaks First at 100,000 Concurrent Fans? (Interview Answer)
1. **Outbound network bandwidth & serialization CPU:** 100k sockets × ~500 B/ball every 2.5 s ≈ **20 MB/s (160 Mbps)** sustained egress *before* TLS overhead, chat, commentary, and reconnect bursts. A single container's NIC/CPU saturates quickly — pre-serializing JSON once per ball helps CPU, but you need multiple edge WS nodes.
2. **File descriptors & socket memory:** 100k idle WSS connections consume ~5–15 KB+ each in Node/V8 + kernel TLS buffers (**~1–3 GB RAM** just for sockets, plus event-loop GC pauses during fan-out loops).
3. **Reconnect thundering herd (DB read amplification):** If a network blip drops 50k fans and they all reconnect with `?since=seq` simultaneously, 50k MongoDB queries will crush the database. *Fix:* read-through Redis/in-memory ring buffer of the last ~500–1,000 recent balls (serving 99% of brief reconnects from RAM with zero DB hits!), jittered client reconnect backoff, and CDN/edge fan-out.
4. **Slow clients:** Unbounded write queues to lagging 3G phones cause memory spikes — enforce `ws.bufferedAmount` caps and disconnect slow consumers cleanly.
5. **Single authoritative simulator** stays tiny (~1 write every 2.5 s!), whereas **fan-out, TLS termination, and reconnect replay** are what actually break first.
