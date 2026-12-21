import { z } from 'zod';

const batchOutputSchema = z.object({
  items: z.array(
    z.object({
      seq: z.number().int(),
      line: z.string().trim().min(4).max(160),
    }),
  ),
});

/**
 * Words explicitly forbidden because they are NOT present in the simulated ball payload.
 */
const FORBIDDEN_HALLUCINATION_TERMS = /\b(cover|mid-off|mid-on|square leg|fine leg|third man|deep point|long-off|long-on|gully|slip|stadium|crowd roar|rain|wind|pitch|sunny|humid|yorker|bouncer|googly|doosra)\b/i;

/**
 * Validates that every standalone integer in the generated commentary exists in the
 * ball's verified numeric facts, preventing invented runs/wickets/overs.
 */
export function isCommentaryGrounded(line, ball) {
  if (!line || typeof line !== 'string') return false;
  if (FORBIDDEN_HALLUCINATION_TERMS.test(line)) return false;

  const allowedNumbers = new Set([
    ball.batterRuns,
    ball.extras,
    ball.totalRuns,
    ball.over,
    ball.ballInOver,
    ball.scoreAfter?.runs,
    ball.scoreAfter?.wickets,
    ball.scoreAfter?.legalBalls,
  ]);
  // Allow common cricket phrasing "1 run", "2 runs", "4", "6", "0"
  allowedNumbers.add(0);

  const matches = line.match(/\b\d+\b/g) || [];
  for (const numStr of matches) {
    const val = Number(numStr);
    if (!allowedNumbers.has(val)) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministic grounded fallback commentary clearly labeled `source: "fallback"`.
 */
export function buildFallbackCommentary(ball) {
  const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
  const score = `${ball.scoreAfter.runs}/${ball.scoreAfter.wickets}`;

  if (ball.isWicket) {
    const how = ball.dismissal?.text || 'out';
    return `${overLabel} WICKET! ${ball.batterName} is dismissed (${how}) by ${ball.bowlerName}. Score ${score}.`;
  }
  if (ball.freeHitSaved) {
    return `${overLabel} Free hit saves ${ball.batterName} against ${ball.bowlerName}! Dot ball. Score ${score}.`;
  }
  if (ball.extraType === 'WIDE') {
    return `${overLabel} Wide ball from ${ball.bowlerName}, ${ball.extras} extra run added. Score ${score}.`;
  }
  if (ball.extraType === 'NO_BALL') {
    return `${overLabel} No-ball from ${ball.bowlerName}! ${ball.extras} extra run and free hit next. Score ${score}.`;
  }
  if (ball.batterRuns === 6) {
    return `${overLabel} SIX! ${ball.batterName} sends ${ball.bowlerName} for 6 runs. Score ${score}.`;
  }
  if (ball.batterRuns === 4) {
    return `${overLabel} FOUR! ${ball.batterName} scores a boundary off ${ball.bowlerName}. Score ${score}.`;
  }
  if (ball.batterRuns === 0) {
    return `${overLabel} Dot ball from ${ball.bowlerName} to ${ball.batterName}. Score ${score}.`;
  }
  return `${overLabel} ${ball.batterName} takes ${ball.batterRuns} run${ball.batterRuns === 1 ? '' : 's'} off ${ball.bowlerName}. Score ${score}.`;
}

/**
 * Generates grounded 1-line commentary for a micro-batch of deliveries.
 * Returns a Map<seq, { commentary, source: 'llm' | 'fallback' }>.
 */
export async function generateBatchCommentary(balls, aiProvider) {
  const results = new Map();

  if (!aiProvider?.isEnabled) {
    for (const ball of balls) {
      results.set(ball.seq, {
        commentary: buildFallbackCommentary(ball),
        source: 'fallback',
      });
    }
    return results;
  }

  const compactFacts = balls.map((b) => ({
    seq: b.seq,
    overBall: `${b.over - 1}.${b.ballInOver}`,
    batter: b.batterName,
    bowler: b.bowlerName,
    outcome: b.outcome,
    batterRuns: b.batterRuns,
    extras: b.extras,
    extraType: b.extraType,
    totalRuns: b.totalRuns,
    isWicket: b.isWicket,
    dismissal: b.dismissal?.text || null,
    isFreeHit: Boolean(b.isFreeHit),
    freeHitSaved: Boolean(b.freeHitSaved),
    scoreAfter: `${b.scoreAfter.runs}/${b.scoreAfter.wickets}`,
  }));

  const system = [
    'You are a concise cricket text commentator.',
    'Write EXACTLY one short sentence (<= 140 chars) per delivery in the JSON array.',
    'STRICT GROUNDING RULES:',
    '- Use ONLY facts present in the input JSON for each delivery.',
    '- NEVER invent shot direction, fielding positions (cover, mid-off, slip, etc.), delivery types (yorker, bouncer, googly), weather, crowd reactions, or unprovided statistics.',
    '- Output strictly JSON matching: {"items":[{"seq":number,"line":"string"}]}',
  ].join('\n');

  const user = JSON.stringify({ deliveries: compactFacts });

  const { json } = await aiProvider.generateJSON({
    system,
    user,
    maxTokens: Math.min(800, balls.length * 110 + 60),
  });

  const parsed = batchOutputSchema.safeParse(json);
  const bySeq = new Map();
  if (parsed.success) {
    for (const item of parsed.data.items) {
      bySeq.set(item.seq, item.line);
    }
  }

  for (const ball of balls) {
    const candidate = bySeq.get(ball.seq);
    if (candidate && isCommentaryGrounded(candidate, ball)) {
      results.set(ball.seq, { commentary: candidate, source: 'llm' });
    } else {
      results.set(ball.seq, {
        commentary: buildFallbackCommentary(ball),
        source: 'fallback',
      });
    }
  }

  return results;
}
