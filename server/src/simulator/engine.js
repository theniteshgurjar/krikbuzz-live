import { getFixtureByIndex, getPlayerById, getTeamByCode } from './teams.js';

export const MAX_OVERS = 20;
export const MAX_LEGAL_BALLS = MAX_OVERS * 6;
export const MAX_WICKETS = 10;
export const MAX_OVERS_PER_BOWLER = 4;
export const MAX_BALLS_PER_BOWLER = MAX_OVERS_PER_BOWLER * 6;

/**
 * Default weighted outcome distribution (simulation parameters, not historical stats).
 * Total weight = 100.
 */
export const DEFAULT_OUTCOME_WEIGHTS = Object.freeze([
  { outcome: '0', weight: 28 },
  { outcome: '1', weight: 30 },
  { outcome: '2', weight: 13 },
  { outcome: '3', weight: 2 },
  { outcome: '4', weight: 12 },
  { outcome: '6', weight: 6 },
  { outcome: 'W', weight: 5 },
  { outcome: 'WD', weight: 3 },
  { outcome: 'NB', weight: 1 },
]);

const DISMISSAL_TYPES = Object.freeze(['caught', 'bowled', 'lbw', 'caught', 'run_out', 'stumped']);

/**
 * Mulberry32 deterministic PRNG for reproducible tests.
 */
export function createSeededRng(seed = 42) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function calcRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return round2((runs * 6) / legalBalls);
}

export function calcRequiredRunRate(target, runs, legalBalls) {
  if (target == null) return null;
  const needed = target - runs;
  if (needed <= 0) return 0;
  const remaining = MAX_LEGAL_BALLS - legalBalls;
  if (remaining <= 0) return null;
  return round2((needed * 6) / remaining);
}

export function calcStrikeRate(runs, balls) {
  if (!balls || balls <= 0) return 0;
  return round2((runs * 100) / balls);
}

export function calcEconomy(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return round2((runs * 6) / legalBalls);
}

export function pickWeightedOutcome(rng = Math.random, weights = DEFAULT_OUTCOME_WEIGHTS) {
  const total = weights.reduce((sum, item) => sum + item.weight, 0);
  const roll = rng() * total;
  let acc = 0;
  for (const item of weights) {
    acc += item.weight;
    if (roll < acc) return item.outcome;
  }
  return weights[0].outcome;
}

function createEmptyInnings(battingTeamCode, bowlingTeamCode) {
  const battingTeam = getTeamByCode(battingTeamCode);
  const bowlingTeam = getTeamByCode(bowlingTeamCode);

  const battingStats = {};
  for (const p of battingTeam.players) {
    battingStats[p.playerId] = {
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      status: 'YET_TO_BAT', // YET_TO_BAT | BATTING | OUT
      dismissal: null,
    };
  }

  const bowlingStats = {};
  for (const p of bowlingTeam.players) {
    if (p.bowlingEligible) {
      bowlingStats[p.playerId] = {
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        dots: 0,
        wides: 0,
        noBalls: 0,
      };
    }
  }

  const openers = battingTeam.players.slice(0, 2).map((p) => p.playerId);
  battingStats[openers[0]].status = 'BATTING';
  battingStats[openers[1]].status = 'BATTING';

  const eligibleBowlers = bowlingTeam.players
    .filter((p) => p.bowlingEligible)
    .map((p) => p.playerId)
    .reverse(); // Pace/strike bowlers typically open

  return {
    battingTeam: battingTeamCode,
    bowlingTeam: bowlingTeamCode,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, total: 0 },
    battingStats,
    bowlingStats,
    fallOfWickets: [],
    strikerId: openers[0],
    nonStrikerId: openers[1],
    nextBatterIndex: 2,
    currentBowlerId: eligibleBowlers[0],
    lastBowlerId: null,
    completed: false,
  };
}

/**
 * Picks the next bowler honoring:
 *  - max 4 overs (24 legal balls) per bowler
 *  - never consecutive overs by the same bowler
 */
