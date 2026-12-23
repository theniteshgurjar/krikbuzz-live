import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';

const STORAGE_CURSOR_KEY = 'krikbuzz_last_seq_demo';

function buildWsUrl(matchId, since) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}`;
  return typeof since === 'number' && since >= 0 ? `${base}&since=${since}` : base;
}

/**
 * Race-free live match synchronization hook:
 *   1. Fetches REST snapshot (`GET /api/matches/:id`) → records `lastSeq = S`.
 *   2. Opens native WebSocket `/ws?matchId=demo&since=S` to catch any balls committed
 *      between snapshot and WS upgrade without a single lost delivery.
 *   3. Detects seq gaps (`seq > lastSeq + 1`) and runs catch-up replay automatically.
 *   4. Reconnects with exponential backoff passing `since=<lastSeq>`.
 */
export function useMatchSocket(matchId = 'demo', { currentUserId = null, onNotify = null } = {}) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [history, setHistory] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [connStatus, setConnStatus] = useState('connecting'); // connecting | live | reconnecting | offline
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSeq, setLastSeq] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const [predictionVersion, setPredictionVersion] = useState(0);

  const lastSeqRef = useRef(0);
  const matchCycleRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const attemptRef = useRef(0);
  const refreshingRef = useRef(false);
  const unmountedRef = useRef(false);
  const currentUserIdRef = useRef(currentUserId);
  const onNotifyRef = useRef(onNotify);
  const notifiedKeysRef = useRef(new Set());

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const emitToastOnce = useCallback((dedupKey, toast) => {
    if (notifiedKeysRef.current.has(dedupKey)) return;
    notifiedKeysRef.current.add(dedupKey);
    if (notifiedKeysRef.current.size > 300) {
      const first = notifiedKeysRef.current.values().next().value;
      notifiedKeysRef.current.delete(first);
    }
    onNotifyRef.current?.(toast);
  }, []);

  const persistCursor = (seq) => {
    lastSeqRef.current = seq;
    setLastSeq(seq);
    try {
      sessionStorage.setItem(STORAGE_CURSOR_KEY, String(seq));
    } catch {
      // ignore
    }
  };

  const refreshMatchDetail = useCallback(async () => {
    if (refreshingRef.current || unmountedRef.current) return;
    refreshingRef.current = true;
    try {
      const data = await api.getMatch(matchId);
      if (unmountedRef.current) return;
      const m = data.match;
      setMatch(m);
      setSummaries(m.inningsSummaries || []);
      if (matchCycleRef.current !== null && matchCycleRef.current !== m.matchCycle) {
        // Match rolled over to a new fixture — refresh history, keep only new cycle balls & announce politely
        setBalls((prev) => prev.filter((b) => b.matchCycle === m.matchCycle));
        setAnnouncement(`New fixture started: ${m.teamA.name} vs ${m.teamB.name}`);
        api.getHistory(matchId).then((h) => !unmountedRef.current && setHistory(h.results || [])).catch(() => {});
      }
      matchCycleRef.current = m.matchCycle;
      setLastUpdatedAt(new Date().toISOString());
    } catch {
      // keep previous snapshot visible during transient blips
    } finally {
      refreshingRef.current = false;
    }
  }, [matchId]);

  const applyIncomingBall = useCallback(
    (ball) => {
      if (typeof ball?.seq !== 'number') return;
      if (ball.seq <= lastSeqRef.current) return; // deduplicate

      const expected = lastSeqRef.current + 1;
      if (lastSeqRef.current > 0 && ball.seq > expected) {
        // Gap detected! Fetch missed balls via REST immediately.
        api
          .getBallsSince(matchId, lastSeqRef.current)
          .then((res) => {
            if (unmountedRef.current) return;
            const missed = res.balls || [];
            if (missed.length > 0) {
              setBalls((prev) => {
                const bySeq = new Map(prev.map((b) => [b.seq, b]));
                for (const b of missed) bySeq.set(b.seq, b);
                return Array.from(bySeq.values())
                  .sort((a, b) => a.seq - b.seq)
                  .slice(-180);
              });
              const maxSeq = missed[missed.length - 1].seq;
              if (maxSeq > lastSeqRef.current) persistCursor(maxSeq);
            }
          })
          .catch(() => {});
        return;
      }

      persistCursor(ball.seq);
      setLastUpdatedAt(new Date().toISOString());
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [...prev, ball].slice(-180);
      });

      // Polite, throttled ARIA announcements + dramatic wicket notification toast & optional Push!
      if (ball.isWicket) {
        const dismissalLabel = ball.dismissal?.text || 'dismissed';
        const scoreStr = `${ball.scoreAfter.runs}/${ball.scoreAfter.wickets}`;
        setAnnouncement(
          `Wicket! ${ball.batterName} out (${dismissalLabel}). Score ${scoreStr}.`,
        );
        emitToastOnce(`wicket:${ball.matchCycle}:${ball.seq}`, {
          kind: 'wicket',
          title: 'Wicket!',
          message: `${ball.batterName} ${dismissalLabel} — Score ${scoreStr} (${ball.scoreAfter.overs} ov)`,
          push: true,
        });
      }

      // Sync full scorecard & stats from server snapshot cleanly.
      refreshMatchDetail();
    },
    [matchId, refreshMatchDetail],
  );

  const connectWs = useCallback(
    (sinceCursor) => {
      if (unmountedRef.current) return;
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }

      setConnStatus(attemptRef.current > 0 ? 'reconnecting' : 'connecting');
      const ws = new WebSocket(buildWsUrl(matchId, sinceCursor));
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        attemptRef.current = 0;
        setConnStatus('live');
      };

      ws.onmessage = (event) => {
        if (unmountedRef.current) return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.type === 'ball') {
          applyIncomingBall(msg);
        } else if (msg.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === msg.seq
                ? { ...b, commentary: msg.commentary, commentarySource: msg.source }
                : b,
            ),
          );
        } else if (msg.type === 'chat' && msg.message) {
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev, msg.message].slice(-100);
          });
        } else if (msg.type === 'leaderboard' && Array.isArray(msg.leaderboard)) {
          setLeaderboard(msg.leaderboard);
        } else if (msg.type === 'prediction_result' && Array.isArray(msg.outcomes)) {
          setPredictionVersion((v) => v + 1);
          const myId = currentUserIdRef.current;
          if (!myId) return;
          for (const out of msg.outcomes) {
            if (out.userId !== myId) continue;
            const key = `pred:${out.matchCycle}:${out.innings}:${out.over}`;
            if (out.status === 'VOID') {
              emitToastOnce(key, {
                kind: 'void',
                title: `Over ${out.over} Voided`,
                message: `Innings ${out.innings}, Over ${out.over} ended early — no penalty applied.`,
              });
            } else if (out.pointsAwarded === 10) {
              emitToastOnce(key, {
                kind: 'win',
                title: 'Bullseye! You Won +10 pts',
                message: `Inn ${out.innings}, Ov ${out.over} finished at ${out.actualRuns} runs (${out.actualBucket}) — exact pick!`,
              });
            } else if (out.pointsAwarded === 3) {
              emitToastOnce(key, {
                kind: 'close',
                title: 'So Close! +3 pts',
                message: `Inn ${out.innings}, Ov ${out.over} finished at ${out.actualRuns} runs (picked ${out.bucket}, actual ${out.actualBucket}).`,
              });
            } else {
              emitToastOnce(key, {
                kind: 'miss',
                title: 'Not This Time · 0 pts',
                message: `Inn ${out.innings}, Ov ${out.over} finished at ${out.actualRuns} runs (${out.actualBucket}), your pick was ${out.bucket}. Try the next over!`,
              });
            }
          }
        } else if (msg.type === 'innings_summary') {
          setSummaries((prev) => {
            if (matchCycleRef.current !== null && msg.matchCycle !== matchCycleRef.current) {
              return prev;
            }
            const exists = prev.some(
              (s) => s.matchCycle === msg.matchCycle && s.innings === msg.innings,
            );
            if (exists) return prev;
            return [...prev, msg];
          });
          setAnnouncement(`Innings ${msg.innings} complete. ${msg.battingTeam} scored ${msg.runs} for ${msg.wickets}.`);
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        setConnStatus(navigator.onLine ? 'reconnecting' : 'offline');
        attemptRef.current += 1;
        const baseDelay = Math.min(10000, 500 * Math.pow(2, attemptRef.current - 1));
        const jitter = Math.floor(Math.random() * 300);
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          connectWs(lastSeqRef.current);
        }, baseDelay + jitter);
      };
    },
    [applyIncomingBall, matchId],
  );

  const manualReload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [matchRes, chatRes, lbRes, histRes] = await Promise.all([
        api.getMatch(matchId),
        api.getChatHistory(matchId, 50).catch(() => ({ messages: [] })),
        api.getLeaderboard(matchId).catch(() => ({ leaderboard: [] })),
        api.getHistory(matchId).catch(() => ({ results: [] })),
      ]);
      if (unmountedRef.current) return;
      const m = matchRes.match;
      setMatch(m);
      matchCycleRef.current = m.matchCycle;
      setBalls(m.recentBalls || []);
      setSummaries(m.inningsSummaries || []);
      setChatMessages(chatRes.messages || []);
      setLeaderboard(lbRes.leaderboard || []);
      setHistory(histRes.results || []);
      persistCursor(m.lastSeq || 0);
      setLastUpdatedAt(new Date().toISOString());
      connectWs(m.lastSeq || 0);
    } catch (err) {
      if (!unmountedRef.current) {
        setError(err.message || 'Could not load live match data.');
        setConnStatus('offline');
      }
    } finally {
      if (!unmountedRef.current) setLoading(false);
    }
  }, [connectWs, matchId]);

  useEffect(() => {
    unmountedRef.current = false;
    manualReload();

    const handleOnline = () => {
      if (!unmountedRef.current) {
        attemptRef.current = 0;
        connectWs(lastSeqRef.current);
      }
    };
    const handleOffline = () => {
      if (!unmountedRef.current) setConnStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unmountedRef.current = true;
      clearTimeout(reconnectTimerRef.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connectWs, manualReload]);

  return {
    match,
    balls,
    chatMessages,
    setChatMessages,
    leaderboard,
    setLeaderboard,
    history,
    summaries,
    connStatus,
    loading,
    error,
    lastSeq,
    lastUpdatedAt,
    announcement,
    predictionVersion,
    manualReload,
    refreshMatchDetail,
  };
}
