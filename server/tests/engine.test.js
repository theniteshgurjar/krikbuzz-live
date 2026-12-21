import { describe, expect, it } from 'vitest';
import {
  applyNextDelivery,
  calcEconomy,
  calcRequiredRunRate,
  calcRunRate,
  createSeededRng,
  formatOvers,
  initializeMatchCycle,
  reconcileInningsFromBalls,
} from '../src/simulator/engine.js';
import { FIXTURE_SCHEDULE, SIMULATED_TEAMS } from '../src/simulator/teams.js';

describe('T20 Cricket Simulation Engine (Pure Unit Tests)', () => {
  it('defines 4 simulated teams with 11 unique players and at least 6 eligible bowlers each', () => {
    expect(SIMULATED_TEAMS).toHaveLength(4);
    const seenIds = new Set();
    for (const team of SIMULATED_TEAMS) {
      expect(team.players).toHaveLength(11);
      const bowlers = team.players.filter((p) => p.bowlingEligible);
      expect(bowlers.length).toBeGreaterThanOrEqual(6);
      for (const p of team.players) {
        expect(seenIds.has(p.playerId)).toBe(false);
        seenIds.add(p.playerId);
      }
    }
    expect(FIXTURE_SCHEDULE).toHaveLength(6);
  });

  it('produces deterministic output with a seeded RNG', () => {
    const run = (seed) => {
      const rng = createSeededRng(seed);
      let state = initializeMatchCycle({ rng });
      const outcomes = [];
      for (let i = 0; i < 30; i += 1) {
        const res = applyNextDelivery(state, { rng });
        state = res.nextState;
        outcomes.push(res.ball.outcome);
      }
      return outcomes;
    };

    expect(run(12345)).toEqual(run(12345));
    expect(run(12345)).not.toEqual(run(54321));
  });

  it('handles dot ball, single + strike rotation, fours, and sixes accurately', () => {
    const rng = createSeededRng(10);
    let state = initializeMatchCycle({ rng });
    const opener1 = state.innings1.strikerId;
    const opener2 = state.innings1.nonStrikerId;

    // Dot ball
    let res = applyNextDelivery(state, { rng, forceOutcome: '0' });
    state = res.nextState;
    expect(res.ball.isLegal).toBe(true);
    expect(state.innings1.runs).toBe(0);
    expect(state.innings1.legalBalls).toBe(1);
    expect(state.innings1.strikerId).toBe(opener1);
    expect(state.lockedOverKey).toBe(101);

    // Single rotates strike
    res = applyNextDelivery(state, { rng, forceOutcome: '1' });
    state = res.nextState;
    expect(state.innings1.runs).toBe(1);
    expect(state.innings1.battingStats[opener1].runs).toBe(1);
    expect(state.innings1.strikerId).toBe(opener2);

    // Four does not rotate strike
    res = applyNextDelivery(state, { rng, forceOutcome: '4' });
    state = res.nextState;
    expect(state.innings1.battingStats[opener2].runs).toBe(4);
    expect(state.innings1.battingStats[opener2].fours).toBe(1);
    expect(state.innings1.strikerId).toBe(opener2);

    // Six does not rotate strike
    res = applyNextDelivery(state, { rng, forceOutcome: '6' });
    state = res.nextState;
    expect(state.innings1.battingStats[opener2].runs).toBe(10);
    expect(state.innings1.battingStats[opener2].sixes).toBe(1);
    expect(state.innings1.runs).toBe(11);
    expect(state.innings1.legalBalls).toBe(4);
    expect(formatOvers(state.innings1.legalBalls)).toBe('0.4');
  });

  it('handles wides, no-balls, and free-hit dismissal protection accurately', () => {
    const rng = createSeededRng(7);
    let state = initializeMatchCycle({ rng });
    const striker = state.innings1.strikerId;

    // Wide adds extra without incrementing legalBalls or batter balls
    let res = applyNextDelivery(state, { rng, forceOutcome: 'WD' });
    state = res.nextState;
    expect(res.ball.isLegal).toBe(false);
    expect(res.ball.extras).toBe(1);
    expect(state.innings1.runs).toBe(1);
    expect(state.innings1.legalBalls).toBe(0);
    expect(state.innings1.battingStats[striker].balls).toBe(0);
    expect(state.innings1.extras.wides).toBe(1);
    // First delivery attempt (even illegal) locks over 101!
    expect(state.lockedOverKey).toBe(101);

    // No-ball adds extra and arms free hit
    res = applyNextDelivery(state, { rng, forceOutcome: 'NB' });
    state = res.nextState;
    expect(res.ball.isLegal).toBe(false);
    expect(state.nextBallIsFreeHit).toBe(true);
    expect(state.innings1.runs).toBe(2);
    expect(state.innings1.legalBalls).toBe(0);
    expect(state.innings1.extras.noBalls).toBe(1);

    // Wide during free hit keeps free hit armed
    res = applyNextDelivery(state, { rng, forceOutcome: 'WD' });
    state = res.nextState;
    expect(state.nextBallIsFreeHit).toBe(true);

    // Legal wicket on free hit: saved unless run_out
    // Using deterministic rng sequence where dismissal is bowled/caught/lbw:
    const safeRng = () => 0.2; // picks 'bowled'
    res = applyNextDelivery(state, { rng: safeRng, forceOutcome: 'W' });
    state = res.nextState;
    expect(res.ball.isFreeHit).toBe(true);
    expect(res.ball.isWicket).toBe(false);
    expect(res.ball.freeHitSaved).toBe(true);
    expect(state.nextBallIsFreeHit).toBe(false);
    expect(state.innings1.legalBalls).toBe(1);
  });

  it('brings in next batter on wicket and rotates bowler/strike on over completion', () => {
    const rng = createSeededRng(99);
    let state = initializeMatchCycle({ rng });
    const openingBowler = state.innings1.currentBowlerId;

    // 5 dots + 1 wicket completes over 1
    for (let i = 0; i < 5; i += 1) {
      state = applyNextDelivery(state, { rng, forceOutcome: '0' }).nextState;
    }
    const strikerBeforeWicket = state.innings1.strikerId;
    const wicketRes = applyNextDelivery(state, { rng: () => 0.2, forceOutcome: 'W' });
    state = wicketRes.nextState;

    expect(wicketRes.events.overCompleted).toBe(true);
    expect(state.innings1.wickets).toBe(1);
    expect(state.innings1.battingStats[strikerBeforeWicket].status).toBe('OUT');
    expect(state.innings1.fallOfWickets).toHaveLength(1);
    expect(state.currentOver).toBe(2);
    expect(state.legalBallsInOver).toBe(0);
    // Over 2 has NOT started yet, so lockedOverKey stays 101 until ball 1 of over 2!
    expect(state.lockedOverKey).toBe(101);
    // Bowler must change (no consecutive overs)
    expect(state.innings1.currentBowlerId).not.toBe(openingBowler);
  });

  it('ends innings immediately on 10 wickets and starts innings 2 with target = inn1 + 1', () => {
    const rng = createSeededRng(5);
    let state = initializeMatchCycle({ rng });

    // Score 6 runs then lose 10 wickets
    state = applyNextDelivery(state, { rng, forceOutcome: '6' }).nextState;
    let lastRes = null;
    for (let i = 0; i < 10; i += 1) {
      lastRes = applyNextDelivery(state, { rng: () => 0.2, forceOutcome: 'W' });
      state = lastRes.nextState;
    }

    expect(lastRes.events.inningsCompleted).toBe(true);
    expect(lastRes.events.completedInningsNumber).toBe(1);
    expect(state.currentInnings).toBe(2);
    expect(state.currentOver).toBe(1);
    expect(state.target).toBe(7);
    expect(state.innings1.completed).toBe(true);
    expect(state.innings2).not.toBeNull();
    // Over 2.1 must still be open for predictions (lockedOverKey < 201)
    expect(state.lockedOverKey).toBeLessThan(201);
  });

  it('ends chase immediately on target reached, archives result, rolls fixture, and NEVER resets seq', () => {
    const rng = createSeededRng(12);
    let state = initializeMatchCycle({ rng, matchCycle: 1, fixtureIndex: 0, lastSeq: 0 });

    // Finish innings 1 quickly with 6 runs all out
    state = applyNextDelivery(state, { rng, forceOutcome: '6' }).nextState;
    for (let i = 0; i < 10; i += 1) {
      state = applyNextDelivery(state, { rng: () => 0.2, forceOutcome: 'W' }).nextState;
    }
    const seqBeforeChase = state.lastSeq;
    expect(seqBeforeChase).toBe(11);

    // Chase target = 7 with a 4 then a 6
    state = applyNextDelivery(state, { rng, forceOutcome: '4' }).nextState;
    const finishRes = applyNextDelivery(state, { rng, forceOutcome: '6' });
    state = finishRes.nextState;

    expect(finishRes.events.matchCompleted).toBe(true);
    expect(finishRes.events.completedMatchRecord.isTie).toBe(false);
    expect(finishRes.events.completedMatchRecord.marginText).toMatch(/won by 10 wickets/);

    // Rolled over to cycle 2 (ENG-RSA) with seq monotonically preserved!
    expect(state.matchCycle).toBe(2);
    expect(state.fixtureCode).toBe('ENG-RSA');
    expect(state.lastSeq).toBe(seqBeforeChase + 2);
    expect(state.lockedOverKey).toBe(0);
    expect(state.currentInnings).toBe(1);
  });

  it('handles exact match tie cleanly', () => {
    const rng = createSeededRng(17);
    let state = initializeMatchCycle({ rng });

    // Innings 1: 4 runs, 10 wickets
    state = applyNextDelivery(state, { rng, forceOutcome: '4' }).nextState;
    for (let i = 0; i < 10; i += 1) {
      state = applyNextDelivery(state, { rng: () => 0.2, forceOutcome: 'W' }).nextState;
    }

    // Innings 2: 4 runs, 10 wickets -> tie!
    state = applyNextDelivery(state, { rng, forceOutcome: '4' }).nextState;
    let lastRes = null;
    for (let i = 0; i < 10; i += 1) {
      lastRes = applyNextDelivery(state, { rng: () => 0.2, forceOutcome: 'W' });
      state = lastRes.nextState;
    }

    expect(lastRes.events.matchCompleted).toBe(true);
    expect(lastRes.events.completedMatchRecord.isTie).toBe(true);
    expect(lastRes.events.completedMatchRecord.winner).toBeNull();
    expect(lastRes.events.completedMatchRecord.marginText).toBe('Match tied');
  });

  it('simulates full matches honoring max 4 overs/bowler and reconciles totals with raw balls', () => {
    const rng = createSeededRng(2026);
    let state = initializeMatchCycle({ rng });
    const inn1Balls = [];
    const inn2Balls = [];
    let completedCount = 0;

    for (let i = 0; i < 600 && completedCount < 1; i += 1) {
      const res = applyNextDelivery(state, { rng });
      if (res.ball.innings === 1) inn1Balls.push(res.ball);
      else inn2Balls.push(res.ball);

      if (res.events.matchCompleted) {
        completedCount += 1;
        // Reconcile both innings against raw ball history!
        const rec1 = reconcileInningsFromBalls(inn1Balls);
        const rec2 = reconcileInningsFromBalls(inn2Balls);
        expect(rec1.runs).toBe(res.events.completedMatchRecord.innings1.runs);
        expect(rec1.wickets).toBe(res.events.completedMatchRecord.innings1.wickets);
        expect(rec1.legalBalls).toBe(res.events.completedMatchRecord.innings1.legalBalls);
        expect(rec2.runs).toBe(res.events.completedMatchRecord.innings2.runs);
        expect(rec2.wickets).toBe(res.events.completedMatchRecord.innings2.wickets);
        expect(rec2.legalBalls).toBe(res.events.completedMatchRecord.innings2.legalBalls);

        // Max 4 overs (24 legal balls) per bowler
        for (const stat of Object.values(rec1.bowlers)) {
          expect(stat.legalBalls).toBeLessThanOrEqual(24);
        }
        for (const stat of Object.values(rec2.bowlers)) {
          expect(stat.legalBalls).toBeLessThanOrEqual(24);
        }
      }
      state = res.nextState;
    }

    expect(completedCount).toBe(1);
    expect(calcRunRate(60, 36)).toBe(10);
    expect(calcRequiredRunRate(121, 61, 60)).toBe(6);
    expect(calcEconomy(24, 18)).toBe(8);
  });
});