export function selectNextBowler(inningsState, rng = Math.random) {
  const bowlingTeam = getTeamByCode(inningsState.bowlingTeam);
  const eligible = bowlingTeam.players
    .filter((p) => p.bowlingEligible)
    .filter((p) => {
      const stat = inningsState.bowlingStats[p.playerId];
      return (
        stat &&
        stat.legalBalls < MAX_BALLS_PER_BOWLER &&
        p.playerId !== inningsState.lastBowlerId
      );
    });

  if (eligible.length === 0) {
    // Safety fallback (unreachable with >= 6 bowlers for 20 overs)
    const anyLeft = bowlingTeam.players.filter(
      (p) => p.bowlingEligible && inningsState.bowlingStats[p.playerId].legalBalls < MAX_BALLS_PER_BOWLER,
    );
    return anyLeft[0]?.playerId || inningsState.currentBowlerId;
  }

  // Favor bowlers with slightly fewer overs bowled so bowling spreads realistically.
  eligible.sort((a, b) => {
    const ba = inningsState.bowlingStats[a.playerId].legalBalls;
    const bb = inningsState.bowlingStats[b.playerId].legalBalls;
    return ba - bb;
  });
  const poolSize = Math.min(3, eligible.length);
  const pick = Math.floor(rng() * poolSize);
  return eligible[pick].playerId;
}

/**
 * Initializes a brand-new fixture state (preserving `lastSeq` across rollovers).
 */
export function initializeMatchCycle({
  matchId = 'demo',
  matchCycle = 1,
  fixtureIndex = 0,
  lastSeq = 0,
  rng = Math.random,
} = {}) {
  const fixture = getFixtureByIndex(fixtureIndex);
  const tossWinner = rng() < 0.5 ? fixture.teamA : fixture.teamB;
  const tossDecision = rng() < 0.5 ? 'bat' : 'bowl';
  const battingFirst =
    tossDecision === 'bat'
      ? tossWinner
      : tossWinner === fixture.teamA
        ? fixture.teamB
        : fixture.teamA;
  const bowlingFirst = battingFirst === fixture.teamA ? fixture.teamB : fixture.teamA;

  return {
    matchId,
    matchCycle,
    fixtureIndex: fixture.fixtureIndex,
    fixtureCode: fixture.fixtureCode,
    status: 'LIVE',
    teamA: fixture.teamA,
    teamB: fixture.teamB,
    toss: { winner: tossWinner, decision: tossDecision },
    currentInnings: 1,
    currentOver: 1,
    legalBallsInOver: 0,
    lastSeq,
    // Starts at 0 so predictions for innings 1 over 1 remain open until ball 1 is attempted.
    lockedOverKey: 0,
    nextBallIsFreeHit: false,
    target: null,
    innings1: createEmptyInnings(battingFirst, bowlingFirst),
    innings2: null,
    cycleStartSeq: lastSeq + 1,
    lastResult: null,
  };
}

function getActiveInnings(state) {
  return state.currentInnings === 1 ? state.innings1 : state.innings2;
}

function deepClone(obj) {
  return structuredClone(obj);
}

export function computeMatchResult(state) {
  const i1 = state.innings1;
  const i2 = state.innings2;
  const i1Team = getTeamByCode(i1.battingTeam).name;
  const i2Team = getTeamByCode(i2.battingTeam).name;

  if (i2.runs >= state.target) {
    const wicketsRemaining = MAX_WICKETS - i2.wickets;
    return {
      winner: i2.battingTeam,
      winnerName: i2Team,
      isTie: false,
      marginText: `${i2Team} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? '' : 's'}`,
    };
  }
  if (i1.runs > i2.runs) {
    const runsMargin = i1.runs - i2.runs;
    return {
      winner: i1.battingTeam,
      winnerName: i1Team,
      isTie: false,
      marginText: `${i1Team} won by ${runsMargin} run${runsMargin === 1 ? '' : 's'}`,
    };
  }
  return {
    winner: null,
    winnerName: null,
    isTie: true,
    marginText: 'Match tied',
  };
}

/**
 * Pure state-transition function: applies ONE delivery to a cloned match state.
 * Never mutates the input state. Returns `{ nextState, ball, events }`.
 */
