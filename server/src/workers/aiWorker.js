import { AiJob } from '../models/AiJob.js';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { MatchResult } from '../models/MatchResult.js';
import { logger } from '../utils/logger.js';
import { buildFallbackCommentary, generateBatchCommentary } from '../ai/commentary.js';
import { extractInningsFacts, generateInningsHighlights } from '../ai/inningsSummary.js';

/**
 * Persistent asynchronous AI job queue worker.
 *
 * Guarantees:
 *   - NEVER blocks live ball commit or WebSocket fan-out.
 *   - Idempotent job enqueueing via unique `idempotencyKey`.
 *   - Atomic job claiming (`findOneAndUpdate`) + bounded retries.
 *   - Micro-batching for commentary reduces daily LLM calls by up to 80%.
 *   - Clearly labels LLM output (`source: "llm"`) vs fallback (`source: "fallback"`).
 */
export function createAiWorker({
  aiProvider,
  batchSize = 8,
  pollIntervalMs = 2000,
  minCommentaryIntervalMs = 0, // e.g., 15000ms in prod caps commentary at max 4 RPM!
  enabled = true,
  quotaCooldownMs = 5 * 60 * 1000, // 5 min pause on 429 so interactive Chat Mod & Ask keep quota!
  onCommentaryReady = null,
  onSummaryReady = null,
} = {}) {
  let timer = null;
  let running = false;
  let processing = false;
  let commentaryCooldownUntil = 0;
  let lastCommentaryCallAt = 0;

  const stats = {
    llmCommentaryCount: 0,
    fallbackCommentaryCount: 0,
    summaryCount: 0,
    failedJobsCount: 0,
    quotaCooldownCount: 0,
  };

  function isQuotaError(err) {
    const msg = String(err?.message || '');
    return /\b429\b|quota|RESOURCE_EXHAUSTED|rate limit/i.test(msg);
  }

  async function enqueueCommentary(serializedBall) {
    if (!enabled) return null;
    const key = `commentary:${serializedBall.matchId}:${serializedBall.seq}`;
    try {
      const job = await AiJob.create({
        type: 'COMMENTARY',
        idempotencyKey: key,
        matchId: serializedBall.matchId,
        matchCycle: serializedBall.matchCycle,
        seq: serializedBall.seq,
        payload: serializedBall,
        status: 'PENDING',
      });
      return job;
    } catch (err) {
      if (err?.code === 11000) return null; // Idempotent duplicate ignored
      throw err;
    }
  }

  async function enqueueInningsSummary({ matchId, matchCycle, inningsNumber, inningsState }) {
    if (!enabled) return null;
    const key = `summary:${matchId}:${matchCycle}:${inningsNumber}`;
    const inningsBalls = await Ball.find({
      matchId,
      matchCycle,
      innings: inningsNumber,
    })
      .select('over totalRuns')
      .lean();

    const facts = extractInningsFacts(inningsState, inningsBalls, inningsNumber);

    try {
      const job = await AiJob.create({
        type: 'INNINGS_SUMMARY',
        idempotencyKey: key,
        matchId,
        matchCycle,
        innings: inningsNumber,
        payload: facts,
        status: 'PENDING',
      });
      return job;
    } catch (err) {
      if (err?.code === 11000) return null;
      throw err;
    }
  }

  async function claimJobs(type, limit) {
    const claimed = [];
    const now = new Date();
    for (let i = 0; i < limit; i += 1) {
      const job = await AiJob.findOneAndUpdate(
        { type, status: 'PENDING', nextRunAt: { $lte: now } },
        { $set: { status: 'PROCESSING', lockedAt: now }, $inc: { attempts: 1 } },
        { sort: { seq: 1, createdAt: 1 }, returnDocument: 'after' },
      );
      if (!job) break;
      claimed.push(job);
    }
    return claimed;
  }

  async function processCommentaryBatch() {
    // Hard RPM pacer applies only when LLM commentary calls are eligible (not during cooldown fallback).
    const inCooldown = Date.now() < commentaryCooldownUntil;
    if (
      !inCooldown &&
      aiProvider?.isEnabled &&
      minCommentaryIntervalMs > 0 &&
      lastCommentaryCallAt > 0 &&
      Date.now() - lastCommentaryCallAt < minCommentaryIntervalMs
    ) {
      return 0;
    }

    // Collapse stale backlog older than 3 batches to fallback FIRST so live commentary stays fresh.
    if (aiProvider?.isEnabled) {
      const backlogCount = await AiJob.countDocuments({ type: 'COMMENTARY', status: 'PENDING' });
      if (backlogCount > batchSize * 3) {
        const staleJobs = await claimJobs('COMMENTARY', Math.min(20, backlogCount - batchSize));
        for (const stale of staleJobs) {
          const fallbackText = buildFallbackCommentary(stale.payload);
          await Ball.updateOne(
            { matchId: stale.matchId, seq: stale.seq },
            { $set: { commentary: fallbackText, commentarySource: 'fallback' } },
          );
          await AiJob.updateOne(
            { _id: stale._id },
            { $set: { status: 'DONE', lastError: 'stale_backlog_fallback' } },
          );
          stats.fallbackCommentaryCount += 1;
          if (typeof onCommentaryReady === 'function') {
            onCommentaryReady(stale.matchId, {
              type: 'commentary',
              matchId: stale.matchId,
              seq: stale.seq,
              matchCycle: stale.matchCycle,
              commentary: fallbackText,
              source: 'fallback',
            });
          }
        }
      }
    }

    const jobs = await claimJobs('COMMENTARY', batchSize);
    if (jobs.length === 0) return 0;

    // Circuit breaker open: degrade straight to tagged fallback without hitting LLM quota.
    if (Date.now() < commentaryCooldownUntil) {
      for (const job of jobs) {
        const fallbackText = buildFallbackCommentary(job.payload);
        await Ball.updateOne(
          { matchId: job.matchId, seq: job.seq },
          { $set: { commentary: fallbackText, commentarySource: 'fallback' } },
        );
        await AiJob.updateOne(
          { _id: job._id },
          { $set: { status: 'DONE', lastError: 'quota_cooldown_fallback' } },
        );
        stats.fallbackCommentaryCount += 1;
        if (typeof onCommentaryReady === 'function') {
          onCommentaryReady(job.matchId, {
            type: 'commentary',
            matchId: job.matchId,
            seq: job.seq,
            matchCycle: job.matchCycle,
            commentary: fallbackText,
            source: 'fallback',
          });
        }
      }
      return jobs.length;
    }

    if (aiProvider?.isEnabled) {
      lastCommentaryCallAt = Date.now();
    }

    const balls = jobs.map((j) => j.payload);
    let results;
    try {
      results = await generateBatchCommentary(balls, aiProvider);
    } catch (err) {
      if (isQuotaError(err)) {
        commentaryCooldownUntil = Date.now() + quotaCooldownMs;
        stats.quotaCooldownCount += 1;
        logger.warn(
          { cooldownMs: quotaCooldownMs, err: err.message },
          'Commentary hit LLM quota/429; pausing LLM commentary briefly to protect interactive Chat & Ask quotas',
        );
        for (const job of jobs) {
          const fallbackText = buildFallbackCommentary(job.payload);
          await Ball.updateOne(
            { matchId: job.matchId, seq: job.seq },
            { $set: { commentary: fallbackText, commentarySource: 'fallback' } },
          );
          await AiJob.updateOne(
            { _id: job._id },
            { $set: { status: 'DONE', lastError: err.message } },
          );
          stats.fallbackCommentaryCount += 1;
          if (typeof onCommentaryReady === 'function') {
            onCommentaryReady(job.matchId, {
              type: 'commentary',
              matchId: job.matchId,
              seq: job.seq,
              matchCycle: job.matchCycle,
              commentary: fallbackText,
              source: 'fallback',
            });
          }
        }
        return jobs.length;
      }

      // Bounded retry with exponential backoff; fall back deterministically on final attempt.
      for (const job of jobs) {
        if (job.attempts < job.maxAttempts) {
          await AiJob.updateOne(
            { _id: job._id },
            {
              $set: {
                status: 'PENDING',
                lastError: err.message,
                nextRunAt: new Date(Date.now() + 2000 * job.attempts),
              },
            },
          );
        } else {
          const fallbackText = buildFallbackCommentary(job.payload);
          await Ball.updateOne(
            { matchId: job.matchId, seq: job.seq },
            { $set: { commentary: fallbackText, commentarySource: 'fallback' } },
          );
          await AiJob.updateOne(
            { _id: job._id },
            { $set: { status: 'FAILED', lastError: err.message } },
          );
          stats.fallbackCommentaryCount += 1;
          stats.failedJobsCount += 1;
          if (typeof onCommentaryReady === 'function') {
            onCommentaryReady(job.matchId, {
              type: 'commentary',
              matchId: job.matchId,
              seq: job.seq,
              matchCycle: job.matchCycle,
              commentary: fallbackText,
              source: 'fallback',
            });
          }
        }
      }
      return jobs.length;
    }

    for (const job of jobs) {
      const outcome = results.get(job.seq) || {
        commentary: buildFallbackCommentary(job.payload),
        source: 'fallback',
      };
      await Ball.updateOne(
        { matchId: job.matchId, seq: job.seq },
        { $set: { commentary: outcome.commentary, commentarySource: outcome.source } },
      );
      await AiJob.updateOne({ _id: job._id }, { $set: { status: 'DONE', lastError: null } });

      if (outcome.source === 'llm') stats.llmCommentaryCount += 1;
      else stats.fallbackCommentaryCount += 1;

      if (typeof onCommentaryReady === 'function') {
        onCommentaryReady(job.matchId, {
          type: 'commentary',
          matchId: job.matchId,
          seq: job.seq,
          matchCycle: job.matchCycle,
          commentary: outcome.commentary,
          source: outcome.source,
        });
      }
    }
    return jobs.length;
  }

  async function processSummaryJobs() {
    const jobs = await claimJobs('INNINGS_SUMMARY', 2);
    if (jobs.length === 0) return 0;

    for (const job of jobs) {
      const { highlights, source } = await generateInningsHighlights(job.payload, aiProvider);
      const summaryEntry = {
        matchCycle: job.matchCycle,
        innings: job.innings,
        battingTeam: job.payload.battingTeam,
        runs: job.payload.runs,
        wickets: job.payload.wickets,
        overs: job.payload.overs,
        highlights,
        source,
        generatedAt: new Date(),
      };

      await Match.updateOne(
        { matchId: job.matchId, matchCycle: job.matchCycle },
        { $push: { inningsSummaries: summaryEntry } },
      );
      await MatchResult.updateOne(
        { matchId: job.matchId, matchCycle: job.matchCycle },
        { $set: { aiHighlights: highlights } },
      );
      await AiJob.updateOne({ _id: job._id }, { $set: { status: 'DONE', lastError: null } });
      stats.summaryCount += 1;

      if (typeof onSummaryReady === 'function') {
        onSummaryReady(job.matchId, {
          type: 'innings_summary',
          matchId: job.matchId,
          ...summaryEntry,
        });
      }
    }
    return jobs.length;
  }

  async function processOnce() {
    if (processing) return 0;
    processing = true;
    try {
      const c1 = await processCommentaryBatch();
      const c2 = await processSummaryJobs();
      return c1 + c2;
    } catch (err) {
      logger.error({ err }, 'AI worker tick error');
      return 0;
    } finally {
      processing = false;
    }
  }

  async function loop() {
    if (!running) return;
    await processOnce();
    if (running) {
      timer = setTimeout(loop, pollIntervalMs);
      timer.unref?.();
    }
  }

  return {
    enqueueCommentary,
    enqueueInningsSummary,
    processOnce,
    start() {
      if (running || !enabled) return;
      running = true;
      timer = setTimeout(loop, pollIntervalMs);
      timer.unref?.();
      logger.info(
        { provider: aiProvider?.providerName || 'disabled', batchSize, pollIntervalMs },
        'AI worker started',
      );
    },
    async stop() {
      running = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      const start = Date.now();
      while (processing && Date.now() - start < 4000) {
        await new Promise((r) => setTimeout(r, 40));
      }
    },
    async getMetrics() {
      const queueSize = await AiJob.countDocuments({ status: 'PENDING' });
      return {
        provider: aiProvider?.providerName || 'disabled',
        model: aiProvider?.model || 'none',
        queueSize,
        commentaryCooldownActive: Date.now() < commentaryCooldownUntil,
        ...stats,
      };
    },
  };
}
