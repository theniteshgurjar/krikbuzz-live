import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Flame, Lock, Shield, Sparkles, Target, Trophy, Zap } from 'lucide-react';
import { api } from '../services/api.js';

const BUCKETS = [
  {
    id: '0-5',
    label: '0–5',
    sub: 'Tight over',
    Icon: Shield,
    iconColor: 'text-[#2563EB]',
    idle: 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#60A5FA] hover:bg-[#EFF6FF]/60',
    active: 'border-[#2563EB] bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] ring-2 ring-[#2563EB]/30 shadow-sm',
    titleColor: 'text-[#1E3A8A]',
  },
  {
    id: '6-10',
    label: '6–10',
    sub: 'Balanced',
    Icon: Zap,
    iconColor: 'text-[#059669]',
    idle: 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#34D399] hover:bg-[#ECFDF5]/60',
    active: 'border-[#059669] bg-gradient-to-br from-[#ECFDF5] to-[#D1FAE5] ring-2 ring-[#059669]/30 shadow-sm',
    titleColor: 'text-[#065F46]',
  },
  {
    id: '11+',
    label: '11+',
    sub: 'Big over',
    Icon: Flame,
    iconColor: 'text-[#D97706]',
    idle: 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#FBBF24] hover:bg-[#FFFBEB]/70',
    active: 'border-[#D97706] bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7] ring-2 ring-[#D97706]/30 shadow-sm',
    titleColor: 'text-[#92400E]',
  },
];

