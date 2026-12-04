import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { deserializeState, serializeState } from '../src/game/save.js';
import { radio } from '../src/game/ai/radio.js';
import { advisor } from '../src/game/ai/advisor.js';
import { generateChronicle, generateStoneCandidates } from '../src/game/ai/chronicle.js';
import { buildEnding } from '../src/game/ending.js';

// 在线入口已撤下；保留等价的端到端断网回归而非模拟一次即成功的请求。
test('禁用全部网络后，对讲、聊天、建议、竣工纪念册和题字仍完整', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('network forbidden'); });
  const state = createState(5);
  const hire = await radio(state, '招两个土方队');
  assert.equal(hire.executed, 1);
  assert.equal(state.crews.earth.incoming[0].n, 2);
  const talk = await radio(state, '阿芳，最近伙食怎么样');
  assert.equal(talk.speaker, 'fang');
  assert.equal(state.npcs.fang.talks, 1);
  assert.match((await advisor(state)).reply, /土方队/);
  const content = buildEnding(state);
  assert.equal((await generateChronicle(state, content)).chronicle, content.chronicle);
  assert.equal((await generateStoneCandidates(state, content)).length, 3);
  assert.equal(fetch.mock.callCount(), 0);
});

test('读取旧档忽略联网标记和未发出的请求，保留实体记忆和经营状态', () => {
  const state = createState(20230301);
  state.day = 420;
  state.aiOnline = true;
  state.pendingAiEvent = { day: 419 };
  state.npcs.zhou.mem.push({ day: 12, text: '旧对局记忆', s: 1, w: 3 });
  const resumed = deserializeState(serializeState(state));
  assert.equal(resumed.day, 420);
  assert.equal(Object.hasOwn(resumed, 'pendingAiEvent'), false);
  assert.equal(Object.hasOwn(resumed, 'aiOnline'), false);
  assert.deepEqual(resumed.npcs.zhou.mem, state.npcs.zhou.mem);
});
