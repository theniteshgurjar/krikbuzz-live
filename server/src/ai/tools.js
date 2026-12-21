import { z } from 'zod';
import { Ball } from '../models/Ball.js';
import { MatchResult } from '../models/MatchResult.js';
import {
  calcEconomy,
  calcRequiredRunRate,
  calcRunRate,
  calcStrikeRate,
  findTopBowler,
  findTopScorer,
  formatOvers,
  MAX_LEGAL_BALLS,
} from '../simulator/engine.js';
import { getPlayerById, getTeamByCode, PLAYER_MAP } from '../simulator/teams.js';

function getInningsList(match) {
  return [match.innings1, match.innings2].filter(Boolean);
}

function getActiveInnings(match) {
  return match.currentInnings === 1 ? match.innings1 : match.innings2;
}

function findPlayerMatch(queryName, match) {
  const needle = String(queryName || '').trim().toLowerCase();
  if (!needle) return null;

  const activeTeams = new Set([match.teamA, match.teamB]);
  let fallbackMatch = null;

  for (const player of PLAYER_MAP.values()) {
    const full = player.name.toLowerCase();
    const parts = full.split(/\s+/);
    const matches = full === needle || full.includes(needle) || parts.some((p) => p === needle);
    if (!matches) continue;
    if (activeTeams.has(player.teamCode)) return player;
    if (!fallbackMatch) fallbackMatch = player;
  }
  return fallbackMatch;
}

/**
 * 10 allowlisted, read-only cricket data tools.
 * Every tool runs strictly server-side against verified DB/snapshot data
 * pinned to `(match.matchCycle, match.lastSeq)`. No user PII, no arbitrary queries.
 */
