import { Radio } from 'lucide-react';
import { formatOverBall, outcomeBadgeClasses } from '../utils/format.js';

export default function CommentaryFeed({ balls, summaries = [], limit = 60 }) {
  const ordered = [...balls].reverse().slice(0, limit);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      {/* Pinned header — never scrolls away */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
        <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#0F172A]">
          <Radio className="h-3.5 w-3.5 text-[#059669]" />
          Ball-by-ball commentary
        </h3>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-semibold text-[#047857]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#059669] animate-live-dot" />
          Live
        </span>
      </div>

      {/* Internal scrollable commentary list */}
      <div className="app-scroll flex-1 min-h-0 overflow-y-auto">
        {summaries.length > 0 && (
          <div className="space-y-2 border-b border-[#E2E8F0] bg-[#F8FAFC]/60 p-3">
            {[...summaries].reverse().map((sum, idx) => (
              <div
                key={`${sum.matchCycle}-${sum.innings}-${idx}`}
                className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-bold text-[#1E3A8A]">
                    Innings {sum.innings}: {sum.battingTeam} {sum.runs}/{sum.wickets} ({sum.overs})
                  </h4>
                  <span className="rounded-full border border-[#BFDBFE] bg-white px-2 py-0.5 text-[9px] font-semibold text-[#1D4ED8]">
                    {sum.source === 'llm' ? 'AI Summary' : 'Summary'}
                  </span>
                </div>
                <ul className="space-y-1 text-[11px] text-[#1E40AF]">
                  {sum.highlights.map((line, i) => (
                    <li key={i} className="flex gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#2563EB]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {ordered.length === 0 ? (
          <div className="flex h-full items-center justify-center p-8 text-center text-xs text-[#64748B]">
            Waiting for deliveries in the current match…
          </div>
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {ordered.map((ball) => (
              <li key={ball.seq} className="flex gap-3 px-4 py-2.5 transition hover:bg-[#F8FAFC]">
                <div className="flex shrink-0 flex-col items-center gap-0.5 pt-0.5">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold tabular-nums ${outcomeBadgeClasses(
                      ball.outcome,
                    )}`}
                  >
                    {ball.outcome === '0' ? '•' : ball.outcome}
                  </span>
                  <span className="text-[9px] font-semibold text-[#64748B] tabular-nums">
                    {formatOverBall(ball)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-[#0F172A]">
                      {ball.bowlerName} to {ball.batterName}
                      <span className="ml-1.5 font-normal text-[#64748B] tabular-nums">
                        {ball.scoreAfter.runs}/{ball.scoreAfter.wickets}
                      </span>
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                        ball.commentarySource === 'llm'
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#F1F5F9] text-[#64748B]'
                      }`}
                    >
                      {ball.commentarySource === 'llm'
                        ? 'AI'
                        : ball.commentarySource === 'fallback'
                          ? 'Auto'
                          : '…'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#475569]">
                    {ball.commentary ||
                      (ball.isWicket
                        ? `WICKET! ${ball.batterName} dismissed (${ball.dismissal?.text || 'out'}) by ${ball.bowlerName}.`
                        : ball.extraType === 'WIDE'
                          ? `Wide ball from ${ball.bowlerName}, ${ball.extras} extra run.`
                          : ball.extraType === 'NO_BALL'
                            ? `No-ball from ${ball.bowlerName}! Free hit next.`
                            : ball.batterRuns === 6
                              ? `SIX! ${ball.batterName} hits 6 runs off ${ball.bowlerName}.`
                              : ball.batterRuns === 4
                                ? `FOUR! ${ball.batterName} hits 4 runs off ${ball.bowlerName}.`
                                : ball.batterRuns === 0
                                  ? `Dot ball from ${ball.bowlerName} to ${ball.batterName}.`
                                  : `${ball.batterName} takes ${ball.batterRuns} run${ball.batterRuns === 1 ? '' : 's'} off ${ball.bowlerName}.`)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
