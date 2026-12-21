import { Sparkles, FileText, Radio } from 'lucide-react';
import { formatOverBall, outcomeBadgeClasses } from '../utils/format.js';

export default function CommentaryFeed({ balls, summaries = [], limit = 40 }) {
  const ordered = [...balls].reverse().slice(0, limit);

  return (
    <div className="space-y-4">
      {/* G2: AI Innings Summary Highlights */}
      {summaries.length > 0 && (
        <div className="space-y-3">
          {[...summaries].reverse().map((sum, idx) => (
            <div
              key={`${sum.matchCycle}-${sum.innings}-${idx}`}
              className="rounded-2xl border border-[#38BDF8]/30 bg-gradient-to-br from-[#102038] to-[#121A2A] p-4"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#7DD3FC] uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  Innings {sum.innings} Summary · {sum.battingTeam} {sum.runs}/{sum.wickets} ({sum.overs})
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    sum.source === 'llm'
                      ? 'bg-[#B8FF4F]/20 text-[#B8FF4F]'
                      : 'bg-[#1A253A] text-[#94A3B8]'
                  }`}
                >
                  {sum.source === 'llm' ? 'AI Summary' : 'Verified Template'}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#E2E8F0]">
                {sum.highlights.map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Ball-by-ball commentary */}
      <div className="rounded-2xl border border-[#26334D] bg-[#121A2A]">
        <div className="flex items-center justify-between border-b border-[#26334D] px-4 py-3">
          <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white uppercase">
            <Radio className="h-4 w-4 text-[#B8FF4F]" />
            Ball-by-Ball Commentary
          </h3>
          <span className="text-[11px] text-[#94A3B8]">Grounded in stored delivery events</span>
        </div>

        {ordered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            Waiting for deliveries to stream in...
          </div>
        ) : (
          <ul className="divide-y divide-[#26334D]/60">
            {ordered.map((ball) => (
              <li key={ball.seq} className="flex gap-3 px-4 py-3 transition hover:bg-[#162135]/60">
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-extrabold tabular-nums ${outcomeBadgeClasses(
                      ball.outcome,
                    )}`}
                  >
                    {ball.outcome === '0' ? '•' : ball.outcome}
                  </span>
                  <span className="text-[10px] font-medium text-[#94A3B8] tabular-nums">
                    {formatOverBall(ball)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">
                      {ball.bowlerName} to {ball.batterName}
                      <span className="ml-2 font-normal text-[#94A3B8] tabular-nums">
                        {ball.scoreAfter.runs}/{ball.scoreAfter.wickets}
                      </span>
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        ball.commentarySource === 'llm'
                          ? 'bg-[#B8FF4F]/15 text-[#B8FF4F]'
                          : ball.commentarySource === 'fallback'
                            ? 'bg-[#1A253A] text-[#94A3B8]'
                            : 'bg-[#1A253A] text-[#64748B]'
                      }`}
                    >
                      {ball.commentarySource === 'llm' ? (
                        <Sparkles className="h-2.5 w-2.5" />
                      ) : (
                        <FileText className="h-2.5 w-2.5" />
                      )}
                      {ball.commentarySource === 'llm'
                        ? 'AI'
                        : ball.commentarySource === 'fallback'
                          ? 'Fallback'
                          : 'Pending'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                    {ball.commentary ||
                      `${ball.outcome === 'W' ? 'WICKET!' : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`} — commentary generating asynchronously...`}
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