export const ALLOWLISTED_TOOLS = Object.freeze({
  getMatchScore: {
    description: 'Returns the current live score, wickets, overs, run rate, target, and team names.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      const inn = getActiveInnings(match);
      const batName = getTeamByCode(inn.battingTeam)?.name || inn.battingTeam;
      const bowlName = getTeamByCode(inn.bowlingTeam)?.name || inn.bowlingTeam;
      const crr = calcRunRate(inn.runs, inn.legalBalls);
      const rrr =
        match.currentInnings === 2
          ? calcRequiredRunRate(match.target, inn.runs, inn.legalBalls)
          : null;
      const data = {
        battingTeam: batName,
        bowlingTeam: bowlName,
        innings: match.currentInnings,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: formatOvers(inn.legalBalls),
        runRate: crr,
        target: match.target,
        requiredRunRate: rrr,
        extras: inn.extras?.total || 0,
      };
      const targetPart =
        match.target != null
          ? ` Target is ${match.target} (RRR ${rrr ?? 'N/A'}).`
          : '';
      return {
        data,
        answer: `${batName} are ${inn.runs}/${inn.wickets} in ${data.overs} overs (Innings ${match.currentInnings}, CRR ${crr}) against ${bowlName}.${targetPart}`,
      };
    },
  },

  getTopScorer: {
    description: 'Returns the highest run scorer in the current match cycle.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      const top = findTopScorer(getInningsList(match));
      if (!top) {
        return {
          data: { topScorer: null },
          answer: 'No batter has scored a run yet in the current match.',
        };
      }
      const sr = calcStrikeRate(top.runs, top.balls);
      return {
        data: { ...top, strikeRate: sr },
        answer: `${top.name} (${top.teamCode}) is the top scorer with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${sr}).`,
      };
    },
  },

  getTopBowler: {
    description: 'Returns the leading wicket taker in the current match cycle.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      const top = findTopBowler(getInningsList(match));
      if (!top) {
        return {
          data: { topBowler: null },
          answer: 'No wickets have been taken yet in the current match.',
        };
      }
      const econ = calcEconomy(top.runs, top.legalBalls);
      return {
        data: { ...top, economy: econ },
        answer: `${top.name} (${top.teamCode}) leads the bowling with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runs} runs in ${top.overs} overs (econ ${econ}).`,
      };
    },
  },

  getPlayerStats: {
    description: 'Returns batting and bowling statistics for a named player in the current match.',
    argsSchema: z.object({ playerName: z.string().trim().min(1).max(60) }).strip(),
    async execute(match, { playerName }) {
      const player = findPlayerMatch(playerName, match);
      if (!player) {
        return {
          data: null,
          refused: true,
          answer: `I cannot find a player matching "${playerName}" in the current match squads.`,
        };
      }
      if (player.teamCode !== match.teamA && player.teamCode !== match.teamB) {
        return {
          data: { player: player.name, playing: false },
          answer: `${player.name} (${player.teamCode}) is not playing in the current fixture (${match.fixtureCode}).`,
        };
      }
      const batInnings = getInningsList(match).find((i) => i.battingTeam === player.teamCode);
      const bowlInnings = getInningsList(match).find((i) => i.bowlingTeam === player.teamCode);
      const bat = batInnings?.battingStats?.[player.playerId];
      const bowl = bowlInnings?.bowlingStats?.[player.playerId];

      const parts = [];
      if (bat) {
        if (bat.status === 'YET_TO_BAT') {
          parts.push('yet to bat');
        } else {
          parts.push(
            `batting: ${bat.runs} runs off ${bat.balls} balls (${bat.fours} fours, ${bat.sixes} sixes, SR ${calcStrikeRate(bat.runs, bat.balls)}, status ${bat.status})`,
          );
        }
      }
      if (bowl) {
        parts.push(
          `bowling: ${bowl.wickets} wicket${bowl.wickets === 1 ? '' : 's'} for ${bowl.runs} runs in ${formatOvers(bowl.legalBalls)} overs (econ ${calcEconomy(bowl.runs, bowl.legalBalls)})`,
        );
      }

      return {
        data: { player: player.name, teamCode: player.teamCode, bat: bat || null, bowl: bowl || null },
        answer: `${player.name} (${player.teamCode}) — ${parts.join('; ') || 'no stats recorded yet'}.`,
      };
    },
  },

  getRecentBalls: {
    description: 'Returns the most recent deliveries in the current match.',
    argsSchema: z.object({ count: z.coerce.number().int().min(1).max(12).default(6) }).strip(),
    async execute(match, { count }) {
      const balls = await Ball.find({
        matchId: match.matchId,
        matchCycle: match.matchCycle,
        seq: { $lte: match.lastSeq },
      })
        .sort({ seq: -1 })
        .limit(count)
        .lean();

      if (balls.length === 0) {
        return {
          data: { balls: [] },
          answer: 'No deliveries have been bowled yet in the current match.',
        };
      }
      const ordered = balls.reverse();
      const summary = ordered.map((b) => b.outcome).join(', ');
      return {
        data: { count: ordered.length, outcomes: ordered.map((b) => b.outcome) },
        answer: `Last ${ordered.length} deliveries (oldest to newest): ${summary}. Latest score is ${ordered[ordered.length - 1].scoreAfter.runs}/${ordered[ordered.length - 1].scoreAfter.wickets}.`,
      };
    },
  },

  getOverSummary: {
    description: 'Returns runs, wickets, and ball-by-ball outcomes for a specific or previous over.',
    argsSchema: z
      .object({
        innings: z.coerce.number().int().min(1).max(2).optional(),
        over: z.coerce.number().int().min(1).max(20).optional(),
      })
      .strip(),
    async execute(match, args) {
      const targetInnings = args.innings || match.currentInnings;
      const defaultOver =
        match.currentOver > 1 ? match.currentOver - 1 : match.currentOver;
      const targetOver = args.over || defaultOver;

      const balls = await Ball.find({
        matchId: match.matchId,
        matchCycle: match.matchCycle,
        innings: targetInnings,
        over: targetOver,
        seq: { $lte: match.lastSeq },
      })
        .sort({ seq: 1 })
        .lean();

      if (balls.length === 0) {
        return {
          data: { innings: targetInnings, over: targetOver, balls: [] },
          answer: `No deliveries are recorded yet for Innings ${targetInnings}, Over ${targetOver}.`,
        };
      }

      const runs = balls.reduce((sum, b) => sum + b.totalRuns, 0);
      const wickets = balls.reduce((sum, b) => sum + (b.isWicket ? 1 : 0), 0);
      const outcomes = balls.map((b) => b.outcome).join(', ');
      return {
        data: { innings: targetInnings, over: targetOver, runs, wickets, outcomes },
        answer: `Innings ${targetInnings}, Over ${targetOver}: ${runs} run${runs === 1 ? '' : 's'}, ${wickets} wicket${wickets === 1 ? '' : 's'} (${outcomes}).`,
      };
    },
  },

  getRequiredRunRate: {
    description: 'Returns target, runs needed, balls remaining, and required run rate during a chase.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      if (match.currentInnings === 1 || match.target == null) {
        return {
          data: { currentInnings: 1, target: null, requiredRunRate: null },
          answer: 'This is the first innings, so there is no target or required run rate yet.',
        };
      }
      const inn = match.innings2;
      const needed = Math.max(0, match.target - inn.runs);
      const remaining = Math.max(0, MAX_LEGAL_BALLS - inn.legalBalls);
      const rrr = calcRequiredRunRate(match.target, inn.runs, inn.legalBalls);
      const batName = getTeamByCode(inn.battingTeam)?.name || inn.battingTeam;
      return {
        data: { target: match.target, runsNeeded: needed, ballsRemaining: remaining, requiredRunRate: rrr },
        answer: `${batName} need ${needed} run${needed === 1 ? '' : 's'} from ${remaining} ball${remaining === 1 ? '' : 's'} to reach target ${match.target} (RRR ${rrr ?? 'N/A'}).`,
      };
    },
  },

  getMatchResult: {
    description: 'Returns the latest completed simulated match result.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      const latest = await MatchResult.findOne({ matchId: match.matchId })
        .sort({ matchCycle: -1 })
        .lean();
      if (!latest) {
        return {
          data: { latestResult: null },
          answer: `No match has finished yet. The current live fixture (${match.fixtureCode}) is in progress.`,
        };
      }
      return {
        data: latest,
        answer: `Last completed match (${latest.fixtureCode}, cycle ${latest.matchCycle}): ${latest.marginText}.`,
      };
    },
  },

  getTeamStats: {
    description: 'Returns total runs, wickets, overs, extras, and run rate for each innings in the current match.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      const parts = [];
      for (const [idx, inn] of getInningsList(match).entries()) {
        const name = getTeamByCode(inn.battingTeam)?.name || inn.battingTeam;
        parts.push(
          `Innings ${idx + 1} (${name}): ${inn.runs}/${inn.wickets} in ${formatOvers(inn.legalBalls)} ov, CRR ${calcRunRate(inn.runs, inn.legalBalls)}, extras ${inn.extras?.total || 0}`,
        );
      }
      return {
        data: { fixtureCode: match.fixtureCode, summary: parts },
        answer: parts.join(' | '),
      };
    },
  },

  getPartnership: {
    description: 'Returns the current unbeaten batting partnership runs and balls.',
    argsSchema: z.object({}).strip(),
    async execute(match) {
      const inn = getActiveInnings(match);
      const balls = await Ball.find({
        matchId: match.matchId,
        matchCycle: match.matchCycle,
        innings: match.currentInnings,
        seq: { $lte: match.lastSeq },
      })
        .sort({ seq: -1 })
        .limit(180)
        .lean();

      let runs = 0;
      let legalBalls = 0;
      for (const b of balls) {
        if (b.isWicket) break;
        runs += b.totalRuns;
        if (b.isLegal) legalBalls += 1;
      }

      const b1 = getPlayerById(inn.strikerId)?.name || inn.strikerId;
      const b2 = getPlayerById(inn.nonStrikerId)?.name || inn.nonStrikerId;
      return {
        data: { batters: [b1, b2], runs, balls: legalBalls },
        answer: `Current partnership between ${b1} and ${b2} is ${runs} run${runs === 1 ? '' : 's'} off ${legalBalls} legal ball${legalBalls === 1 ? '' : 's'}.`,
      };
    },
  },
});

export const TOOL_NAMES = Object.freeze(Object.keys(ALLOWLISTED_TOOLS));
