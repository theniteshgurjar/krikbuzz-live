/**
 * Deterministic baseline abuse/profanity/threat filter.
 * Runs synchronously as a fast pre-screen AND as fallback policy only when
 * AI_PROVIDER=disabled (clearly tagged provider: "baseline_rule_filter").
 * When an LLM provider is configured (Phase 6), LLM moderation handles nuanced
 * context and fails closed (HTTP 503) if the provider is unavailable.
 */
const BLOCKED_PATTERNS = [
  { category: 'threat', regex: /\b(kill you|murder you|bomb|shoot you|i will hurt you|die you)\b/i },
  { category: 'hate', regex: /\b(racial slur|subhuman|go back to where you came)\b/i },
  {
    category: 'harassment',
    regex: /\b(idiot|moron|stupid bastard|loser idiot|shut up bitch|fuck you|f\*\*k you|asshole|piece of shit|bitch|bastard|slur)\b/i,
  },
  { category: 'profanity', regex: /\b(fuck|shit|motherfucker|dickhead|cunt|bullshit)\b/i },
];

export function checkBaselineModeration(text) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        allowed: false,
        category: rule.category,
        reason: `Message blocked for ${rule.category}`,
        provider: 'baseline_rule_filter',
      };
    }
  }
  return {
    allowed: true,
    category: 'clean',
    reason: 'No policy violations detected',
    provider: 'baseline_rule_filter',
  };
}