export function applyNextDelivery(currentState, { rng = Math.random, forceOutcome = null } = {}) {
  const nextState = deepClone(currentState);
  const innings = getActiveInnings(nextState);
  const battingTeam = getTeamByCode(innings.battingTeam);

  const deliverySeq = nextState.lastSeq + 1;
  const deliveryInnings = nextState.currentInnings;
  const deliveryOver = nextState.currentOver;
  const isFreeHit = Boolean(nextState.nextBallIsFreeHit);

  // Lock the target over atomically on the FIRST delivery attempt (even wide/no-ball).
  const overKey = deliveryInnings * 100 + deliveryOver;
  if (nextState.lockedOverKey < overKey) {
    nextState.lockedOverKey = overKey;
  }

  let outcome = forceOutcome || pickWeightedOutcome(rng);
  let freeHitSaved = false;

  // On a free hit, bowler-credited dismissals (all except run_out) are saved.
  let dismissal = null;
  let isLegal = true;
  let batterRuns = 0;
  let extras = 0;
  let extraType = 'NONE';
  let isWicket = false;

  const strikerId = innings.strikerId;
  const nonStrikerId = innings.nonStrikerId;
  const bowlerId = innings.currentBowlerId;

  const batterStat = innings.battingStats[strikerId];
  const bowlerStat = innings.bowlingStats[bowlerId];

  if (outcome === 'WD') {
    isLegal = false;
    extras = 1;
    extraType = 'WIDE';
    innings.extras.wides += 1;
    innings.extras.total += 1;
    innings.runs += 1;
    bowlerStat.runs += 1;
    bowlerStat.wides += 1;
  } else if (outcome === 'NB') {
    isLegal = false;
    extras = 1;
    extraType = 'NO_BALL';
    innings.extras.noBalls += 1;
    innings.extras.total += 1;
    innings.runs += 1;
    bowlerStat.runs += 1;
    bowlerStat.noBalls += 1;
    nextState.nextBallIsFreeHit = true;
  } else {
    // Legal delivery consumes an armed free hit.
    isLegal = true;
    nextState.nextBallIsFreeHit = false;
    batterStat.balls += 1;
    bowlerStat.legalBalls += 1;
    innings.legalBalls += 1;
    nextState.legalBallsInOver += 1;

    if (outcome === 'W') {
      const dismissalType = DISMISSAL_TYPES[Math.floor(rng() * DISMISSAL_TYPES.length)];
      if (isFreeHit && dismissalType !== 'run_out') {
        outcome = '0';
        freeHitSaved = true;
        bowlerStat.dots += 1;
      } else {
        isWicket = true;
        innings.wickets += 1;
        batterStat.status = 'OUT';
        dismissal = {
          type: dismissalType,
          bowlerId: dismissalType === 'run_out' ? null : bowlerId,
          batterId: strikerId,
        };
        batterStat.dismissal = dismissal;
        if (dismissalType !== 'run_out') {
          bowlerStat.wickets += 1;
        }
        bowlerStat.dots += 1;
        innings.fallOfWickets.push({
          wicket: innings.wickets,
          runs: innings.runs,
          overs: formatOvers(innings.legalBalls),
          batterId: strikerId,
        });

        // Bring in next batter if innings continues.
        if (innings.wickets < MAX_WICKETS && innings.nextBatterIndex < battingTeam.players.length) {
          const nextBatter = battingTeam.players[innings.nextBatterIndex];
          innings.nextBatterIndex += 1;
          innings.battingStats[nextBatter.playerId].status = 'BATTING';
          innings.strikerId = nextBatter.playerId;
        }
      }
    } else {
      batterRuns = Number(outcome);
      batterStat.runs += batterRuns;
      innings.runs += batterRuns;
      bowlerStat.runs += batterRuns;
      if (batterRuns === 0) bowlerStat.dots += 1;
      if (batterRuns === 4) batterStat.fours += 1;
      if (batterRuns === 6) batterStat.sixes += 1;

      // Rotate strike on odd completed runs.
      if (batterRuns === 1 || batterRuns === 3) {
        const temp = innings.strikerId;
        innings.strikerId = innings.nonStrikerId;
        innings.nonStrikerId = temp;
      }
    }
  }

  const totalRuns = batterRuns + extras;
  const ballInOver = isLegal ? nextState.legalBallsInOver : nextState.legalBallsInOver;
  const scoreAfter = {
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overs: formatOvers(innings.legalBalls),
  };

  nextState.lastSeq = deliverySeq;

  const events = {
    overCompleted: false,
    completedOverInfo: null,
    inningsCompleted: false,
    completedInningsNumber: null,
    matchCompleted: false,
    completedMatchRecord: null,
  };

  const chaseAchieved = deliveryInnings === 2 && innings.runs >= nextState.target;
  const allOut = innings.wickets >= MAX_WICKETS;
  const oversExhausted = innings.legalBalls >= MAX_LEGAL_BALLS;
  const inningsEnded = chaseAchieved || allOut || oversExhausted;
  const overCompleted = isLegal && nextState.legalBallsInOver === 6;

  if (overCompleted) {
    events.overCompleted = true;
    events.completedOverInfo = {
      matchCycle: nextState.matchCycle,
      innings: deliveryInnings,
      over: deliveryOver,
      legalBalls: 6,
      incompleteOver: false,
    };
  } else if (inningsEnded) {
    // Partial over ended due to all-out or chase achieved (1..5 legal balls).
    events.overCompleted = true;
    events.completedOverInfo = {
      matchCycle: nextState.matchCycle,
      innings: deliveryInnings,
      over: deliveryOver,
      legalBalls: nextState.legalBallsInOver,
      incompleteOver: nextState.legalBallsInOver < 6,
    };
  }

  if (inningsEnded) {
    innings.completed = true;
    events.inningsCompleted = true;
    events.completedInningsNumber = deliveryInnings;
    events.completedInningsState = deepClone(innings);

    if (deliveryInnings === 1) {
      // Transition straight into innings 2 so next tick (2.5s) bowls 2nd innings ball 0.1.
      nextState.target = innings.runs + 1;
      nextState.currentInnings = 2;
      nextState.currentOver = 1;
      nextState.legalBallsInOver = 0;
      nextState.nextBallIsFreeHit = false;
      nextState.innings2 = createEmptyInnings(innings.bowlingTeam, innings.battingTeam);
    } else {
      // Match finished! Snapshot result and roll straight into next fixture.
      const result = computeMatchResult(nextState);
      events.matchCompleted = true;
      events.completedMatchRecord = {
        matchId: nextState.matchId,
        matchCycle: nextState.matchCycle,
        fixtureCode: nextState.fixtureCode,
        teamA: nextState.teamA,
        teamB: nextState.teamB,
        toss: nextState.toss,
        innings1: {
          battingTeam: nextState.innings1.battingTeam,
          runs: nextState.innings1.runs,
          wickets: nextState.innings1.wickets,
          legalBalls: nextState.innings1.legalBalls,
          overs: formatOvers(nextState.innings1.legalBalls),
          extras: nextState.innings1.extras,
        },
        innings2: {
          battingTeam: nextState.innings2.battingTeam,
          runs: nextState.innings2.runs,
          wickets: nextState.innings2.wickets,
          legalBalls: nextState.innings2.legalBalls,
          overs: formatOvers(nextState.innings2.legalBalls),
          extras: nextState.innings2.extras,
        },
        target: nextState.target,
        winner: result.winner,
        winnerName: result.winnerName,
        marginText: result.marginText,
        isTie: result.isTie,
        startSeq: nextState.cycleStartSeq,
        endSeq: deliverySeq,
        topScorer: findTopScorer([nextState.innings1, nextState.innings2]),
        topBowler: findTopBowler([nextState.innings1, nextState.innings2]),
        completedAt: new Date(),
      };

      const rolled = initializeMatchCycle({
        matchId: nextState.matchId,
        matchCycle: nextState.matchCycle + 1,
        fixtureIndex: nextState.fixtureIndex + 1,
        lastSeq: deliverySeq, // NEVER reset global seq!
        rng,
      });
      rolled.lastResult = {
        matchCycle: events.completedMatchRecord.matchCycle,
        fixtureCode: events.completedMatchRecord.fixtureCode,
        marginText: result.marginText,
        winner: result.winner,
        isTie: result.isTie,
      };
      return {
        nextState: rolled,
        ball: buildBallDoc({
          matchId: currentState.matchId,
          seq: deliverySeq,
          matchCycle: currentState.matchCycle,
          innings: deliveryInnings,
          over: deliveryOver,
          ballInOver,
          isLegal,
          outcome,
          batterRuns,
          extras,
          extraType,
          totalRuns,
          isWicket,
          isFreeHit,
          freeHitSaved,
          strikerId,
          nonStrikerId,
          bowlerId,
          dismissal,
          scoreAfter,
        }),
        events,
      };
    }
  } else if (overCompleted) {
    // Normal end-of-over transition: change ends & rotate bowler.
    nextState.legalBallsInOver = 0;
    nextState.currentOver += 1;
    const temp = innings.strikerId;
    innings.strikerId = innings.nonStrikerId;
    innings.nonStrikerId = temp;
    innings.lastBowlerId = innings.currentBowlerId;
    innings.currentBowlerId = selectNextBowler(innings, rng);
  }

  return {
    nextState,
    ball: buildBallDoc({
      matchId: currentState.matchId,
      seq: deliverySeq,
      matchCycle: currentState.matchCycle,
      innings: deliveryInnings,
      over: deliveryOver,
      ballInOver,
      isLegal,
      outcome,
      batterRuns,
      extras,
      extraType,
      totalRuns,
      isWicket,
      isFreeHit,
      freeHitSaved,
      strikerId,
      nonStrikerId,
      bowlerId,
      dismissal,
      scoreAfter,
    }),
    events,
  };
}

