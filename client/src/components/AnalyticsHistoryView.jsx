import { BarChart3, History, Trophy } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function AnalyticsHistoryView({ match, balls, history = [] }) {
  // Aggregate recent cycle balls into over-by-over run totals for the chart.
  const overBuckets = new Map();
  for (const b of balls) {
    if (match && b.matchCycle !== match.matchCycle) continue;
    const key = `I${b.innings} O${b.over}`;
    const prev = overBuckets.get(key) || { label: key, runs: 0, wickets: 0, innings: b.innings, over: b.over };
    prev.runs += b.totalRuns;
    if (b.isWicket) prev.wickets += 1;
    overBuckets.set(key, prev);
  }
  const chartData = Array.from(overBuckets.values()).sort(
    (a, b) => a.innings - b.innings || a.over - b.over,
  );

  return (
    <div className="space-y-4">
      {/* Over-by-over chart */}
      <div className="rounded-2xl border border-[#26334D] bg-[#121A2A] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white uppercase">
            <BarChart3 className="h-4 w-4 text-[#B8FF4F]" />
            Over-by-Over Runs
          </h3>
          <span className="text-[11px] text-[#94A3B8]">Current live cycle #{match?.matchCycle ?? '—'}</span>
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#64748B]">
            Chart populates automatically as overs are bowled.
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B101B',
                    border: '1px solid #26334D',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="runs" fill="#B8FF4F" radius={[6, 6, 0, 0]} name="Runs" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Match History */}
      <div className="rounded-2xl border border-[#26334D] bg-[#121A2A] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white uppercase">
            <History className="h-4 w-4 text-[#38BDF8]" />
            Completed Simulated Fixtures
          </h3>
          <span className="text-[11px] text-[#94A3B8]">{history.length} archived</span>
        </div>

        {history.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#64748B]">
            No completed fixtures yet. Results archive automatically as matches finish (~10 min each).
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {history.map((r) => (
              <article
                key={r.matchCycle}
                className="rounded-xl border border-[#26334D] bg-[#0B101B] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">
                    Cycle #{r.matchCycle} · {r.fixtureCode}
                  </span>
                  <span className="rounded-full bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-medium text-[#7DD3FC]">
                    Simulated
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-[#CBD5E1] tabular-nums">
                  <p>
                    {r.innings1.battingTeam}: <strong>{r.innings1.runs}/{r.innings1.wickets}</strong> ({r.innings1.overs})
                  </p>
                  <p>
                    {r.innings2.battingTeam}: <strong>{r.innings2.runs}/{r.innings2.wickets}</strong> ({r.innings2.overs})
                  </p>
                </div>
                <p className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#86EFAC]">
                  <Trophy className="h-3.5 w-3.5" />
                  {r.marginText}
                </p>
                {r.aiHighlights?.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-[#26334D]/70 pt-2 text-[11px] text-[#94A3B8]">
                    {r.aiHighlights.map((h, i) => (
                      <li key={i}>• {h}</li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
