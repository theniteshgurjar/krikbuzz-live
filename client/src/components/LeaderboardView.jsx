import { Trophy } from 'lucide-react';

export default function LeaderboardView({ leaderboard = [], user }) {
  const myEntry = user ? leaderboard.find((r) => r.userId === user.id) : null;

  return (
    <div className="space-y-4">
      {myEntry && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3 text-xs tabular-nums">
          <div className="font-semibold text-[#0F172A]">
            Your rank <span className="ml-1 font-display text-xl font-extrabold text-[#0D9488]">#{myEntry.rank}</span>
          </div>
          <div className="flex gap-3 text-[#334155]">
            <span><strong>{myEntry.totalPoints}</strong> pts</span>
            <span><strong>{myEntry.correctPredictions}</strong>/{myEntry.totalPredictions}</span>
            <span><strong>{myEntry.accuracy}%</strong></span>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#0F172A]">
            <Trophy className="h-4 w-4 text-[#D97706]" />
            Leaderboard
          </h3>
          <span className="text-[11px] text-[#64748B]">Settled virtual points</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            No settled predictions yet. Predict an over to take #1!
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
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
                  <tr key={row.userId} className={isMe ? 'bg-[#F0FDFA]' : ''}>
                    <td className="px-3 py-2.5 font-bold text-[#475569] sm:px-4">
                      {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`}
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-[#0F172A]">
                      {row.userName}
                      {isMe && (
                        <span className="ml-1.5 rounded bg-[#0D9488]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#0F766E]">
                          YOU
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold text-[#0D9488]">
                      {row.totalPoints}
                    </td>
                    <td className="hidden px-2 py-2.5 text-right text-[#475569] sm:table-cell">
                      {row.totalPredictions}
                    </td>
                    <td className="hidden px-2 py-2.5 text-right text-[#475569] sm:table-cell">
                      {row.correctPredictions}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#64748B] sm:px-4">{row.accuracy}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