function buildBallDoc({
  matchId,
  seq,
  matchCycle,
  innings,
  over,
  ballInOver,
  isLegal,
  outcome,
  batterRuns,
  extras,
  extraType,
  totalRuns,
  isWicket,
  isFreeHit,
  freeHitSaved,
  strikerId,
  nonStrikerId,
  bowlerId,
  dismissal,
  scoreAfter,
}) {
  return {
    matchId,
    seq,
    matchCycle,
    innings,
    over,
    ballInOver,
    isLegal,
    outcome,
    batterRuns,
    extras,
    extraType,
    totalRuns,
    isWicket,
    isFreeHit,
    freeHitSaved,
    batterId: strikerId,
    nonStrikerId,
    bowlerId,
    dismissal,
    scoreAfter,
    commentary: null,
    commentarySource: 'pending',
  };
}

export function findTopScorer(inningsList) {
  let best = null;
  for (const inn of inningsList) {
    if (!inn) continue;
    for (const [playerId, stat] of Object.entries(inn.battingStats || {})) {
      if (!best || stat.runs > best.runs || (stat.runs === best.runs && stat.balls < best.balls)) {
        const player = getPlayerById(playerId);
        best = {
          playerId,
          name: player?.name || playerId,
          teamCode: player?.teamCode || inn.battingTeam,
          runs: stat.runs,
          balls: stat.balls,
          fours: stat.fours,
          sixes: stat.sixes,
        };
      }
    }
  }
  return best && best.runs > 0 ? best : null;
}

