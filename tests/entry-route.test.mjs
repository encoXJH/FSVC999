import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEntry } from '../src/game/entry-route.js';

for (const [search, key, value] of [
  ['?mode=viewer', 'mode', 'viewer'], ['?mode=film&t=60', 'mode', 'film'],
  ['?chapter=finale', 'chapter', 'finale'], ['?continue=1', 'continue', '1'], ['?new=1', 'new', '1'],
]) {
  test(`${search} 主动打开时照常进入，刷新回主页并保留种子`, () => {
    const query = `${search}&seed=123`;
    const navigated = resolveEntry(query, 'navigate');
    assert.equal(navigated.params.get(key), value);
    assert.equal(navigated.nextSearch, 'seed=123');
    const reloaded = resolveEntry(query, 'reload');
    assert.equal(reloaded.params.has(key), false);
    assert.equal(reloaded.params.get('seed'), '123');
  });
}

test('未指定动作时直接展示主页，调试和演示仍可刷新复现', () => {
  assert.equal(resolveEntry('', 'navigate').nextSearch, null);
  assert.equal(resolveEntry('', 'navigate').params.size, 0);
  const debug = resolveEntry('?debug=1&jump=300', 'reload');
  assert.equal(debug.nextSearch, null);
  assert.equal(debug.params.get('jump'), '300');
  assert.equal(resolveEntry('?demo=1', 'reload').params.get('demo'), '1');
});
