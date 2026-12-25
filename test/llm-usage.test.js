import assert from 'node:assert/strict';
import test from 'node:test';
import { estimateCostUsd, parsePrice, readTokenUsage } from '../supabase/functions/_shared/llm-usage.js';
import { summarizeLlmUsage } from '../src/visitor-domain.js';

test('LLM token usage reads Responses, Chat and thinking-in-total shapes', () => {
  assert.deepEqual(readTokenUsage({ usage: { input_tokens: 120, output_tokens: 30 } }), { inputTokens: 120, outputTokens: 30 });
  assert.deepEqual(readTokenUsage({ usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 170 } }), { inputTokens: 100, outputTokens: 70 });
  assert.deepEqual(readTokenUsage({ usage: { prompt_tokens: 8, total_tokens: 8 } }), { inputTokens: 8, outputTokens: 0 });
  assert.deepEqual(readTokenUsage({}), { inputTokens: 0, outputTokens: 0 });
  assert.deepEqual(readTokenUsage({ usageMetadata: {
    promptTokenCount: 900, toolUsePromptTokenCount: 100, candidatesTokenCount: 40, thoughtsTokenCount: 60, totalTokenCount: 1100
  } }), { inputTokens: 1000, outputTokens: 100 });
});

test('LLM cost is null until every needed price is set', () => {
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice('abc'), null);
  assert.equal(parsePrice('-1'), null);
  assert.equal(parsePrice(' 0.3 '), 0.3);
  assert.equal(estimateCostUsd({ inputTokens: 1_000_000, outputTokens: 500_000 }, { input: 0.3, output: 2.5 }), 1.55);
  assert.equal(estimateCostUsd({ inputTokens: 10, outputTokens: 5 }, { input: 0.3, output: null }), null);
  assert.equal(estimateCostUsd({ inputTokens: 2_000, outputTokens: 0 }, { input: 0.02 }), 0.00004);
});

test('LLM usage summary groups days by model and kind', () => {
  const { totals, rows } = summarizeLlmUsage([
    { day: '2026-12-25', kind: 'answer', provider: 'g.com', model: 'm', call_count: 3, failure_count: 1, input_tokens: 300, output_tokens: 90, cost_usd: '0.002', unpriced_call_count: 0, last_called_at: '2026-12-25T02:00:00Z' },
    { day: '2026-12-24', kind: 'answer', provider: 'g.com', model: 'm', call_count: 2, failure_count: 0, input_tokens: 200, output_tokens: 60, cost_usd: '0.001', unpriced_call_count: 1, last_called_at: '2026-12-24T02:00:00Z' },
    { day: '2026-12-25', kind: 'check', provider: 'g.com', model: 'm', call_count: 1, failure_count: 0, input_tokens: 10, output_tokens: 5, cost_usd: null, unpriced_call_count: 1 }
  ], '2026-12-25');
  assert.equal(rows.length, 2);
  assert.deepEqual({ ...rows[0] }, { provider: 'g.com', model: 'm', kind: 'answer', calls: 5, failures: 1, inputTokens: 500, outputTokens: 150, costUsd: 0.003, unpricedCalls: 1, lastCalledAt: '2026-12-25T02:00:00Z' });
  assert.equal(totals.calls, 6);
  assert.equal(totals.unpricedCalls, 2);
  assert.equal(totals.todayCostUsd, 0.002);
});
