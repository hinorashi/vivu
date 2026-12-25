// Token usage across OpenAI Responses, Chat Completions (incl. Gemini's OpenAI endpoint), Embeddings
// and Gemini's native generateContent (usageMetadata).

const tokenCount = value => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
};

/**
 * @param {any} data provider JSON response
 * @returns {{ inputTokens: number, outputTokens: number }}
 */
export function readTokenUsage(data) {
  const gemini = data?.usageMetadata;
  if (gemini) {
    const inputTokens = tokenCount(gemini.promptTokenCount) + tokenCount(gemini.toolUsePromptTokenCount);
    const reported = tokenCount(gemini.candidatesTokenCount) + tokenCount(gemini.thoughtsTokenCount);
    const fromTotal = tokenCount(gemini.totalTokenCount) - inputTokens;
    return { inputTokens, outputTokens: Math.max(reported, fromTotal, 0) };
  }
  const usage = data?.usage ?? {};
  const inputTokens = tokenCount(usage.input_tokens ?? usage.prompt_tokens);
  const reported = tokenCount(usage.output_tokens ?? usage.completion_tokens);
  // Some providers leave thinking tokens out of completion_tokens but bill them inside total_tokens.
  const fromTotal = tokenCount(usage.total_tokens) - inputTokens;
  return { inputTokens, outputTokens: Math.max(reported, fromTotal, 0) };
}

/**
 * Parses a USD-per-million-tokens price; empty or invalid means "not configured".
 * @param {string | undefined | null} raw
 * @returns {number | null}
 */
export function parsePrice(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const price = Number(String(raw).trim());
  return Number.isFinite(price) && price >= 0 ? price : null;
}

/**
 * @param {{ inputTokens: number, outputTokens: number }} usage
 * @param {{ input: number | null, output?: number | null }} prices USD per 1M tokens
 * @returns {number | null} null when a needed price is missing
 */
export function estimateCostUsd({ inputTokens, outputTokens }, { input, output = null }) {
  if (input === null || (outputTokens > 0 && output === null)) return null;
  const cost = (inputTokens * input + outputTokens * (output ?? 0)) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
