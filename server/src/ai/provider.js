import { logger } from '../utils/logger.js';

const DEFAULT_MODELS = {
  gemini: 'gemini-2.5-flash-lite',
  groq: 'llama-3.1-8b-instant',
  openrouter: 'google/gemini-2.5-flash-lite',
};

function extractJsonObject(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    throw new Error('LLM returned an empty response');
  }
  // Strip optional markdown code fences if a model ignores strict JSON mode.
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('LLM response was not valid JSON');
  }
}

/**
 * Provider-agnostic LLM client using native fetch + AbortController timeouts.
 * Zero vendor SDK lock-in; switches cleanly between gemini, groq, openrouter, or disabled.
 */
export function createAiProvider(env = {}, { fetchImpl = globalThis.fetch } = {}) {
  const providerName = (env.AI_PROVIDER || 'disabled').toLowerCase();
  const apiKey = env.AI_API_KEY || '';
  const model = env.AI_MODEL || DEFAULT_MODELS[providerName] || '';
  const defaultTimeoutMs = env.AI_TIMEOUT_MS || 8000;

  const isEnabled = providerName !== 'disabled' && Boolean(apiKey);

  if (providerName !== 'disabled' && !apiKey) {
    logger.warn(
      { providerName },
      'AI_PROVIDER is set but AI_API_KEY is missing; running in safe disabled/fallback mode',
    );
  }

  async function callWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        ...options,
        signal: controller.signal,
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`LLM HTTP ${response.status}: ${errText.slice(0, 180)}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    providerName: isEnabled ? providerName : 'disabled',
    model: isEnabled ? model : 'none',
    isEnabled,

    async generateJSON({ system, user, timeoutMs = defaultTimeoutMs, maxTokens = 400 }) {
      if (!isEnabled) {
        throw new Error('AI provider is disabled');
      }

      const startedAt = Date.now();
      let rawText = '';

      if (providerName === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const body = {
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
            maxOutputTokens: maxTokens,
          },
        };
        const data = await callWithTimeout(
          url,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              // Send key via header rather than URL query parameter to avoid URL log leaks.
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(body),
          },
          timeoutMs,
        );
        rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        // OpenAI-compatible chat completions (Groq & OpenRouter)
        const url =
          providerName === 'groq'
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://openrouter.ai/api/v1/chat/completions';

        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        };
        if (providerName === 'openrouter') {
          headers['X-Title'] = 'Krikbuzz Live';
        }

        const data = await callWithTimeout(
          url,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model,
              temperature: 0.2,
              max_tokens: maxTokens,
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: user },
              ],
            }),
          },
          timeoutMs,
        );
        rawText = data?.choices?.[0]?.message?.content || '';
      }

      const json = extractJsonObject(rawText);
      return {
        json,
        provider: providerName,
        model,
        latencyMs: Date.now() - startedAt,
      };
    },
  };
}
