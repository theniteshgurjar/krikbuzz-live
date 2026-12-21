export function outcomeBadgeClasses(outcome) {
  switch (outcome) {
    case '6':
      return 'bg-[#38BDF8] text-[#061321] border-[#38BDF8]';
    case '4':
      return 'bg-[#22C55E] text-[#051F0E] border-[#22C55E]';
    case 'W':
      return 'bg-[#F43F5E] text-white border-[#F43F5E]';
    case 'WD':
    case 'NB':
      return 'bg-[#F59E0B] text-[#1C1202] border-[#F59E0B]';
    case '0':
      return 'bg-[#1A253A] text-[#94A3B8] border-[#2D3E5E]';
    default:
      return 'bg-[#1E2E4A] text-[#E2E8F0] border-[#334A73]';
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
