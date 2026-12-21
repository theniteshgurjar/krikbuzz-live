import { z } from 'zod';
import { formatOvers } from '../simulator/engine.js';
import { getPlayerById, getTeamByCode } from '../simulator/teams.js';

const summaryOutputSchema = z.object({
  highlights: z.array(z.string().trim().min(8).max(180)).length(3),
});

export function extractInningsFacts(inningsState, inningsBalls, inningsNumber) {
  const battingTeam = getTeamByCode(inningsState.battingTeam)?.name || inningsState.battingTeam;
  const bowlingTeam = getTeamByCode(inningsState.bowlingTeam)?.name || inningsState.bowlingTeam;

  let topScorer = null;
  for (const [id, s] of Object.entries(inningsState.battingStats || {})) {
    if (!topScorer || s.runs > topScorer.runs || (s.runs === topScorer.runs && s.balls < topScorer.balls)) {
      topScorer = {
        name: getPlayerById(id)?.name || id,
        runs: s.runs,
        balls: s.balls,
        fours: s.fours,
        sixes: s.sixes,
      };
    }
  }

  let topBowler = null;
  for (const [id, s] of Object.entries(inningsState.bowlingStats || {})) {
    if (!topBowler || s.wickets > topBowler.wickets || (s.wickets === topBowler.wickets && s.runs < topBowler.runs)) {
      topBowler = {
        name: getPlayerById(id)?.name || id,
        wickets: s.wickets,
        runs: s.runs,
        overs: formatOvers(s.legalBalls),
      };
    }
  }

  const overTotals = new Map();
  for (const b of inningsBalls) {
    overTotals.set(b.over, (overTotals.get(b.over) || 0) + b.totalRuns);
  }
  let bestOver = null;
  for (const [over, runs] of overTotals.entries()) {
    if (!bestOver || runs > bestOver.runs) {
      bestOver = { over, runs };
    }
  }

  return {
    innings: inningsNumber,
    battingTeam,
    bowlingTeam,
    runs: inningsState.runs,
    wickets: inningsState.wickets,
    overs: formatOvers(inningsState.legalBalls),
    extras: inningsState.extras?.total || 0,
    topScorer,
    topBowler,
    bestOver,
  };
}

export function buildFallbackHighlights(facts) {
  const h1 = `${facts.battingTeam} finished Innings ${facts.innings} at ${facts.runs}/${facts.wickets} in ${facts.overs} overs (extras: ${facts.extras}).`;
  const h2 = facts.topScorer
    ? `${facts.topScorer.name} top-scored with ${facts.topScorer.runs} runs off ${facts.topScorer.balls} balls (${facts.topScorer.fours} fours, ${facts.topScorer.sixes} sixes).`
    : `No batter recorded runs for ${facts.battingTeam}.`;
  const h3 =
    facts.topBowler && facts.topBowler.wickets > 0
      ? `${facts.topBowler.name} led ${facts.bowlingTeam} with ${facts.topBowler.wickets} wicket${facts.topBowler.wickets === 1 ? '' : 's'} for ${facts.topBowler.runs} runs (${facts.topBowler.overs} ov).`
      : facts.bestOver
        ? `Most productive over was over ${facts.bestOver.over} with ${facts.bestOver.runs} runs.`
        : `${facts.bowlingTeam} completed the innings with ${facts.wickets} wickets.`;
  return [h1, h2, h3];
}

export async function generateInningsHighlights(facts, aiProvider) {
  if (!aiProvider?.isEnabled) {
    return { highlights: buildFallbackHighlights(facts), source: 'fallback' };
  }

  try {
    const system = [
      'Generate EXACTLY 3 grounded cricket innings highlights using ONLY the supplied JSON facts.',
      'Do NOT invent any shot direction, weather, crowd reaction, or missing statistic.',
      'Return strictly JSON: {"highlights":["h1","h2","h3"]}',
    ].join('\n');

    const { json } = await aiProvider.generateJSON({
      system,
      user: JSON.stringify(facts),
      maxTokens: 320,
    });

    const parsed = summaryOutputSchema.safeParse(json);
    if (!parsed.success) {
      return { highlights: buildFallbackHighlights(facts), source: 'fallback' };
    }
    return { highlights: parsed.data.highlights, source: 'llm' };
  } catch {
    return { highlights: buildFallbackHighlights(facts), source: 'fallback' };
  }
}
