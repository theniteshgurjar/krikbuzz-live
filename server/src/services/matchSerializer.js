import {
  calcEconomy,
  calcRequiredRunRate,
  calcRunRate,
  calcStrikeRate,
  formatOvers,
  MAX_LEGAL_BALLS,
} from '../simulator/engine.js';
import { getPlayerById, getTeamByCode } from '../simulator/teams.js';

function formatDismissal(dismissal) {
  if (!dismissal) return null;
  const bowler = dismissal.bowlerId ? getPlayerById(dismissal.bowlerId)?.name : null;
  if (dismissal.type === 'run_out') return 'run out';
  if (dismissal.type === 'bowled') return `b ${bowler || ''}`.trim();
  if (dismissal.type === 'lbw') return `lbw b ${bowler || ''}`.trim();
  if (dismissal.type === 'caught') return `c & b ${bowler || ''}`.trim();
  if (dismissal.type === 'stumped') return `st b ${bowler || ''}`.trim();
  return dismissal.type;
}

export function serializeBall(ballDoc) {
  const b = typeof ballDoc.toObject === 'function' ? ballDoc.toObject() : ballDoc;
  const batter = getPlayerById(b.batterId);
  const nonStriker = getPlayerById(b.nonStrikerId);
  const bowler = getPlayerById(b.bowlerId);

  return {
    type: 'ball',
    matchId: b.matchId,
    seq: b.seq,
    matchCycle: b.matchCycle,
    innings: b.innings,
    over: b.over,
    ballInOver: b.ballInOver,
    isLegal: b.isLegal,
    outcome: b.outcome,
    batterRuns: b.batterRuns,
    extras: b.extras,
    extraType: b.extraType,
    totalRuns: b.totalRuns,
    isWicket: b.isWicket,
    isFreeHit: b.isFreeHit,
    freeHitSaved: Boolean(b.freeHitSaved),
    batterId: b.batterId,
    batterName: batter?.name || b.batterId,
    nonStrikerId: b.nonStrikerId,
    nonStrikerName: nonStriker?.name || b.nonStrikerId,
    bowlerId: b.bowlerId,
    bowlerName: bowler?.name || b.bowlerId,
    dismissal: b.dismissal
      ? {
          ...b.dismissal,
          text: formatDismissal(b.dismissal),
        }
      : null,
    scoreAfter: b.scoreAfter,
    commentary: b.commentary ?? null,
    commentarySource: b.commentarySource || 'pending',
    createdAt: b.createdAt,
  };
}

function serializeInningsScorecard(inn, target = null) {
  if (!inn) return null;
  const battingTeam = getTeamByCode(inn.battingTeam);
  const bowlingTeam = getTeamByCode(inn.bowlingTeam);

  const batting = battingTeam.players.map((p) => {
    const stat = inn.battingStats?.[p.playerId] || {
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      status: 'YET_TO_BAT',
      dismissal: null,
    };
    return {
      playerId: p.playerId,
      name: p.name,
      role: p.role,
      battingOrder: p.battingOrder,
      runs: stat.runs,
      balls: stat.balls,
      fours: stat.fours,
      sixes: stat.sixes,
      strikeRate: calcStrikeRate(stat.runs, stat.balls),
      status: stat.status,
      isStriker: inn.strikerId === p.playerId && stat.status === 'BATTING',
      isNonStriker: inn.nonStrikerId === p.playerId && stat.status === 'BATTING',
      dismissalText: formatDismissal(stat.dismissal),
    };
  });

  const bowling = bowlingTeam.players
    .filter((p) => p.bowlingEligible)
    .map((p) => {
      const stat = inn.bowlingStats?.[p.playerId] || {
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        dots: 0,
        wides: 0,
        noBalls: 0,
      };
      return {
        playerId: p.playerId,
        name: p.name,
        overs: formatOvers(stat.legalBalls),
        legalBalls: stat.legalBalls,
        runs: stat.runs,
        wickets: stat.wickets,
        dots: stat.dots,
        wides: stat.wides,
        noBalls: stat.noBalls,
        economy: calcEconomy(stat.runs, stat.legalBalls),
        isCurrentBowler: inn.currentBowlerId === p.playerId && !inn.completed,
      };
    });

  const fallOfWickets = (inn.fallOfWickets || []).map((f) => ({
    ...f,
    batterName: getPlayerById(f.batterId)?.name || f.batterId,
  }));

  return {
    battingTeam: {
      code: battingTeam.code,
      name: battingTeam.name,
      shortName: battingTeam.shortName,
      theme: battingTeam.theme,
    },
    bowlingTeam: {
      code: bowlingTeam.code,
      name: bowlingTeam.name,
      shortName: bowlingTeam.shortName,
      theme: bowlingTeam.theme,
    },
    runs: inn.runs,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: formatOvers(inn.legalBalls),
    runRate: calcRunRate(inn.runs, inn.legalBalls),
    requiredRunRate: target != null ? calcRequiredRunRate(target, inn.runs, inn.legalBalls) : null,
    extras: inn.extras,
    completed: Boolean(inn.completed),
    batting,
    bowling,
    fallOfWickets,
  };
}