export function findTopBowler(inningsList) {
  let best = null;
  for (const inn of inningsList) {
    if (!inn) continue;
    for (const [playerId, stat] of Object.entries(inn.bowlingStats || {})) {
      if (
        !best ||
        stat.wickets > best.wickets ||
        (stat.wickets === best.wickets && stat.runs < best.runs)
      ) {
        const player = getPlayerById(playerId);
        best = {
          playerId,
          name: player?.name || playerId,
          teamCode: player?.teamCode || inn.bowlingTeam,
          wickets: stat.wickets,
          runs: stat.runs,
          legalBalls: stat.legalBalls,
          overs: formatOvers(stat.legalBalls),
        };
      }
    }
  }
  return best && best.wickets > 0 ? best : null;
}

/**
 * Reconciles scoreboard totals from raw persisted Ball docs for a single innings.
 * Used by tests and integrity checks to guarantee snapshot === sum(events).
 */
export function reconcileInningsFromBalls(balls) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let wides = 0;
  let noBalls = 0;
  const batters = {};
  const bowlers = {};

  for (const b of balls) {
    runs += b.totalRuns;
    extras += b.extras;
    if (b.extraType === 'WIDE') wides += b.extras;
    if (b.extraType === 'NO_BALL') noBalls += b.extras;
    if (b.isLegal) legalBalls += 1;
    if (b.isWicket) wickets += 1;

    if (!batters[b.batterId]) batters[b.batterId] = { runs: 0, balls: 0, fours: 0, sixes: 0 };
    batters[b.batterId].runs += b.batterRuns;
    if (b.isLegal) batters[b.batterId].balls += 1;
    if (b.batterRuns === 4) batters[b.batterId].fours += 1;
    if (b.batterRuns === 6) batters[b.batterId].sixes += 1;

    if (!bowlers[b.bowlerId]) bowlers[b.bowlerId] = { legalBalls: 0, runs: 0, wickets: 0, dots: 0 };
    bowlers[b.bowlerId].runs += b.totalRuns;
    if (b.isLegal) bowlers[b.bowlerId].legalBalls += 1;
    if (b.isWicket && b.dismissal?.type !== 'run_out') bowlers[b.bowlerId].wickets += 1;
    if (b.isLegal && b.totalRuns === 0) bowlers[b.bowlerId].dots += 1;
  }

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    extras: { wides, noBalls, total: extras },
    batters,
    bowlers,
  };
}
