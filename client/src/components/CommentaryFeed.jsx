import { Sparkles } from 'lucide-react';
import { formatOverBall, outcomeBadgeClasses } from '../utils/format.js';

export default function CommentaryFeed({ balls, summaries = [], limit = 40 }) {
  const ordered = [...balls].reverse().slice(0, limit);

  return (
    <div className="space-y-4">
      {/* G2: Innings Summary Highlights */}
      {summaries.length > 0 && (
        <div className="space-y-3">
          {[...summaries].reverse().map((sum, idx) => (
            <div
              key={`${sum.matchCycle}-${sum.innings}-${idx}`}
              className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A]">
                  <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                  Innings {sum.innings} Summary · {sum.battingTeam} {sum.runs}/{sum.wickets} ({sum.overs})
                </h3>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8] border border-[#BFDBFE]">
                  {sum.source === 'llm' ? 'AI Summary' : 'Verified Summary'}
                </span>
              </div>
              <ul className="space-y-1 text-xs text-[#1E40AF]">
                {sum.highlights.map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563EB]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Ball-by-ball commentary */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            Ball-by-ball commentary
          </h3>
          <span className="text-[11px] text-[#64748B]">Live grounded feed</span>
        </div>

        {ordered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Waiting for deliveries to stream in…
          </div>
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {ordered.map((ball) => (
              <li key={ball.seq} className="flex gap-3 px-4 py-3">
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${outcomeBadgeClasses(
                      ball.outcome,
                    )}`}
                  >
                    {ball.outcome === '0' ? '•' : ball.outcome}
                  </span>
                  <span className="text-[10px] font-medium text-[#64748B] tabular-nums">
                    {formatOverBall(ball)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      {ball.bowlerName} to {ball.batterName}
                      <span className="ml-1.5 font-normal text-[#64748B] tabular-nums">
                        · {ball.scoreAfter.runs}/{ball.scoreAfter.wickets}
                      </span>
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        ball.commentarySource === 'llm'
                          ? 'bg-[#CCFBF1] text-[#0F766E]'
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
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    {ball.commentary ||
                      `${ball.outcome === 'W' ? 'WICKET!' : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`} — commentary updating…`}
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
