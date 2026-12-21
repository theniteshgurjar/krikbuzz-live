import mongoose from 'mongoose';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { MatchResult } from '../models/MatchResult.js';
import { Player } from '../models/Player.js';
import { Team } from '../models/Team.js';
import { applyNextDelivery, initializeMatchCycle } from './engine.js';
import { SIMULATED_TEAMS } from './teams.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

/**
 * Idempotently seeds simulated teams and players into MongoDB.
 */
export async function seedTeamsAndPlayers() {
  for (const team of SIMULATED_TEAMS) {
    await Team.updateOne(
      { code: team.code },
      {
        $set: {
          name: team.name,
          shortName: team.shortName,
          theme: team.theme,
          isSimulated: true,
        },
      },
      { upsert: true },
    );
    for (const player of team.players) {
      await Player.updateOne(
        { playerId: player.playerId },
        {
          $set: {
            teamCode: team.code,
            name: player.name,
            role: player.role,
            battingOrder: player.battingOrder,
            bowlingEligible: player.bowlingEligible,
            attrs: player.attrs,
            isSimulated: true,
          },
        },
        { upsert: true },
      );
    }
  }
}

/**
 * Ensures the always-live match (`matchId = "demo"`) exists.
 * If an unfinished match already exists, resumes it untouched (never resets seq/score).
 */
export async function ensureDemoMatch(matchId = 'demo', { rng = Math.random } = {}) {
  const existing = await Match.findOne({ matchId });
  if (existing) {
    logger.info(
      { matchId, matchCycle: existing.matchCycle, lastSeq: existing.lastSeq },
      'Resuming existing live match',
    );
    return existing;
  }

  const initial = initializeMatchCycle({
    matchId,
    matchCycle: 1,
    fixtureIndex: 0,
    lastSeq: 0,
    rng,
  });

  try {
    const created = await Match.create(initial);
    logger.info({ matchId, fixtureCode: created.fixtureCode }, 'Created initial demo match');
    return created;
  } catch (err) {
    if (err?.code === 11000) {
      return Match.findOne({ matchId });
    }
    throw err;
  }
}

/**
 * Single authoritative serialized simulator service.
 * Prevents overlapping deliveries from automatic ticks and admin /simulate calls.
 */
export function createSimulatorService({ onBallCommitted = null } = {}) {
  const matchLocks = new Map();
  let lastDeliveryLatencyMs = 0;

  async function withMatchLock(matchId, fn) {
    const prev = matchLocks.get(matchId) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
      release = resolve;
    });
    matchLocks.set(matchId, prev.then(() => current));

    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (matchLocks.get(matchId) === current) {
        matchLocks.delete(matchId);
      }
    }
  }

  async function stepDelivery(matchId, { rng = Math.random, forceOutcome = null, afterCommitHook = null } = {}) {
    return withMatchLock(matchId, async () => {
      const startedAt = Date.now();
      const session = await mongoose.startSession();
      let committed = null;

      try {
        await session.withTransaction(async () => {
          const matchDoc = await Match.findOne({ matchId }).session(session);
          if (!matchDoc) {
            throw new AppError(`Match not found: ${matchId}`, 404, 'MATCH_NOT_FOUND');
          }

          const currentState = matchDoc.toObject();
          const { nextState, ball, events } = applyNextDelivery(currentState, { rng, forceOutcome });

          // Insert committed Ball event with unique (matchId, seq).
          const [createdBall] = await Ball.create([ball], { session });

          // Archive completed fixture result inside same atomic boundary.
          if (events.matchCompleted && events.completedMatchRecord) {
            await MatchResult.create([events.completedMatchRecord], { session });
          }

          // Clear stale innings summaries when rolling over to a new fixture cycle.
          const nextInningsSummaries = events.matchCompleted ? [] : currentState.inningsSummaries || [];

          const updatedMatch = await Match.findOneAndUpdate(
            { _id: matchDoc._id, lastSeq: currentState.lastSeq },
            {
              $set: {
                matchCycle: nextState.matchCycle,
                fixtureIndex: nextState.fixtureIndex,
                fixtureCode: nextState.fixtureCode,
                status: nextState.status,
                teamA: nextState.teamA,
                teamB: nextState.teamB,
                toss: nextState.toss,
                currentInnings: nextState.currentInnings,
                currentOver: nextState.currentOver,
                legalBallsInOver: nextState.legalBallsInOver,
                lastSeq: nextState.lastSeq,
                lockedOverKey: nextState.lockedOverKey,
                nextBallIsFreeHit: nextState.nextBallIsFreeHit,
                target: nextState.target,
                innings1: nextState.innings1,
                innings2: nextState.innings2,
                cycleStartSeq: nextState.cycleStartSeq,
                lastResult: nextState.lastResult,
                inningsSummaries: nextInningsSummaries,
                lastBallAt: new Date(),
              },
              $inc: { predWriteToken: 1 },
            },
            { returnDocument: 'after', session },
          );

          if (!updatedMatch) {
            throw new AppError('Concurrent simulator update conflict', 409, 'SIMULATOR_CONFLICT');
          }

          committed = {
            ball: createdBall,
            match: updatedMatch,
            events,
            previousCycle: currentState.matchCycle,
          };
        });
      } finally {
        await session.endSession();
      }

      lastDeliveryLatencyMs = Date.now() - startedAt;

      // Broadcast / settle / enqueue AI strictly AFTER MongoDB transaction commits!
      if (typeof afterCommitHook === 'function') {
        await afterCommitHook(committed);
      }
      if (typeof onBallCommitted === 'function') {
        await onBallCommitted(committed);
      }

      return committed;
    });
  }

  return {
    stepDelivery,
    getLastDeliveryLatencyMs: () => lastDeliveryLatencyMs,
  };
}
