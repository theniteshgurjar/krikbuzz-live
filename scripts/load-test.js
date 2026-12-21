/**
 * Native WebSocket concurrent load & latency verification script.
 *
 * Usage:
 *   node scripts/load-test.js --url=ws://localhost:5000/ws --matchId=demo --clients=50 --duration=20
 *
 * Timing methodology:
 *   - Uses ball.createdAt (server commit timestamp) vs local receive timestamp
 *     when testing localhost (same-clock exact measurement).
 *   - Also measures inter-client arrival spread per seq (maxReceiveTs - minReceiveTs)
 *     which is clock-skew independent even against remote deployed servers!
 */
import WebSocket from '../node_modules/ws/index.js';

function parseArgs(argv) {
  const args = {
    url: 'ws://localhost:5000/ws',
    matchId: 'demo',
    clients: 50,
    duration: 20,
    reconnectTest: true,
  };
  for (const arg of argv) {
    if (arg.startsWith('--url=')) args.url = arg.slice(6);
    if (arg.startsWith('--matchId=')) args.matchId = arg.slice(10);
    if (arg.startsWith('--clients=')) args.clients = Number(arg.slice(10));
    if (arg.startsWith('--duration=')) args.duration = Number(arg.slice(11));
    if (arg === '--no-reconnect') args.reconnectTest = false;
  }
  return args;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function connectClient(baseUrl, matchId, since = null) {
  const sep = baseUrl.includes('?') ? '&' : '?';
  const target =
    since === null
      ? `${baseUrl}${sep}matchId=${encodeURIComponent(matchId)}`
      : `${baseUrl}${sep}matchId=${encodeURIComponent(matchId)}&since=${since}`;

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`Connect timeout: ${target}`));
    }, 10000);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log(`Connecting ${args.clients} WebSocket clients to ${args.url} (matchId=${args.matchId})...`);

  const stats = Array.from({ length: args.clients }, () => ({
    seqs: [],
    seen: new Set(),
    dupes: 0,
    outOfOrder: 0,
    lastSeq: -1,
    latencies: [],
  }));
  const arrivalBySeq = new Map();

  const sockets = await Promise.all(
    stats.map(async (st, idx) => {
      const ws = await connectClient(args.url, args.matchId, null);
      ws.on('message', (raw) => {
        const receivedAt = Date.now();
        let msg;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        if (msg.type !== 'ball' || typeof msg.seq !== 'number') return;

        if (st.seen.has(msg.seq)) {
          st.dupes += 1;
        } else {
          st.seen.add(msg.seq);
        }
        if (msg.seq <= st.lastSeq) {
          st.outOfOrder += 1;
        }
        st.lastSeq = Math.max(st.lastSeq, msg.seq);
        st.seqs.push(msg.seq);

        if (!arrivalBySeq.has(msg.seq)) {
          arrivalBySeq.set(msg.seq, []);
        }
        arrivalBySeq.get(msg.seq).push(receivedAt);

        if (msg.createdAt) {
          const commitMs = new Date(msg.createdAt).getTime();
          const lat = receivedAt - commitMs;
          if (lat >= -500 && lat < 60000) {
            st.latencies.push(Math.max(0, lat));
          }
        }
        void idx;
      });
      return ws;
    }),
  );

  console.log(`All ${sockets.length} clients connected. Listening for ${args.duration}s...`);
  await new Promise((r) => setTimeout(r, args.duration * 1000));

  for (const ws of sockets) {
    ws.close();
  }
  await new Promise((r) => setTimeout(r, 300));

  const allSeqs = Array.from(arrivalBySeq.keys()).sort((a, b) => a - b);
  const allLatencies = stats.flatMap((s) => s.latencies).sort((a, b) => a - b);
  const spreads = allSeqs
    .map((seq) => {
      const ts = arrivalBySeq.get(seq);
      return ts.length > 1 ? Math.max(...ts) - Math.min(...ts) : 0;
    })
    .sort((a, b) => a - b);

  let totalMissing = 0;
  let totalDupes = 0;
  let totalOutOfOrder = 0;
  let totalReceived = 0;
  const expectedPerClient = allSeqs.length;

  for (const s of stats) {
    totalReceived += s.seen.size;
    totalDupes += s.dupes;
    totalOutOfOrder += s.outOfOrder;
    for (const seq of allSeqs) {
      if (!s.seen.has(seq)) totalMissing += 1;
    }
  }

  console.log('\n=== WebSocket Load Test Report ===');
  console.log(`Connected clients:       ${sockets.length}`);
  console.log(`Distinct seqs observed:  ${expectedPerClient}`);
  console.log(`Expected deliveries:     ${expectedPerClient * sockets.length}`);
  console.log(`Actual unique received:  ${totalReceived}`);
  console.log(`Missing deliveries:      ${totalMissing}`);
  console.log(`Duplicate deliveries:    ${totalDupes}`);
  console.log(`Out-of-order deliveries: ${totalOutOfOrder}`);
  console.log(
    `Commit->Client latency:  median=${percentile(allLatencies, 50)}ms p95=${percentile(allLatencies, 95)}ms p99=${percentile(allLatencies, 99)}ms max=${allLatencies[allLatencies.length - 1] ?? 0}ms`,
  );
  console.log(
    `Fan-out spread per seq:  median=${percentile(spreads, 50)}ms p95=${percentile(spreads, 95)}ms max=${spreads[spreads.length - 1] ?? 0}ms`,
  );
  const maxLatency = allLatencies[allLatencies.length - 1] ?? 0;
  const passed = totalMissing === 0 && totalDupes === 0 && totalOutOfOrder === 0 && maxLatency <= 1000 && expectedPerClient > 0;
  console.log(`VERDICT: ${passed ? 'PASS' : 'CHECK_REQUIRED'}`);
  if (!passed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
