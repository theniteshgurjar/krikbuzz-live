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
    live: { label: 'LIVE', dot: 'bg-[#10B981] animate-live-dot', pill: 'bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/30' },
    reconnecting: { label: 'SYNCING', dot: 'bg-[#F59E0B] animate-pulse', pill: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/30' },
    connecting: { label: 'CONNECTING', dot: 'bg-[#38BDF8] animate-pulse', pill: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/30' },
    offline: { label: 'OFFLINE', dot: 'bg-[#EF4444]', pill: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/30' },
  }[connStatus] || { label: 'LIVE', dot: 'bg-[#10B981]', pill: 'bg-[#10B981]/15 text-[#6EE7B7] border-[#10B981]/30' };

  return (
    <section
      aria-label="Live match scoreboard"
      className="overflow-hidden rounded-2xl bg-[#0E1F2E] text-white shadow-md"
    >
      {/* Compact top bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 font-bold tracking-wide ${statusMeta.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
            {statusMeta.label}
          </span>
          <span className="truncate font-medium text-slate-300">
            {match.teamA.shortName} vs {match.teamB.shortName} · Inn {match.currentInnings}
          </span>
          <span className="hidden rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 sm:inline">
            Simulated · Cycle #{match.matchCycle}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-[10px] text-slate-400 tabular-nums">
          <span>#{lastSeq}</span>
          {lastUpdatedAt && <span className="hidden sm:inline">· {formatTime(lastUpdatedAt)}</span>}
          {isAdmin && (
            <button
              type="button"
              disabled={simulating}
              onClick={() => onSimulate(1)}
              className="inline-flex items-center gap-1 rounded-md bg-[#0D9488] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              <Play className="h-2.5 w-2.5" />
              +1
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-3.5 sm:px-5 sm:py-4">
        {/* Main score row — tight on mobile, spacious on desktop */}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-slate-200 sm:text-xl">
                {score.battingTeamName}
              </span>
              {match.nextBallIsFreeHit && (
                <span className="inline-flex items-center gap-0.5 rounded bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-extrabold text-[#1F1200] uppercase">
                  <Flame className="h-2.5 w-2.5" />
                  Free Hit
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
              <span className="font-display text-4xl font-extrabold leading-none tracking-tight text-white sm:text-5xl">
                {score.runs}/{score.wickets}
              </span>
              <span className="text-base font-semibold text-slate-300 sm:text-lg">
                ({score.overs})
              </span>
            </div>
          </div>

          <div className="shrink-0 text-right text-xs tabular-nums">
            <p className="text-slate-300">
              CRR <strong className="text-white">{score.runRate.toFixed(2)}</strong>
            </p>
            {target != null ? (
              <>
                <p className="mt-0.5 text-slate-300">
                  Target <strong className="text-[#FCD34D]">{target}</strong>
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#6EE7B7]">
                  Need {runsNeeded} off {ballsRemaining}
                </p>
              </>
            ) : (
              <p className="mt-0.5 max-w-[140px] truncate text-[11px] text-slate-400">
                Toss: {toss.winner} ({toss.decision})
              </p>
            )}
          </div>
        </div>

        {/* Last completed match mini-banner */}
        {match.lastResult && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#6EE7B7]">
            <Trophy className="h-3 w-3 shrink-0" />
            <span className="truncate">Prev ({match.lastResult.fixtureCode}): {match.lastResult.marginText}</span>
          </div>
        )}

        {/* Active Batters + Bowler compact strip (mobile friendly!) */}
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 sm:grid-cols-3">
          {currentBatters.map((batter) => (
            <div
              key={batter.playerId}
              className="flex items-center justify-between gap-2 rounded-xl bg-white/7 px-2.5 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  <span className="sm:hidden">{shortPlayerName(batter.name)}</span>
                  <span className="hidden sm:inline">{batter.name}</span>
                  {batter.isStriker && <span className="ml-1 text-[#34D399]">*</span>}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  {batter.fours}×4 {batter.sixes}×6
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <span className="text-sm font-bold text-white">{batter.runs}</span>
                <span className="ml-0.5 text-[10px] text-slate-400">({batter.balls})</span>
              </div>
            </div>
          ))}

          <div className="col-span-2 flex items-center justify-between gap-2 rounded-xl bg-[#0D9488]/20 px-2.5 py-2 sm:col-span-1">
            <div className="min-w-0">
              <p className="text-[9px] font-bold tracking-wider text-[#5EEAD4] uppercase">Bowling</p>
              <p className="truncate text-xs font-semibold text-white">{currentBowler.name}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <span className="text-sm font-bold text-white">
                {currentBowler.wickets}-{currentBowler.runs}
              </span>
              <span className="ml-1 text-[10px] text-slate-300">({currentBowler.overs})</span>
            </div>
          </div>
        </div>

        {/* Recent deliveries row + slim win prob */}
        <div className="mt-3 flex flex-col gap-2.5 border-t border-white/10 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            <span className="shrink-0 text-[10px] font-semibold tracking-wider text-slate-400 uppercase mr-0.5">
              Balls
            </span>
            {recentBalls.length === 0 ? (
              <span className="text-[11px] text-slate-400">Waiting for first ball…</span>
            ) : (
              recentBalls.map((ball) => (
                <span
                  key={ball.seq}
                  className={`animate-ball-pop inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums ${outcomeBadgeDarkClasses(
                    ball.outcome,
                  )}`}
                >
                  {ball.outcome === '0' ? '•' : ball.outcome}
                </span>
              ))
            )}
          </div>

          {winProb && (
            <div className="flex items-center gap-2 sm:w-52">
              <span className="shrink-0 text-[10px] font-semibold text-[#6EE7B7] tabular-nums">
                {winProb.battingTeam} {winProb.battingPct}%
              </span>
              <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="bg-[#10B981] transition-all duration-500"
                  style={{ width: `${winProb.battingPct}%` }}
                />
              </div>
              <span className="shrink-0 text-[10px] font-medium text-slate-300 tabular-nums" title="Simulated estimate">
                {winProb.bowlingPct}% {winProb.bowlingTeam}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
