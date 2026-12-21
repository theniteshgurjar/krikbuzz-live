import { WebSocket, WebSocketServer } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { serializeBall } from '../services/matchSerializer.js';
import { logger } from '../utils/logger.js';

const DEFAULT_MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB per client
const DEFAULT_MAX_REPLAY_BUFFER = 500;
const DEFAULT_HEARTBEAT_MS = 25000;
const DEFAULT_REPLAY_BATCH_SIZE = 100;

/**
 * Native WebSocket hub (using `ws`) attached to the HTTP server at `/ws`.
 *
 * URL contract: /ws?matchId=<id>&since=<seq>
 *   - Every ball message includes `{ type: "ball", seq, ... }` with increasing integer `seq`.
 *   - Reconnecting clients pass `since=<lastSeq>` and receive every missed ball
 *     in ascending order before transitioning atomically to live streaming.
 */
export function createWebSocketHub(
  httpServer,
  {
    path = '/ws',
    heartbeatMs = DEFAULT_HEARTBEAT_MS,
    maxBufferedBytes = DEFAULT_MAX_BUFFERED_BYTES,
    maxReplayBuffer = DEFAULT_MAX_REPLAY_BUFFER,
    replayBatchSize = DEFAULT_REPLAY_BATCH_SIZE,
    onReplayQuery = null, // optional test hook for observing replay timing
  } = {},
) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 16 * 1024,
  });

  // matchId -> Set<clientState>
  const rooms = new Map();
  let droppedSlowClients = 0;
  let totalBroadcasts = 0;

  function getOrCreateRoom(matchId) {
    let room = rooms.get(matchId);
    if (!room) {
      room = new Set();
      rooms.set(matchId, room);
    }
    return room;
  }

  function removeClient(clientState) {
    const room = rooms.get(clientState.matchId);
    if (room) {
      room.delete(clientState);
      if (room.size === 0) {
        rooms.delete(clientState.matchId);
      }
    }
  }

  function safeSend(clientState, payloadString) {
    const { ws } = clientState;
    if (ws.readyState !== WebSocket.OPEN) return false;
    if (ws.bufferedAmount > maxBufferedBytes) {
      droppedSlowClients += 1;
      logger.warn(
        { matchId: clientState.matchId, bufferedAmount: ws.bufferedAmount },
        'Disconnecting slow WebSocket client exceeding backpressure limit',
      );
      removeClient(clientState);
      ws.terminate();
      return false;
    }
    ws.send(payloadString);
    return true;
  }

  function closeWithReason(ws, code, reason) {
    try {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close(code, reason);
      }
    } catch {
      ws.terminate();
    }
  }

  async function waitForBufferDrain(clientState, timeoutMs = 2000) {
    const start = Date.now();
    while (
      clientState.ws.readyState === WebSocket.OPEN &&
      clientState.ws.bufferedAmount > maxBufferedBytes / 2
    ) {
      if (Date.now() - start > timeoutMs) {
        droppedSlowClients += 1;
        removeClient(clientState);
        clientState.ws.terminate();
        return false;
      }
      await new Promise((r) => setTimeout(r, 15));
    }
    return clientState.ws.readyState === WebSocket.OPEN;
  }

  async function handleConnection(ws, matchId, sinceParam) {
    let closedEarly = false;
    let clientState = null;

    // Attach listeners synchronously BEFORE any await so immediate client messages,
    // pongs, or early disconnects are never dropped.
    ws.on('pong', () => {
      if (clientState) clientState.isAlive = true;
    });

    ws.on('close', () => {
      closedEarly = true;
      if (clientState) removeClient(clientState);
    });

    ws.on('error', () => {
      closedEarly = true;
      if (clientState) removeClient(clientState);
    });

    // Optional lightweight ping message handler from browser clients
    ws.on('message', (raw) => {
      if (raw.length > 1024) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'ping' && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore non-JSON client messages safely
      }
    });

    // 1. Validate match exists and resolve starting seq cursor.
    let match;
    try {
      match = await Match.findOne({ matchId }).select('matchId lastSeq').lean();
    } catch (err) {
      logger.error({ err, matchId }, 'WS connection DB lookup failed');
      closeWithReason(ws, 1011, 'Server error');
      return;
    }

    if (closedEarly || ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (!match) {
      closeWithReason(ws, 1008, 'Unknown matchId');
      return;
    }

    const since = sinceParam === null ? match.lastSeq : sinceParam;
    const isReplayRequested = sinceParam !== null;

    clientState = {
      ws,
      matchId,
      state: isReplayRequested ? 'REPLAYING' : 'LIVE',
      lastSentSeq: since,
      replayBuffer: [],
      pendingEvents: [],
      isAlive: true,
    };

    // 2. Register in room BEFORE running replay DB query so zero live events are missed!
    getOrCreateRoom(matchId).add(clientState);

    if (!isReplayRequested) {
      return;
    }

    // 3. Stream missed deliveries in ascending seq order in bounded batches.
    try {
      if (typeof onReplayQuery === 'function') {
        await onReplayQuery({ matchId, since });
      }

      const cursor = Ball.find({
        matchId,
        seq: { $gt: since },
      })
        .sort({ seq: 1 })
        .lean()
        .cursor({ batchSize: replayBatchSize });

      for await (const doc of cursor) {
        if (ws.readyState !== WebSocket.OPEN) {
          removeClient(clientState);
          return;
        }
        if (ws.bufferedAmount > maxBufferedBytes) {
          const ok = await waitForBufferDrain(clientState);
          if (!ok) return;
        }
        if (doc.seq > clientState.lastSentSeq) {
          const payload = JSON.stringify(serializeBall(doc));
          if (!safeSend(clientState, payload)) return;
          clientState.lastSentSeq = doc.seq;
        }
      }
    } catch (err) {
      logger.error({ err, matchId, since }, 'WS replay cursor failed');
      removeClient(clientState);
      closeWithReason(ws, 1011, 'Replay failed');
      return;
    }

    if (ws.readyState !== WebSocket.OPEN) {
      removeClient(clientState);
      return;
    }

    // 4. Atomic synchronous drain -> LIVE transition (no async yield inside!).
    clientState.state = 'DRAINING';
    const buffered = clientState.replayBuffer;
    clientState.replayBuffer = [];
    buffered.sort((a, b) => a.seq - b.seq);

    for (const item of buffered) {
      if (item.seq > clientState.lastSentSeq) {
        if (!safeSend(clientState, item.payload)) return;
        clientState.lastSentSeq = item.seq;
      }
    }

    const pendingEvents = clientState.pendingEvents;
    clientState.pendingEvents = [];
    clientState.state = 'LIVE';

    for (const evtPayload of pendingEvents) {
      if (!safeSend(clientState, evtPayload)) return;
    }
  }

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    if (url.pathname !== path) {
      socket.destroy();
      return;
    }

    const matchId = (url.searchParams.get('matchId') || '').trim();
    const rawSince = url.searchParams.get('since');

    if (!matchId || matchId.length > 40) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        closeWithReason(ws, 1008, 'Missing or invalid matchId');
      });
      return;
    }

    let sinceParam = null;
    if (rawSince !== null && rawSince !== '') {
      if (!/^\d+$/.test(rawSince)) {
        wss.handleUpgrade(req, socket, head, (ws) => {
          closeWithReason(ws, 1008, 'Invalid since parameter');
        });
        return;
      }
      sinceParam = Number(rawSince);
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      handleConnection(ws, matchId, sinceParam);
    });
  }

  httpServer.on('upgrade', handleUpgrade);

  const heartbeatTimer = setInterval(() => {
    for (const room of rooms.values()) {
      for (const clientState of room) {
        if (!clientState.isAlive) {
          removeClient(clientState);
          clientState.ws.terminate();
          continue;
        }
        clientState.isAlive = false;
        try {
          clientState.ws.ping();
        } catch {
          removeClient(clientState);
          clientState.ws.terminate();
        }
      }
    }
  }, heartbeatMs);
  heartbeatTimer.unref?.();

  /**
   * Fans out a committed ball delivery to all clients subscribed to `matchId`.
   * Pre-serializes the JSON string ONCE for all clients.
   */
  function publishBall(ballMessage) {
    const room = rooms.get(ballMessage.matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(ballMessage);
    totalBroadcasts += 1;

    for (const clientState of Array.from(room)) {
      if (clientState.state === 'REPLAYING') {
        if (clientState.replayBuffer.length >= maxReplayBuffer) {
          droppedSlowClients += 1;
          removeClient(clientState);
          closeWithReason(clientState.ws, 1013, 'Replay buffer overflow; reconnect');
          continue;
        }
        clientState.replayBuffer.push({ seq: ballMessage.seq, payload });
      } else if (clientState.state === 'LIVE') {
        if (ballMessage.seq > clientState.lastSentSeq) {
          if (safeSend(clientState, payload)) {
            clientState.lastSentSeq = ballMessage.seq;
          }
        }
      }
    }
  }

  /**
   * Fans out non-ball events (commentary, chat, leaderboard, innings_summary).
   */
  function publishEvent(matchId, eventObj) {
    const room = rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(eventObj);
    for (const clientState of Array.from(room)) {
      if (clientState.state === 'REPLAYING') {
        if (clientState.pendingEvents.length < 100) {
          clientState.pendingEvents.push(payload);
        }
      } else if (clientState.state === 'LIVE') {
        safeSend(clientState, payload);
      }
    }
  }

  function getMetrics() {
    let activeConnections = 0;
    const roomCounts = {};
    for (const [id, room] of rooms.entries()) {
      roomCounts[id] = room.size;
      activeConnections += room.size;
    }
    return {
      activeConnections,
      rooms: roomCounts,
      droppedSlowClients,
      totalBroadcasts,
    };
  }

  async function close() {
    clearInterval(heartbeatTimer);
    httpServer.off('upgrade', handleUpgrade);
    for (const room of rooms.values()) {
      for (const clientState of room) {
        closeWithReason(clientState.ws, 1001, 'Server shutting down');
      }
    }
    rooms.clear();
    await new Promise((resolve) => wss.close(() => resolve()));
  }

  return {
    publishBall,
    publishEvent,
    getMetrics,
    close,
  };
}
