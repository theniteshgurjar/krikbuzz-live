import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import { api } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5', hint: 'runs' },
  { id: '6-10', label: '6–10', hint: 'runs' },
  { id: '11+', label: '11+', hint: 'runs' },
];

export default function PredictionsPanel({ match, user, onRequireAuth, compact = false }) {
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
  }, [loadMine, match?.currentOver, match?.matchCycle]);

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
        text: `Locked ${selectedBucket} runs for Inn ${targetInnings}, Over ${targetOver}.`,
      });
      await loadMine();
    } catch (err) {
      setFeedback({ kind: 'err', text: err.message || 'Could not submit prediction' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#0F172A]">
              <Target className="h-4 w-4 text-[#0D9488]" />
              Predict next over
            </h3>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              10 pts exact · 3 pts adjacent · extras included
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
              isLocked
                ? 'bg-[#FEF2F2] text-[#B91C1C]'
                : 'bg-[#CCFBF1] text-[#0F766E]'
            }`}
          >
            {isLocked ? <Lock className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
            {isLocked ? 'Locked' : `Inn ${targetInnings} · Ov ${targetOver}`}
          </span>
        </div>

        {!compact && match && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 text-[#64748B]">Over:</span>
            {[0, 1, 2].map((offset) => {
              const ov = defaultOver + offset;
              if (ov > 20) return null;
              const active = targetOver === ov;
              return (
                <button
                  key={ov}
                  type="button"
                  onClick={() => setSelectedOver(ov)}
                  className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold tabular-nums transition ${
                    active
                      ? 'border-[#0E1F2E] bg-[#0E1F2E] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Ov {ov}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2">
          {BUCKETS.map((b) => {
            const active = selectedBucket === b.id;
            return (
              <button
                key={b.id}
                type="button"
                disabled={isLocked || Boolean(alreadyPredicted)}
                onClick={() => setSelectedBucket(b.id)}
                className={`min-h-[58px] rounded-xl border p-2 text-center transition disabled:opacity-50 ${
                  active
                    ? 'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E] ring-1 ring-[#0D9488]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]'
                }`}
              >
                <div className="font-display text-lg font-extrabold tabular-nums leading-tight">{b.label}</div>
                <div className="text-[10px] text-[#64748B]">{b.hint}</div>
              </button>
            );
          })}
        </div>

        {alreadyPredicted ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2.5 text-xs text-[#0F766E]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Picked <strong>{alreadyPredicted.bucket}</strong> for Inn {targetInnings}, Ov {targetOver}
            </span>
          </div>
        ) : (
          <button
            type="button"
            disabled={submitting || isLocked}
            onClick={handleSubmit}
            className="mt-3 min-h-[44px] w-full rounded-xl bg-[#0E1F2E] py-2.5 text-xs font-bold text-white transition hover:bg-[#163046] disabled:opacity-50"
          >
            {!user
              ? 'Sign in to predict'
              : submitting
                ? 'Locking…'
                : isLocked
                  ? 'Over locked'
                  : `Submit ${selectedBucket} runs`}
          </button>
        )}

        {feedback && (
          <p
            role="status"
            className={`mt-2 text-xs ${feedback.kind === 'ok' ? 'text-[#059669]' : 'text-[#DC2626]'}`}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {!compact && user && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <h4 className="mb-2.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
            Your predictions
          </h4>
          {myPredictions.length === 0 ? (
            <p className="text-xs text-[#64748B]">No predictions yet. Pick an upcoming over above!</p>
          ) : (
            <ul className="divide-y divide-[#F1F5F9] text-xs tabular-nums">
              {myPredictions.slice(0, 12).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-semibold text-[#0F172A]">
                      I{p.innings} O{p.over}
                    </span>
                    <span className="ml-1.5 text-[11px] text-[#64748B]">C{p.matchCycle}</span>
                    <span className="ml-2 text-[#334155]">Pick {p.bucket}</span>
                    {p.actualRuns != null && (
                      <span className="ml-2 text-[#64748B]">({p.actualRuns})</span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      p.status === 'PENDING'
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : p.status === 'VOID'
                          ? 'bg-[#F1F5F9] text-[#64748B]'
                          : p.pointsAwarded === 10
                            ? 'bg-[#CCFBF1] text-[#0F766E]'
                            : p.pointsAwarded === 3
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#FEF2F2] text-[#B91C1C]'
                    }`}
                  >
                    {p.status === 'PENDING'
                      ? 'Pending'
                      : p.status === 'VOID'
                        ? 'Void'
                        : `+${p.pointsAwarded}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
