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
  const overBuckets = new Map();
  for (const b of balls) {
    if (match && b.matchCycle !== match.matchCycle) continue;
    const key = `I${b.innings} O${b.over}`;
    const prev = overBuckets.get(key) || { label: key, runs: 0, innings: b.innings, over: b.over };
    prev.runs += b.totalRuns;
    overBuckets.set(key, prev);
  }
  const chartData = Array.from(overBuckets.values()).sort(
    (a, b) => a.innings - b.innings || a.over - b.over,
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#0F172A]">
            <BarChart3 className="h-4 w-4 text-[#0D9488]" />
            Over-by-over runs
          </h3>
          <span className="text-[11px] text-[#64748B]">Cycle #{match?.matchCycle ?? '—'}</span>
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#64748B]">
            Chart updates live as overs are bowled.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1F2E',
                    border: 'none',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#FFFFFF',
                  }}
                />
                <Bar dataKey="runs" fill="#0D9488" radius={[6, 6, 0, 0]} name="Runs" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#0F172A]">
            <History className="h-4 w-4 text-[#2563EB]" />
            Completed matches
          </h3>
          <span className="text-[11px] text-[#64748B]">{history.length} archived</span>
        </div>

        {history.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#64748B]">
            Completed fixtures appear here automatically (~10 min per match).
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {history.map((r) => (
              <article
                key={r.matchCycle}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A]">
                    Cycle #{r.matchCycle} · {r.fixtureCode}
                  </span>
                  <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-medium text-[#1D4ED8]">
                    Simulated
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-[#334155] tabular-nums">
                  <p>
                    {r.innings1.battingTeam}: <strong>{r.innings1.runs}/{r.innings1.wickets}</strong> ({r.innings1.overs})
                  </p>
                  <p>
                    {r.innings2.battingTeam}: <strong>{r.innings2.runs}/{r.innings2.wickets}</strong> ({r.innings2.overs})
                  </p>
                </div>
                <p className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#059669]">
                  <Trophy className="h-3.5 w-3.5" />
                  {r.marginText}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
