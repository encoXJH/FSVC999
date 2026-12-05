import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { check, applyChoice, getActiveEvent } from '../src/game/events.js';
import { setSteward, stewardBriefing, stewardOn, stewardTick } from '../src/game/steward.js';
import { radio } from '../src/game/ai/radio.js';
import { serializeState, deserializeState } from '../src/game/save.js';

function during(day) {
  const state = createState(7);
  state.day = day;
  // 模拟有几条普通通知积压的对局。
  state.events.queue = ['E05', 'E13', 'E16'];
  return state;
}

test('关键节点抢在普通待办之前，但不覆盖活跃事件或自动选方案', () => {
  for (const [day, id, recommended] of [[147, 'E04', 'A'], [330, 'E08', 'B'], [510, 'E17', 'A'], [685, 'E08', 'B']]) {
    const state = during(day);
    const cash = state.cash;
    setSteward(state, true);
    check(state);
    assert.equal(state.events.active, id);
    assert.deepEqual(state.events.queue.slice(0, 3), ['E05', 'E13', 'E16']);
    assert.equal(state.cash, cash);
    const event = getActiveEvent(state);
    assert.equal(event.options.length, 3);
    assert.equal(stewardBriefing(state, event).recommendedKey, recommended);
    stewardTick(state);
    assert.equal(state.events.active, id);
    assert.equal(state.events.lastChoices[id], undefined);
    assert.equal(state.emergency.typhoonPrepFor, null);
    assert.equal(state.flags.reunion, undefined);
    setSteward(state, false);
    assert.deepEqual(stewardBriefing(state, event), { advice: '', recommendedKey: null });
    assert.equal(state.events.active, id);
  }
  const state = during(147);
  state.events.active = 'E03';
  check(state);
  assert.equal(state.events.active, 'E03');
  assert.ok(state.events.queue.includes('E04'));
  assert.ok(applyChoice(state, 'E03', 'A').ok);
  check(state);
  assert.equal(state.events.active, null);
  state.day++;
  check(state);
  assert.equal(state.events.active, 'E04');
});

test('待决定可读档，第二个春节按同一规则再次拍板，不能重复付费', () => {
  let state = during(330);
  setSteward(state, true);
  check(state);
  state = deserializeState(serializeState(state));
  assert.equal(stewardOn(state), true);
  assert.equal(getActiveEvent(state).id, 'E08');
  const cash = state.cash;
  assert.equal(applyChoice(state, 'E08', 'B').decision, '轮流返乡');
  assert.equal(state.cash, cash - 80);
  assert.equal(applyChoice(state, 'E08', 'B').ok, false);
  assert.equal(state.cash, cash - 80);
  state.day = 685;
  check(state);
  assert.equal(getActiveEvent(state).id, 'E08');
  assert.match(getActiveEvent(state).text, /又是一年/);
  assert.ok(applyChoice(state, 'E08', 'A').ok);
  assert.equal(state.flags.reunion, true);
});

test('对讲关键决定只认明确答复；旧联网标记也不能发请求或代选', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('不应请求网络'); });
  const state = during(147);
  state.aiOnline = true;
  check(state);
  const before = serializeState(state);
  for (const input of ['李工你决定', '全面防台怎么样？', '别选 A，先看看', '选 A 还是 B', '只降塔吊之后还能抢工吗']) {
    assert.equal((await radio(state, input)).valid, false, input);
    assert.equal(serializeState(state), before);
  }
  // "第二个"指界面上的第二个按钮；选项顺序由规则层轮换，这里按显示顺序取它的键
  const shown = getActiveEvent(state);
  const second = shown.options[1].key;
  assert.equal(shown.options.map((option) => option.key).join(''), ['B', 'C', 'A'].join(''), '显示顺序应与数据顺序不同');
  const reply = await radio(state, '就第二个吧');
  assert.equal(reply.valid, true);
  assert.equal(state.flags.typhoon1, second === 'A' ? 'full' : second === 'B' ? 'partial' : 'none');
  assert.match(reply.text, /经理已拍板/);
  assert.equal(fetch.mock.callCount(), 0);
});
