import { useState } from 'react';

export default function ScorecardView({ match }) {
  const inningsList = match?.innings || [];
  const [selectedIdx, setSelectedIdx] = useState(inningsList.length > 1 ? 1 : 0);
  const safeIdx = Math.min(selectedIdx, Math.max(0, inningsList.length - 1));
  const inn = inningsList[safeIdx];

  if (!inn) {
    return (
      <div className="rounded-2xl border border-[#26334D] bg-[#121A2A] p-8 text-center text-sm text-[#94A3B8]">
        Scorecard will appear once the match starts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Innings tabs */}
      <div className="flex flex-wrap gap-2">
        {inningsList.map((entry, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition tabular-nums ${
              safeIdx === idx
                ? 'border-[#B8FF4F]/50 bg-[#B8FF4F]/15 text-[#B8FF4F]'
                : 'border-[#26334D] bg-[#121A2A] text-[#CBD5E1] hover:bg-[#1A253A]'
            }`}
          >
            Innings {idx + 1}: {entry.battingTeam.shortName} {entry.runs}/{entry.wickets} ({entry.overs})
          </button>
        ))}
      </div>

      {/* Batting table */}
      <div className="overflow-hidden rounded-2xl border border-[#26334D] bg-[#121A2A]">
        <div className="flex items-center justify-between border-b border-[#26334D] bg-[#162135] px-4 py-3">
          <h3 className="font-display text-xl font-bold tracking-wide text-white uppercase">
            {inn.battingTeam.name} Batting
          </h3>
          <span className="text-xs font-semibold text-[#B8FF4F] tabular-nums">
            {inn.runs}/{inn.wickets} ({inn.overs} ov · CRR {inn.runRate.toFixed(2)})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead className="border-b border-[#26334D]/80 text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
              <tr>
                <th className="px-4 py-2.5">Batter</th>
                <th className="px-2 py-2.5">Status</th>
                <th className="px-2 py-2.5 text-right">R</th>
                <th className="px-2 py-2.5 text-right">B</th>
                <th className="px-2 py-2.5 text-right">4s</th>
                <th className="px-2 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26334D]/50 tabular-nums">
              {inn.batting.map((b) => {
                const isActive = b.status === 'BATTING';
                return (
                  <tr
                    key={b.playerId}
                    className={
                      isActive
                        ? 'bg-[#B8FF4F]/5'
                        : b.status === 'YET_TO_BAT'
                          ? 'text-[#64748B]'
                          : ''
                    }
                  >
                    <td className="px-4 py-2.5 font-medium text-white">
                      <span className={b.status === 'YET_TO_BAT' ? 'text-[#64748B]' : ''}>
                        {b.name}
                      </span>
                      {b.isStriker && (
                        <span className="ml-1 font-bold text-[#B8FF4F]" title="On strike">*</span>
                      )}
                      {b.isNonStriker && (
                        <span className="ml-1.5 rounded bg-[#22C55E]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#86EFAC]">
                          non-striker
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-[#94A3B8]">
                      {b.status === 'BATTING' && (
                        <span className="font-medium text-[#B8FF4F]">not out</span>
                      )}
                      {b.status === 'OUT' && (b.dismissalText || 'out')}
                      {b.status === 'YET_TO_BAT' && 'yet to bat'}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold text-white">{b.runs}</td>
                    <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{b.balls}</td>
                    <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{b.fours}</td>
                    <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right text-[#94A3B8]">{b.strikeRate.toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#26334D] bg-[#0F1726] px-4 py-2.5 text-xs text-[#CBD5E1] tabular-nums">
          <span>
            Extras: <strong className="text-white">{inn.extras?.total ?? 0}</strong>{' '}
            <span className="text-[#94A3B8]">(wd {inn.extras?.wides ?? 0}, nb {inn.extras?.noBalls ?? 0})</span>
          </span>
          <span>
            Total: <strong className="text-[#B8FF4F]">{inn.runs}/{inn.wickets}</strong> ({inn.overs} ov)
          </span>
        </div>
      </div>

      {/* Bowling table */}
      <div className="overflow-hidden rounded-2xl border border-[#26334D] bg-[#121A2A]">
        <div className="border-b border-[#26334D] bg-[#162135] px-4 py-3">
          <h3 className="font-display text-xl font-bold tracking-wide text-white uppercase">
            {inn.bowlingTeam.name} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-left text-xs">
            <thead className="border-b border-[#26334D]/80 text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
              <tr>
                <th className="px-4 py-2.5">Bowler</th>
                <th className="px-2 py-2.5 text-right">O</th>
                <th className="px-2 py-2.5 text-right">R</th>
                <th className="px-2 py-2.5 text-right">W</th>
                <th className="px-2 py-2.5 text-right">Dots</th>
                <th className="px-2 py-2.5 text-right">WD</th>
                <th className="px-2 py-2.5 text-right">NB</th>
                <th className="px-4 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26334D]/50 tabular-nums">
              {inn.bowling.map((bw) => (
                <tr key={bw.playerId} className={bw.isCurrentBowler ? 'bg-[#38BDF8]/5' : ''}>
                  <td className="px-4 py-2.5 font-medium text-white">
                    {bw.name}
                    {bw.isCurrentBowler && (
                      <span className="ml-1.5 rounded bg-[#38BDF8]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#7DD3FC]">
                        bowling
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{bw.overs}</td>
                  <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{bw.runs}</td>
                  <td className="px-2 py-2.5 text-right font-bold text-[#38BDF8]">{bw.wickets}</td>
                  <td className="px-2 py-2.5 text-right text-[#94A3B8]">{bw.dots}</td>
                  <td className="px-2 py-2.5 text-right text-[#94A3B8]">{bw.wides}</td>
                  <td className="px-2 py-2.5 text-right text-[#94A3B8]">{bw.noBalls}</td>
                  <td className="px-4 py-2.5 text-right text-[#94A3B8]">{bw.economy.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of wickets */}
      {inn.fallOfWickets?.length > 0 && (
        <div className="rounded-2xl border border-[#26334D] bg-[#121A2A] p-4">
          <h4 className="mb-2.5 text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
            Fall of Wickets
          </h4>
          <div className="flex flex-wrap gap-2 text-xs tabular-nums">
            {inn.fallOfWickets.map((f) => (
              <span
                key={f.wicket}
                className="rounded-lg border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-2.5 py-1 text-[#FECDD3]"
              >
                {f.runs}-{f.wicket} <span className="text-[#FDA4AF]/80">({f.batterName}, {f.overs})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
