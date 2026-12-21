import { Trophy } from 'lucide-react';

export default function LeaderboardView({ leaderboard = [], user }) {
  const myEntry = user ? leaderboard.find((r) => r.userId === user.id) : null;

  return (
    <div className="space-y-4">
      {myEntry && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B8FF4F]/40 bg-[#B8FF4F]/10 px-4 py-3 text-xs tabular-nums">
          <div className="font-semibold text-white">
            Your Rank: <span className="font-display text-2xl font-extrabold text-[#B8FF4F]">#{myEntry.rank}</span>
          </div>
          <div className="flex gap-4 text-[#E2E8F0]">
            <span><strong>{myEntry.totalPoints}</strong> pts</span>
            <span><strong>{myEntry.correctPredictions}</strong>/{myEntry.totalPredictions} exact</span>
            <span><strong>{myEntry.accuracy}%</strong> acc</span>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#26334D] bg-[#121A2A]">
        <div className="flex items-center justify-between border-b border-[#26334D] bg-[#162135] px-4 py-3">
          <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white uppercase">
            <Trophy className="h-4 w-4 text-[#FCD34D]" />
            Live Prediction Leaderboard
          </h3>
          <span className="text-[11px] text-[#94A3B8]">Derived from settled overs</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            No settled predictions yet. Predict the next over to claim #1!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="border-b border-[#26334D]/80 text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-2 py-2.5">Fan</th>
                  <th className="px-2 py-2.5 text-right">Points</th>
                  <th className="px-2 py-2.5 text-right">Preds</th>
                  <th className="px-2 py-2.5 text-right">Exact</th>
                  <th className="px-4 py-2.5 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26334D]/50 tabular-nums">
                {leaderboard.map((row) => {
                  const isMe = user && row.userId === user.id;
                  return (
                    <tr key={row.userId} className={isMe ? 'bg-[#B8FF4F]/8' : ''}>
                      <td className="px-4 py-2.5 font-display text-base font-bold text-[#FCD34D]">
                        #{row.rank}
                      </td>
                      <td className="px-2 py-2.5 font-semibold text-white">
                        {row.userName}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-[#B8FF4F]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#B8FF4F]">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right font-bold text-[#B8FF4F]">
                        {row.totalPoints}
                      </td>
                      <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{row.totalPredictions}</td>
                      <td className="px-2 py-2.5 text-right text-[#CBD5E1]">{row.correctPredictions}</td>
                      <td className="px-4 py-2.5 text-right text-[#94A3B8]">{row.accuracy}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
