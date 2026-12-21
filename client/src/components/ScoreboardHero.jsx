import { Flame, Play, RefreshCw, Trophy, Wifi, WifiOff, Zap } from 'lucide-react';
import { estimateWinProbability, formatTime, outcomeBadgeClasses } from '../utils/format.js';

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
  const recentBalls = balls.slice(-12);
  const winProb = estimateWinProbability(match);

  const statusMeta = {
    live: { label: 'LIVE WS', dot: 'bg-[#B8FF4F] animate-live-dot', text: 'text-[#B8FF4F]', Icon: Wifi },
    reconnecting: { label: 'RECONNECTING', dot: 'bg-[#F59E0B] animate-pulse', text: 'text-[#F59E0B]', Icon: RefreshCw },
    connecting: { label: 'CONNECTING', dot: 'bg-[#38BDF8] animate-pulse', text: 'text-[#38BDF8]', Icon: Wifi },
    offline: { label: 'OFFLINE', dot: 'bg-[#F43F5E]', text: 'text-[#F43F5E]', Icon: WifiOff },
  }[connStatus] || { label: 'LIVE', dot: 'bg-[#B8FF4F]', text: 'text-[#B8FF4F]', Icon: Wifi };

  return (
    <section
      aria-label="Live match scoreboard"
      className="relative overflow-hidden rounded-2xl border border-[#26334D] bg-gradient-to-br from-[#142038] via-[#121A2A] to-[#0D1422] shadow-xl"
    >
      {/* Top subtle stadium accent line */}
      <div className="h-1 w-full bg-gradient-to-r from-[#B8FF4F] via-[#22C55E] to-[#38BDF8]" />

      <div className="p-4 sm:p-6">
        {/* Top meta bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0B101B]/80 px-2.5 py-1 font-semibold tracking-wide ${statusMeta.text}`}>
              <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
              {statusMeta.label}
            </span>
            <span className="rounded-full border border-[#26334D] bg-[#0B101B]/70 px-2.5 py-1 font-medium text-[#CBD5E1]">
              Cycle #{match.matchCycle} · Innings {match.currentInnings}
            </span>
            <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-1 font-medium text-[#7DD3FC]">
              Simulated Match
            </span>
            {match.nextBallIsFreeHit && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/50 bg-[#F59E0B]/20 px-2.5 py-1 font-bold text-[#FCD34D]">
                <Flame className="h-3 w-3" />
                FREE HIT
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#94A3B8] tabular-nums">
            <span>Seq #{lastSeq}</span>
            {lastUpdatedAt && <span>· Updated {formatTime(lastUpdatedAt)}</span>}
            {isAdmin && (
              <button
                type="button"
                disabled={simulating}
                onClick={() => onSimulate(1)}
                className="ml-1 inline-flex items-center gap-1 rounded-lg border border-[#B8FF4F]/40 bg-[#B8FF4F]/15 px-2.5 py-1 text-[11px] font-semibold text-[#B8FF4F] hover:bg-[#B8FF4F]/25 disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                +1 Ball
              </button>
            )}
          </div>
        </div>

        {/* Last completed match banner */}
        {match.lastResult && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#22C55E]/25 bg-[#22C55E]/10 px-3 py-1 text-[11px] text-[#86EFAC]">
            <Trophy className="h-3.5 w-3.5" />
            <span>Last fixture ({match.lastResult.fixtureCode}): {match.lastResult.marginText}</span>
          </div>
        )}

        {/* Main Score Row */}
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#94A3B8] uppercase">
              {match.teamA.name} vs {match.teamB.name} · Toss: {toss.winnerName} opted to {toss.decision}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-display text-3xl font-extrabold tracking-wide text-white sm:text-4xl uppercase">
                {score.battingTeamName}
              </span>
              <span className="font-display text-5xl font-extrabold tracking-tight text-[#B8FF4F] sm:text-6xl tabular-nums leading-none">
                {score.runs}/{score.wickets}
              </span>
              <span className="font-display text-2xl font-bold text-[#CBD5E1] tabular-nums">
                ({score.overs} ov)
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBD5E1] tabular-nums">
              <span>
                CRR <strong className="text-white">{score.runRate.toFixed(2)}</strong>
              </span>
              {target != null && (
                <>
                  <span>
                    Target <strong className="text-[#FCD34D]">{target}</strong>
                  </span>
                  <span>
                    RRR <strong className="text-[#38BDF8]">{score.requiredRunRate != null ? score.requiredRunRate.toFixed(2) : '—'}</strong>
                  </span>
                  <span className="font-medium text-[#86EFAC]">
                    Need {runsNeeded} off {ballsRemaining} ball{ballsRemaining === 1 ? '' : 's'}
                  </span>
                </>
              )}
              <span className="text-[#94A3B8]">
                Extras {score.extras?.total ?? 0} (wd {score.extras?.wides ?? 0}, nb {score.extras?.noBalls ?? 0})
              </span>
            </div>
          </div>

          {/* Win Probability Estimate */}
          {winProb && (
            <div className="w-full rounded-xl border border-[#26334D] bg-[#0B101B]/70 p-3 lg:w-64">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3 w-3 text-[#38BDF8]" />
                  Win Prob.
                </span>
                <span className="text-[#64748B]">Simulated Estimate</span>
              </div>
              <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                <span className="text-[#B8FF4F]">{winProb.battingTeam} {winProb.battingPct}%</span>
                <span className="text-[#CBD5E1]">{winProb.bowlingTeam} {winProb.bowlingPct}%</span>
              </div>
              <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-[#1A253A]">
                <div
                  className="bg-[#B8FF4F] transition-all duration-500"
                  style={{ width: `${winProb.battingPct}%` }}
                />
                <div
                  className="bg-[#38BDF8]/70 transition-all duration-500"
                  style={{ width: `${winProb.bowlingPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Active Batters & Bowler Strip */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#26334D]/80 pt-4 sm:grid-cols-3">
          {currentBatters.map((batter) => (
            <div
              key={batter.playerId}
              className="flex items-center justify-between rounded-xl border border-[#26334D]/80 bg-[#0B101B]/60 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {batter.name}
                  {batter.isStriker && (
                    <span className="ml-1.5 inline-block text-xs font-bold text-[#B8FF4F]" title="On strike">
                      *
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-[#94A3B8] tabular-nums">
                  {batter.fours}×4 · {batter.sixes}×6 · SR {batter.strikeRate.toFixed(1)}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <span className="font-display text-2xl font-bold text-white">{batter.runs}</span>
                <span className="ml-1 text-xs text-[#94A3B8]">({batter.balls})</span>
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between rounded-xl border border-[#38BDF8]/25 bg-[#0B101B]/60 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-wider text-[#7DD3FC] uppercase">Bowling</p>
              <p className="truncate text-sm font-semibold text-white">{currentBowler.name}</p>
            </div>
            <div className="text-right tabular-nums">
              <p className="font-display text-2xl font-bold text-[#38BDF8]">
                {currentBowler.wickets}-{currentBowler.runs}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {currentBowler.overs} ov · Econ {currentBowler.economy.toFixed(1)}
              </p>
            </div>
          </div>
        </div>

        {/* Recent Deliveries Ribbon */}
        <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
            Recent
          </span>
          {recentBalls.length === 0 ? (
            <span className="text-xs text-[#64748B]">Waiting for first delivery...</span>
          ) : (
            recentBalls.map((ball) => (
              <span
                key={ball.seq}
                title={`Seq #${ball.seq}: ${ball.batterName} vs ${ball.bowlerName}`}
                className={`animate-ball-pop inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full border px-2 text-xs font-extrabold tabular-nums ${outcomeBadgeClasses(
                  ball.outcome,
                )}`}
              >
                {ball.outcome === '0' ? '•' : ball.outcome}
              </span>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
