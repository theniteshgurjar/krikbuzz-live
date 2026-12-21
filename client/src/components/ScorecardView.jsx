import { useState } from 'react';
import { shortPlayerName } from '../utils/format.js';

export default function ScorecardView({ match }) {
  const inningsList = match?.innings || [];
  const [selectedIdx, setSelectedIdx] = useState(inningsList.length > 1 ? 1 : 0);
  const safeIdx = Math.min(selectedIdx, Math.max(0, inningsList.length - 1));
  const inn = inningsList[safeIdx];

  if (!inn) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        Scorecard will appear once the match starts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Innings tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {inningsList.map((entry, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition tabular-nums ${
              safeIdx === idx
                ? 'border-[#0E1F2E] bg-[#0E1F2E] text-white'
                : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
            }`}
          >
            {entry.battingTeam.shortName} {entry.runs}/{entry.wickets} ({entry.overs})
          </button>
        ))}
      </div>

      {/* Batting table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            {inn.battingTeam.name} Batting
          </h3>
          <span className="text-xs font-semibold text-[#0D9488] tabular-nums">
            {inn.runs}/{inn.wickets} ({inn.overs})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
              <tr>
                <th className="px-3 py-2 sm:px-4">Batter</th>
                <th className="px-1.5 py-2 text-right">R</th>
                <th className="px-1.5 py-2 text-right">B</th>
                <th className="hidden px-1.5 py-2 text-right sm:table-cell">4s</th>
                <th className="hidden px-1.5 py-2 text-right sm:table-cell">6s</th>
                <th className="px-3 py-2 text-right sm:px-4">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {inn.batting.map((b) => {
                const isActive = b.status === 'BATTING';
                return (
                  <tr
                    key={b.playerId}
                    className={
                      isActive
                        ? 'bg-[#F0FDFA]'
                        : b.status === 'YET_TO_BAT'
                          ? 'text-[#94A3B8]'
                          : ''
                    }
                  >
                    <td className="px-3 py-2.5 sm:px-4">
                      <div className="font-semibold text-[#0F172A]">
                        <span className={b.status === 'YET_TO_BAT' ? 'font-normal text-[#94A3B8]' : ''}>
                          <span className="sm:hidden">{shortPlayerName(b.name)}</span>
                          <span className="hidden sm:inline">{b.name}</span>
                        </span>
                        {b.isStriker && <span className="ml-1 font-bold text-[#0D9488]">*</span>}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#64748B]">
                        {b.status === 'BATTING' && (
                          <span className="font-medium text-[#0D9488]">not out</span>
                        )}
                        {b.status === 'OUT' && (b.dismissalText || 'out')}
                        {b.status === 'YET_TO_BAT' && 'yet to bat'}
                      </div>
                    </td>
                    <td className="px-1.5 py-2.5 text-right font-bold text-[#0F172A]">{b.runs}</td>
                    <td className="px-1.5 py-2.5 text-right text-[#475569]">{b.balls}</td>
                    <td className="hidden px-1.5 py-2.5 text-right text-[#475569] sm:table-cell">{b.fours}</td>
                    <td className="hidden px-1.5 py-2.5 text-right text-[#475569] sm:table-cell">{b.sixes}</td>
                    <td className="px-3 py-2.5 text-right text-[#64748B] sm:px-4">{b.strikeRate.toFixed(0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#475569] tabular-nums">
          <span>
            Extras: <strong className="text-[#0F172A]">{inn.extras?.total ?? 0}</strong>{' '}
            <span className="text-[#64748B]">(wd {inn.extras?.wides ?? 0}, nb {inn.extras?.noBalls ?? 0})</span>
          </span>
          <span>
            Total: <strong className="text-[#0F172A]">{inn.runs}/{inn.wickets}</strong> ({inn.overs} ov · CRR {inn.runRate.toFixed(2)})
          </span>
        </div>
      </div>

      {/* Bowling table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <h3 className="font-display text-sm font-bold text-[#0F172A]">
            {inn.bowlingTeam.name} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
              <tr>
                <th className="px-3 py-2 sm:px-4">Bowler</th>
                <th className="px-1.5 py-2 text-right">O</th>
                <th className="px-1.5 py-2 text-right">R</th>
                <th className="px-1.5 py-2 text-right">W</th>
                <th className="hidden px-1.5 py-2 text-right sm:table-cell">Dots</th>
                <th className="px-3 py-2 text-right sm:px-4">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
              {inn.bowling.map((bw) => (
                <tr key={bw.playerId} className={bw.isCurrentBowler ? 'bg-[#EFF6FF]' : ''}>
                  <td className="px-3 py-2.5 font-medium text-[#0F172A] sm:px-4">
                    <span className="sm:hidden">{shortPlayerName(bw.name)}</span>
                    <span className="hidden sm:inline">{bw.name}</span>
                    {bw.isCurrentBowler && (
                      <span className="ml-1.5 rounded bg-[#2563EB]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#2563EB]">
                        •
                      </span>
                    )}
                  </td>
                  <td className="px-1.5 py-2.5 text-right text-[#475569]">{bw.overs}</td>
                  <td className="px-1.5 py-2.5 text-right text-[#475569]">{bw.runs}</td>
                  <td className="px-1.5 py-2.5 text-right font-bold text-[#0F172A]">{bw.wickets}</td>
                  <td className="hidden px-1.5 py-2.5 text-right text-[#64748B] sm:table-cell">{bw.dots}</td>
                  <td className="px-3 py-2.5 text-right text-[#64748B] sm:px-4">{bw.economy.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of wickets */}
      {inn.fallOfWickets?.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <h4 className="mb-2.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
            Fall of wickets
          </h4>
          <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
            {inn.fallOfWickets.map((f) => (
              <span
                key={f.wicket}
                className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-[#991B1B]"
              >
                <strong>{f.runs}-{f.wicket}</strong>{' '}
                <span className="text-[#B91C1C]">({shortPlayerName(f.batterName)}, {f.overs})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
