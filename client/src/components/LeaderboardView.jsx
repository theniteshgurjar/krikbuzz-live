import { Trophy } from 'lucide-react';

export default function LeaderboardView({ leaderboard = [], user }) {
  const myEntry = user ? leaderboard.find((r) => r.userId === user.id) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-hidden">
      {myEntry && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2 text-xs tabular-nums">
          <div className="font-semibold text-[#0F172A]">
            Your rank <span className="ml-1 font-display text-lg font-extrabold text-[#059669]">#{myEntry.rank}</span>
          </div>
          <div className="flex gap-3 text-[#334155]">
            <span><strong>{myEntry.totalPoints}</strong> pts</span>
            <span><strong>{myEntry.accuracy}%</strong></span>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="flex shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
          <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#0F172A]">
            <Trophy className="h-4 w-4 text-[#D97706]" />
            Leaderboard
          </h3>
          <span className="text-[11px] text-[#64748B]">Settled virtual pts</span>
        </div>

        <div className="app-scroll flex-1 min-h-0 overflow-y-auto">
          {leaderboard.length === 0 ? (
            <div className="flex h-full items-center justify-center p-8 text-center text-xs text-[#64748B]">
              No settled predictions yet. Predict an over to take #1!
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-[#E2E8F0] bg-white text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                <tr>
                  <th className="px-3 py-2 sm:px-4">#</th>
                  <th className="px-2 py-2">Fan</th>
                  <th className="px-2 py-2 text-right">Pts</th>
                  <th className="hidden px-2 py-2 text-right sm:table-cell">Preds</th>
                  <th className="hidden px-2 py-2 text-right sm:table-cell">Exact</th>
                  <th className="px-3 py-2 text-right sm:px-4">Acc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] tabular-nums">
                {leaderboard.map((row) => {
                  const isMe = user && row.userId === user.id;
                  return (
                    <tr key={row.userId} className={isMe ? 'bg-[#ECFDF5]/70' : ''}>
                      <td className="px-3 py-2.5 sm:px-4">
                        {row.rank <= 3 ? (
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                              row.rank === 1
                                ? 'bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#F59E0B]/50'
                                : row.rank === 2
                                  ? 'bg-[#E2E8F0] text-[#334155] ring-1 ring-[#94A3B8]/50'
                                  : 'bg-[#FFEDD5] text-[#9A3412] ring-1 ring-[#FB923C]/50'
                            }`}
                          >
                            {row.rank}
                          </span>
                        ) : (
                          <span className="pl-1 font-bold text-[#64748B]">#{row.rank}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 font-semibold text-[#0F172A]">
                        {row.userName}
                        {isMe && <span className="ml-1.5 rounded bg-[#059669]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#047857]">YOU</span>}
                      </td>
                      <td className="px-2 py-2.5 text-right font-bold text-[#059669]">{row.totalPoints}</td>
                      <td className="hidden px-2 py-2.5 text-right text-[#475569] sm:table-cell">{row.totalPredictions}</td>
                      <td className="hidden px-2 py-2.5 text-right text-[#475569] sm:table-cell">{row.correctPredictions}</td>
                      <td className="px-3 py-2.5 text-right text-[#64748B] sm:px-4">{row.accuracy}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
