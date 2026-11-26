import test from 'node:test';
import assert from 'node:assert/strict';
import { runBot } from './helpers/bot.mjs';

test('balanced 10 个种子的平均竣工日保持在 880–980 天', () => {
  const results = Array.from({ length: 10 }, (_, i) => runBot('balanced', i + 1));
  const mean = results.reduce((sum, result) => sum + result.finishDay, 0) / results.length;
  assert.ok(mean >= 880 && mean <= 980, `平均竣工日 ${mean.toFixed(1)} 不在 880–980 天内`);
});
