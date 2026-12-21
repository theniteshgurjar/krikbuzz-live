import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import { api } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5 runs', hint: 'Quiet over' },
  { id: '6-10', label: '6–10 runs', hint: 'Steady scoring' },
  { id: '11+', label: '11+ runs', hint: 'Big over' },
];

export default function PredictionsPanel({ match, user, onRequireAuth, compact = false }) {
  const [selectedOver, setSelectedOver] = useState(null);
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { kind: 'ok' | 'err', text }
  const [myPredictions, setMyPredictions] = useState([]);

  const defaultOver = match ? Math.min(20, match.currentOver + (match.lockedOverKey >= match.currentInnings * 100 + match.currentOver ? 1 : 0)) : 1;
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
        text: `Locked in ${selectedBucket} for Innings ${targetInnings}, Over ${targetOver}!`,
      });
      await loadMine();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err.message || 'Could not submit prediction',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#26334D] bg-[#121A2A] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-1.5 font-display text-xl font-bold tracking-wide text-white uppercase">
              <Target className="h-4 w-4 text-[#B8FF4F]" />
              Predict Next Over Runs
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              10 pts exact · 3 pts adjacent · extras included · virtual points only
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
              isLocked
                ? 'border border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#FDA4AF]'
                : 'border border-[#B8FF4F]/40 bg-[#B8FF4F]/15 text-[#B8FF4F]'
            }`}
          >
            {isLocked ? <Lock className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
            {isLocked ? 'Locked' : `Open · Inn ${targetInnings} Ov ${targetOver}`}
          </span>
        </div>

        {/* Target over selector */}
        {!compact && match && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#94A3B8]">Target over:</span>
            {[0, 1, 2].map((offset) => {
              const ov = defaultOver + offset;
              if (ov > 20) return null;
              const active = targetOver === ov;
              return (
                <button
                  key={ov}
                  type="button"
                  onClick={() => setSelectedOver(ov)}
                  className={`rounded-lg border px-2.5 py-1 font-semibold tabular-nums transition ${
                    active
                      ? 'border-[#B8FF4F] bg-[#B8FF4F]/15 text-[#B8FF4F]'
                      : 'border-[#26334D] bg-[#0B101B] text-[#CBD5E1] hover:border-[#3B4E73]'
                  }`}
                >
                  Ov {ov}
                </button>
              );
            })}
          </div>
        )}

        {/* Buckets */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {BUCKETS.map((b) => {
            const active = selectedBucket === b.id;
            return (
              <button
                key={b.id}
                type="button"
                disabled={isLocked || Boolean(alreadyPredicted)}
                onClick={() => setSelectedBucket(b.id)}
                className={`rounded-xl border p-3 text-center transition disabled:opacity-50 ${
                  active
                    ? 'border-[#B8FF4F] bg-[#B8FF4F]/15 text-white shadow-[0_0_0_1px_rgba(184,255,79,0.2)]'
                    : 'border-[#26334D] bg-[#0B101B] text-[#CBD5E1] hover:border-[#3B4E73]'
                }`}
              >
                <div className="font-display text-xl font-bold tabular-nums">{b.label}</div>
                <div className="mt-0.5 text-[10px] text-[#94A3B8]">{b.hint}</div>
              </button>
            );
          })}
        </div>

        {alreadyPredicted ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2 text-xs text-[#86EFAC]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              You picked <strong>{alreadyPredicted.bucket}</strong> for Innings {targetInnings}, Over {targetOver}.
            </span>
          </div>
        ) : (
          <button
            type="button"
            disabled={submitting || isLocked}
            onClick={handleSubmit}
            className="mt-3 w-full rounded-xl bg-[#B8FF4F] py-2.5 text-xs font-extrabold tracking-wide text-[#0B101B] uppercase transition hover:brightness-110 disabled:opacity-50"
          >
            {!user
              ? 'Sign in to Predict'
              : submitting
                ? 'Submitting...'
                : isLocked
                  ? 'Over Locked'
                  : `Lock Prediction (${selectedBucket})`}
          </button>
        )}

        {feedback && (
          <p
            role="status"
            className={`mt-2.5 text-xs ${
              feedback.kind === 'ok' ? 'text-[#86EFAC]' : 'text-[#FDA4AF]'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {/* Prediction history */}
      {!compact && user && (
        <div className="rounded-2xl border border-[#26334D] bg-[#121A2A] p-4">
          <h4 className="mb-3 text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
            Your Recent Predictions
          </h4>
          {myPredictions.length === 0 ? (
            <p className="text-xs text-[#64748B]">No predictions submitted yet. Pick an upcoming over above!</p>
          ) : (
            <ul className="divide-y divide-[#26334D]/60 text-xs tabular-nums">
              {myPredictions.slice(0, 12).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-semibold text-white">
                      C{p.matchCycle} · Inn {p.innings} Ov {p.over}
                    </span>
                    <span className="ml-2 text-[#94A3B8]">Pick: {p.bucket}</span>
                    {p.actualRuns != null && (
                      <span className="ml-2 text-[#CBD5E1]">Actual: {p.actualRuns} runs</span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      p.status === 'PENDING'
                        ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                        : p.status === 'VOID'
                          ? 'bg-[#1A253A] text-[#94A3B8]'
                          : p.pointsAwarded === 10
                            ? 'bg-[#B8FF4F]/20 text-[#B8FF4F]'
                            : p.pointsAwarded === 3
                              ? 'bg-[#F59E0B]/20 text-[#FCD34D]'
                              : 'bg-[#F43F5E]/15 text-[#FDA4AF]'
                    }`}
                  >
                    {p.status === 'PENDING'
                      ? 'Pending'
                      : p.status === 'VOID'
                        ? 'Void'
                        : `+${p.pointsAwarded} pts`}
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
