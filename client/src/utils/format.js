export function outcomeBadgeClasses(outcome) {
  switch (outcome) {
    case '6':
      return 'bg-[#2563EB] text-white border-[#1D4ED8]';
    case '4':
      return 'bg-[#059669] text-white border-[#047857]';
    case 'W':
      return 'bg-[#DC2626] text-white border-[#B91C1C]';
    case 'WD':
    case 'NB':
      return 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]';
    case '0':
      return 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]';
    default:
      return 'bg-white text-[#0F172A] border-[#CBD5E1]';
  }
}

export function outcomeBadgeDarkClasses(outcome) {
  switch (outcome) {
    case '6':
      return 'bg-[#3B82F6] text-white border-[#60A5FA]/50';
    case '4':
      return 'bg-[#10B981] text-white border-[#34D399]/50';
    case 'W':
      return 'bg-[#EF4444] text-white border-[#F87171]/50';
    case 'WD':
    case 'NB':
      return 'bg-[#F59E0B] text-[#1F1200] border-[#FBBF24]';
    case '0':
      return 'bg-white/10 text-slate-300 border-white/15';
    default:
      return 'bg-white/15 text-white border-white/25';
  }
}

export function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatOverBall(ball) {
  if (!ball) return '';
  const overBase = Math.max(0, (ball.over || 1) - 1);
  return `${overBase}.${ball.ballInOver ?? 0}`;
}

export function shortPlayerName(fullName) {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

/**
 * Simple transparent heuristic win probability estimate for visualization only.
 * Explicitly labeled "Simulated estimate" in the UI — never authoritative match data.
 */
export function estimateWinProbability(match) {
  if (!match) return null;
  if (match.currentInnings === 1) {
    const score = match.score;
    const parProjected =
      score.legalBalls > 0 ? (score.runs / score.legalBalls) * 120 - score.wickets * 5 : 160;
    const raw = Math.round(50 + (parProjected - 160) * 0.45);
    const batPct = Math.min(88, Math.max(12, raw));
    return {
      battingTeam: score.battingTeam,
      battingName: score.battingTeamName,
      battingPct: batPct,
      bowlingTeam: score.bowlingTeam,
      bowlingName: score.bowlingTeamName,
      bowlingPct: 100 - batPct,
    };
  }

  const needed = match.runsNeeded ?? 0;
  const remaining = match.ballsRemaining ?? 0;
  const wktsLeft = 10 - match.score.wickets;
  if (needed <= 0) {
    return {
      battingTeam: match.score.battingTeam,
      battingName: match.score.battingTeamName,
      battingPct: 100,
      bowlingTeam: match.score.bowlingTeam,
      bowlingName: match.score.bowlingTeamName,
      bowlingPct: 0,
    };
  }
  const rrr = remaining > 0 ? (needed * 6) / remaining : 99;
  const scoreFactor = (9.0 - rrr) * 8 + (wktsLeft - 5) * 4;
  const batPct = Math.min(95, Math.max(5, Math.round(50 + scoreFactor)));
  return {
    battingTeam: match.score.battingTeam,
    battingName: match.score.battingTeamName,
    battingPct: batPct,
    bowlingTeam: match.score.bowlingTeam,
    bowlingName: match.score.bowlingTeamName,
    bowlingPct: 100 - batPct,
  };
}