export function serializeMatchSummary(matchDoc) {
  const m = typeof matchDoc.toObject === 'function' ? matchDoc.toObject() : matchDoc;
  const teamA = getTeamByCode(m.teamA);
  const teamB = getTeamByCode(m.teamB);
  const active = m.currentInnings === 1 ? m.innings1 : m.innings2;
  const crr = calcRunRate(active.runs, active.legalBalls);
  const rrr = m.currentInnings === 2 ? calcRequiredRunRate(m.target, active.runs, active.legalBalls) : null;

  const striker = getPlayerById(active.strikerId);
  const nonStriker = getPlayerById(active.nonStrikerId);
  const bowler = getPlayerById(active.currentBowlerId);

  return {
    id: m.matchId,
    matchId: m.matchId,
    matchCycle: m.matchCycle,
    fixtureCode: m.fixtureCode,
    status: m.status,
    isSimulated: true,
    teamA: { code: teamA.code, name: teamA.name, shortName: teamA.shortName, theme: teamA.theme },
    teamB: { code: teamB.code, name: teamB.name, shortName: teamB.shortName, theme: teamB.theme },
    toss: {
      winner: m.toss.winner,
      winnerName: getTeamByCode(m.toss.winner)?.name || m.toss.winner,
      decision: m.toss.decision,
    },
    currentInnings: m.currentInnings,
    currentOver: m.currentOver,
    legalBallsInOver: m.legalBallsInOver,
    lockedOverKey: m.lockedOverKey,
    nextBallIsFreeHit: Boolean(m.nextBallIsFreeHit),
    lastSeq: m.lastSeq,
    target: m.target,
    runsNeeded: m.target != null ? Math.max(0, m.target - active.runs) : null,
    ballsRemaining: m.currentInnings === 2 ? Math.max(0, MAX_LEGAL_BALLS - active.legalBalls) : null,
    score: {
      battingTeam: active.battingTeam,
      battingTeamName: getTeamByCode(active.battingTeam)?.name || active.battingTeam,
      bowlingTeam: active.bowlingTeam,
      bowlingTeamName: getTeamByCode(active.bowlingTeam)?.name || active.bowlingTeam,
      runs: active.runs,
      wickets: active.wickets,
      legalBalls: active.legalBalls,
      overs: formatOvers(active.legalBalls),
      runRate: crr,
      requiredRunRate: rrr,
      extras: active.extras,
    },
    currentBatters: [
      {
        playerId: active.strikerId,
        name: striker?.name || active.strikerId,
        isStriker: true,
        ...pickBatterStat(active.battingStats?.[active.strikerId]),
      },
      {
        playerId: active.nonStrikerId,
        name: nonStriker?.name || active.nonStrikerId,
        isStriker: false,
        ...pickBatterStat(active.battingStats?.[active.nonStrikerId]),
      },
    ],
    currentBowler: {
      playerId: active.currentBowlerId,
      name: bowler?.name || active.currentBowlerId,
      ...pickBowlerStat(active.bowlingStats?.[active.currentBowlerId]),
    },
    lastResult: m.lastResult || null,
    lastBallAt: m.lastBallAt || null,
  };
}

function pickBatterStat(stat) {
  const s = stat || { runs: 0, balls: 0, fours: 0, sixes: 0 };
  return {
    runs: s.runs,
    balls: s.balls,
    fours: s.fours,
    sixes: s.sixes,
    strikeRate: calcStrikeRate(s.runs, s.balls),
  };
}

function pickBowlerStat(stat) {
  const s = stat || { legalBalls: 0, runs: 0, wickets: 0, dots: 0 };
  return {
    overs: formatOvers(s.legalBalls),
    legalBalls: s.legalBalls,
    runs: s.runs,
    wickets: s.wickets,
    dots: s.dots,
    economy: calcEconomy(s.runs, s.legalBalls),
  };
}

export function serializeMatchDetail(matchDoc, recentBalls = []) {
  const m = typeof matchDoc.toObject === 'function' ? matchDoc.toObject() : matchDoc;
  return {
    ...serializeMatchSummary(m),
    innings: [
      serializeInningsScorecard(m.innings1, null),
      ...(m.innings2 ? [serializeInningsScorecard(m.innings2, m.target)] : []),
    ],
    inningsSummaries: m.inningsSummaries || [],
    recentBalls: recentBalls.map(serializeBall),
  };
}
