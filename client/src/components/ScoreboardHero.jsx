import { Flame, Play, Trophy } from 'lucide-react';
import {
  estimateWinProbability,
  formatTime,
  outcomeBadgeDarkClasses,
  shortPlayerName,
} from '../utils/format.js';

export default function ScoreboardHero({
  match,
  balls,
  connStatus,
  lastSeq,
  lastUpdatedAt,
  isAdmin,
  onSimulate,
  simulating,
}) {
  if (!match) return null;

  const { score, currentBatters, currentBowler, toss, target, runsNeeded, ballsRemaining } = match;
  const recentBalls = balls.slice(-8);
  const winProb = estimateWinProbability(match);

  const statusMeta = {
    live: { label: 'LIVE', dot: 'bg-[#10B981] animate-live-dot', pill: 'bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/35' },
    reconnecting: { label: 'SYNCING', dot: 'bg-[#F59E0B] animate-pulse', pill: 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/35' },
    connecting: { label: 'CONNECTING', dot: 'bg-[#38BDF8] animate-pulse', pill: 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/35' },
    offline: { label: 'OFFLINE', dot: 'bg-[#F43F5E]', pill: 'bg-[#F43F5E]/20 text-[#FDA4AF] border-[#F43F5E]/35' },
  }[connStatus] || { label: 'LIVE', dot: 'bg-[#10B981]', pill: 'bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/35' };

  return (
    <section
      aria-label="Live match scoreboard"
      className="hero-surface shrink-0 overflow-hidden rounded-2xl text-white shadow-[0_8px_24px_-12px_rgba(11,18,32,0.45)] ring-1 ring-white/10"
    >
      {/* Ultra-tight meta header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-1.5 text-[10px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-bold tracking-wide ${statusMeta.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
            {statusMeta.label}
          </span>
          <span className="truncate font-semibold text-slate-200">
            {match.teamA.shortName} vs {match.teamB.shortName}
            <span className="font-normal text-slate-400"> · Inn {match.currentInnings}</span>
          </span>
          <span className="hidden rounded bg-white/10 px-1.5 py-0.5 font-medium text-slate-200 sm:inline">
            Simulated · C{match.matchCycle}
          </span>
          {match.lastResult && (
            <span className="hidden items-center gap-1 truncate text-[#6EE7B7] lg:inline-flex">
              <Trophy className="h-3 w-3 shrink-0" />
              Prev: {match.lastResult.marginText}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 text-slate-400 tabular-nums">
          <span>#{lastSeq}</span>
          {lastUpdatedAt && <span className="hidden sm:inline">· {formatTime(lastUpdatedAt)}</span>}
          {isAdmin && (
            <button
              type="button"
              disabled={simulating}
              onClick={() => onSimulate(1)}
              className="inline-flex items-center gap-1 rounded-md bg-[#059669] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#047857] disabled:opacity-50"
            >
              <Play className="h-2.5 w-2.5" />
              +1
            </button>
          )}
        </div>
      </div>

      {/* Main compact score row */}
      <div className="px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-slate-300 sm:text-base">
                {score.battingTeamName}
              </span>
              {match.nextBallIsFreeHit && (
                <span className="inline-flex items-center gap-0.5 rounded bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-extrabold text-[#1F1200] uppercase">
                  <Flame className="h-2.5 w-2.5" />
                  Free Hit
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                {score.runs}/{score.wickets}
              </span>
              <span className="text-sm font-semibold text-slate-300 sm:text-base">
                ({score.overs} ov)
              </span>
            </div>
          </div>

          <div className="shrink-0 text-right text-[11px] tabular-nums">
            <p className="text-slate-300">
              CRR <strong className="text-white">{score.runRate.toFixed(2)}</strong>
            </p>
            {target != null ? (
              <>
                <p className="text-slate-300">
                  Target <strong className="text-[#FCD34D]">{target}</strong>
                </p>
                <p className="text-[10px] font-semibold text-[#6EE7B7]">
                  Need {runsNeeded} off {ballsRemaining}
                </p>
              </>
            ) : (
              <p className="text-[10px] text-slate-400">
                Toss: {toss.winner} ({toss.decision})
              </p>
            )}
          </div>
        </div>

        {/* Tight 2-col batters + bowler row */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:gap-2">
          {currentBatters.map((batter) => (
            <div
              key={batter.playerId}
              className="flex items-center justify-between gap-1 rounded-xl bg-white/8 px-2 py-1.5 sm:px-2.5"
            >
              <p className="min-w-0 truncate text-[11px] font-semibold text-white">
                <span className="sm:hidden">{shortPlayerName(batter.name)}</span>
                <span className="hidden sm:inline">{batter.name}</span>
                {batter.isStriker && <span className="ml-0.5 text-[#34D399]">*</span>}
              </p>
              <span className="shrink-0 text-[11px] font-bold text-white tabular-nums">
                {batter.runs}
                <span className="ml-0.5 font-normal text-slate-400 text-[10px]">({batter.balls})</span>
              </span>
            </div>
          ))}

          <div className="flex items-center justify-between gap-1 rounded-xl bg-[#059669]/25 px-2 py-1.5 ring-1 ring-[#10B981]/25 sm:px-2.5">
            <p className="min-w-0 truncate text-[11px] font-semibold text-[#D1FAE5]">
              <span className="sm:hidden">{shortPlayerName(currentBowler.name)}</span>
              <span className="hidden sm:inline">{currentBowler.name}</span>
            </p>
            <span className="shrink-0 text-[11px] font-bold text-white tabular-nums">
              {currentBowler.wickets}-{currentBowler.runs}
            </span>
          </div>
        </div>

        {/* Single-line recent balls + slim win prob bar */}
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto">
            {recentBalls.length === 0 ? (
              <span className="text-[10px] text-slate-400">Waiting for first ball…</span>
            ) : (
              recentBalls.map((ball) => (
                <span
                  key={ball.seq}
                  className={`animate-ball-pop inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1 text-[10px] font-bold tabular-nums ${outcomeBadgeDarkClasses(
                    ball.outcome,
                  )}`}
                >
                  {ball.outcome === '0' ? '•' : ball.outcome}
                </span>
              ))
            )}
          </div>

          {winProb && (
            <div className="hidden shrink-0 items-center gap-2 sm:flex sm:w-44">
              <span className="text-[10px] font-semibold text-[#6EE7B7] tabular-nums">
                {winProb.battingTeam} {winProb.battingPct}%
              </span>
              <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="bg-[#10B981] transition-all duration-500"
                  style={{ width: `${winProb.battingPct}%` }}
                />
              </div>
              <span className="text-[10px] font-medium text-slate-300 tabular-nums" title="Simulated estimate">
                {winProb.bowlingPct}%
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