export default function PredictionsPanel({ match, user, onRequireAuth, compact = false, refreshKey = 0 }) {
  const [selectedOver, setSelectedOver] = useState(null);
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [myPredictions, setMyPredictions] = useState([]);

  const defaultOver = match
    ? Math.min(20, match.currentOver + (match.lockedOverKey >= match.currentInnings * 100 + match.currentOver ? 1 : 0))
    : 1;
  const targetInnings = match?.currentInnings || 1;
  const targetOver = selectedOver && selectedOver >= defaultOver ? selectedOver : defaultOver;
  const targetKey = targetInnings * 100 + targetOver;
  const isLocked = match ? match.lockedOverKey >= targetKey : true;

  const alreadyPredicted = myPredictions.find(
    (p) =>
      p.matchCycle === match?.matchCycle &&
      p.innings === targetInnings &&
      p.over === targetOver,
  );

  // Compute live streak, total points & exact hits straight from user's predictions
  const summary = useMemo(() => {
    const settled = myPredictions.filter((p) => p.status === 'SETTLED');
    const totalPoints = settled.reduce((s, p) => s + (p.pointsAwarded || 0), 0);
    const exact = settled.filter((p) => p.pointsAwarded === 10).length;
    let streak = 0;
    for (const p of settled) {
      if (p.pointsAwarded > 0) streak += 1;
      else break;
    }
    return { totalPoints, exact, settledCount: settled.length, streak };
  }, [myPredictions]);

  const loadMine = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.getMyPredictions(match?.id || 'demo');
      setMyPredictions(res.predictions || []);
    } catch {
      // ignore transient
    }
  }, [match?.id, user]);

  useEffect(() => {
    loadMine();
  }, [loadMine, match?.currentOver, match?.matchCycle, refreshKey]);

  const handleSubmit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.submitPrediction(match.id, {
        innings: targetInnings,
        over: targetOver,
        bucket: selectedBucket,
        matchCycle: match.matchCycle,
      });
      setFeedback({
        kind: 'ok',
        text: `Locked ${selectedBucket} runs for Inn ${targetInnings}, Over ${targetOver}!`,
      });
      await loadMine();
    } catch (err) {
      setFeedback({ kind: 'err', text: err.message || 'Could not submit prediction' });
    } finally {
      setSubmitting(false);
    }
  };

  // Visual progress of the currently ongoing over until next over locks
  const legalInCurrentOver = match?.legalBallsInOver ?? 0;
  const overProgressPct = Math.min(100, Math.round((legalInCurrentOver / 6) * 100));

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      {/* Exciting gradient prediction hero header */}
      <div className="hero-surface shrink-0 px-4 py-3 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#10B981]/20 text-[#6EE7B7] ring-1 ring-[#10B981]/40">
              <Target className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold leading-tight">Predict Next Over</h3>
              <p className="text-[10px] text-slate-300">
                <strong className="text-[#6EE7B7]">+10</strong> exact · <strong className="text-[#FCD34D]">+3</strong> close · extras count
              </p>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
              isLocked
                ? 'border-[#FCA5A5]/40 bg-[#DC2626]/25 text-[#FECACA]'
                : 'border-[#6EE7B7]/40 bg-[#10B981]/25 text-[#A7F3D0]'
            }`}
          >
            {isLocked ? <Lock className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
            {isLocked ? 'LOCKED' : `I${targetInnings} · O${targetOver}`}
          </span>
        </div>

        {/* User mini stats strip */}
        {user && (
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[10px] tabular-nums">
            <div className="rounded-lg bg-white/10 py-1">
              <span className="inline-flex items-center gap-1 font-bold text-[#6EE7B7]">
                <Trophy className="h-2.5 w-2.5" />
                {summary.totalPoints} pts
              </span>
            </div>
            <div className="rounded-lg bg-white/10 py-1">
              <span className="inline-flex items-center gap-1 font-bold text-[#FCD34D]">
                <Flame className="h-2.5 w-2.5" />
                {summary.streak} streak
              </span>
            </div>
            <div className="rounded-lg bg-white/10 py-1">
              <span className="inline-flex items-center gap-1 font-bold text-white">
                <Sparkles className="h-2.5 w-2.5 text-[#38BDF8]" />
                {summary.exact}/{summary.settledCount} exact
              </span>
            </div>
          </div>
        )}

        {/* Current over progress bar */}
        {match && (
          <div className="mt-2.5">
            <div className="mb-1 flex justify-between text-[9px] font-medium text-slate-300 tabular-nums">
              <span>Current over progress ({legalInCurrentOver}/6 balls)</span>
              <span>Ov {defaultOver} locks after ball 6</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#FBBF24] transition-all duration-500"
                style={{ width: `${overProgressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Pinned picker controls */}
      <div className="shrink-0 p-3.5">
        {match && (
          <div className="mb-2.5 flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#64748B]">Target:</span>
            {[0, 1, 2].map((offset) => {
              const ov = defaultOver + offset;
              if (ov > 20) return null;
              const active = targetOver === ov;
              return (
                <button
                  key={ov}
                  type="button"
                  onClick={() => setSelectedOver(ov)}
                  className={`h-7 rounded-full border px-3 text-[11px] font-bold tabular-nums transition ${
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-xs'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Ov {ov}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {BUCKETS.map((b) => {
            const active = selectedBucket === b.id;
            return (
              <button
                key={b.id}
                type="button"
                disabled={isLocked || Boolean(alreadyPredicted)}
                onClick={() => setSelectedBucket(b.id)}
                className={`group flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center transition duration-150 disabled:opacity-55 ${
                  active ? b.active : b.idle
                }`}
              >
                <b.Icon className={`h-4 w-4 ${b.iconColor}`} />
                <span className={`mt-1 font-display text-lg font-extrabold leading-tight tabular-nums ${active ? b.titleColor : 'text-[#0F172A]'}`}>
                  {b.label}
                </span>
                <span className="text-[9px] font-semibold text-[#64748B]">{b.sub}</span>
              </button>
            );
          })}
        </div>

        {alreadyPredicted ? (
          <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[#A7F3D0] bg-gradient-to-r from-[#ECFDF5] to-[#D1FAE5] px-3 py-2.5 text-xs font-semibold text-[#065F46]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
            <span>
              Locked <strong>{alreadyPredicted.bucket} runs</strong> for Inn {targetInnings}, Ov {targetOver}
            </span>
          </div>
        ) : (
          <button
            type="button"
            disabled={submitting || isLocked}
            onClick={handleSubmit}
            className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#0D9488] text-xs font-extrabold tracking-wide text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            {!user
              ? 'Sign in to play'
              : submitting
                ? 'Locking pick…'
                : isLocked
                  ? 'Over locked'
                  : `Lock ${selectedBucket} runs · Ov ${targetOver}`}
          </button>
        )}

        {feedback && (
          <p role="status" className={`mt-2 text-center text-[11px] font-medium ${feedback.kind === 'ok' ? 'text-[#059669]' : 'text-[#DC2626]'}`}>
            {feedback.text}
          </p>
        )}
      </div>

      {/* Scrollable result cards */}
      {!compact && (
        <div className="flex flex-1 min-h-0 flex-col border-t border-[#E2E8F0] bg-[#F8FAFC]/60">
          <div className="flex shrink-0 items-center justify-between px-4 py-2">
            <h4 className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Recent results</h4>
            <span className="text-[10px] text-[#94A3B8] tabular-nums">{myPredictions.length} total</span>
          </div>
          <div className="app-scroll flex-1 min-h-0 space-y-1.5 overflow-y-auto px-3 pb-3">
            {!user ? (
              <p className="px-1 text-xs text-[#64748B]">Sign in to track your predictions, streak, and wins.</p>
            ) : myPredictions.length === 0 ? (
              <p className="px-1 text-xs text-[#64748B]">Pick a runs bucket above to win +10 pts on exact hits!</p>
            ) : (
              myPredictions.slice(0, 20).map((p) => {
                const isWin = p.status === 'SETTLED' && p.pointsAwarded === 10;
                const isClose = p.status === 'SETTLED' && p.pointsAwarded === 3;
                const isMiss = p.status === 'SETTLED' && p.pointsAwarded === 0;
                const cardClass = isWin
                  ? 'border-[#A7F3D0] bg-[#ECFDF5]'
                  : isClose
                    ? 'border-[#FDE68A] bg-[#FFFBEB]'
                    : isMiss
                      ? 'border-[#FECACA]/70 bg-white'
                      : 'border-[#E2E8F0] bg-white';
                const badgeClass = isWin
                  ? 'bg-[#059669] text-white'
                  : isClose
                    ? 'bg-[#D97706] text-white'
                    : isMiss
                      ? 'bg-[#F1F5F9] text-[#64748B]'
                      : p.status === 'VOID'
                        ? 'bg-[#E2E8F0] text-[#475569]'
                        : 'bg-[#EFF6FF] text-[#1D4ED8]';
                const badgeText = isWin
                  ? 'WIN +10'
                  : isClose
                    ? 'CLOSE +3'
                    : isMiss
                      ? 'MISSED 0'
                      : p.status === 'VOID'
                        ? 'VOID'
                        : 'PENDING';

                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs tabular-nums ${cardClass}`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A]">
                        Inn {p.innings} · Ov {p.over}
                        <span className="ml-1.5 font-normal text-[#64748B] text-[10px]">C{p.matchCycle}</span>
                      </p>
                      <p className="text-[10px] text-[#475569]">
                        Pick <strong>{p.bucket}</strong>
                        {p.actualRuns != null && (
                          <>
                            {' · '}Actual <strong>{p.actualRuns} runs</strong>
                            {p.actualBucket ? ` (${p.actualBucket})` : ''}
                          </>
                        )}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold tracking-wide ${badgeClass}`}>
                      {badgeText}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
