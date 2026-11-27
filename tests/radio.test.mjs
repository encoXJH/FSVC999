import { describe, it } from 'node:test';
import assert from 'node:assert';
import { radio } from '../src/game/ai/radio.js';
import { checkStatus, setAiMode } from '../src/game/ai/llm.js';
import { createState } from '../src/game/state.js';

async function runOnline(t, input, payload, state = createState(1, '测试')) {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    setAiMode('offline');
  });
  globalThis.fetch = async (url, options = {}) => {
    if (url === '/api/llm/status') return { json: async () => ({ online: true }) };
    const body = JSON.parse(options.body);
    if (body.kind === 'radio') return { json: async () => ({ ok: true, content: JSON.stringify(payload) }) };
    return { json: async () => ({ ok: false, error: '测试回退' }) };
  };
  setAiMode('auto');
  assert.equal(await checkStatus(), true);
  return { state, result: await radio(state, input) };
}

function payload(actions) {
  return { actions, speaker: 'li', reply: '在线回话', clarify: null };
}

describe('radio 在线 action 预校验', () => {
  it('非法 action 单独丢弃，合法指令仍执行', async (t) => {
    const { state, result } = await runOnline(t, '招两个土方队', payload([
      { op: 'hire', trade: 'structure', n: 3 },
      { op: 'hire', trade: 'earth', n: 'bad' },
    ]));
    assert.equal(state.crews.structure.incoming.reduce((sum, item) => sum + item.n, 0), 3);
    assert.equal(state.crews.earth.incoming.reduce((sum, item) => sum + item.n, 0), 0);
    assert.ok(Number.isFinite(state.cash));
    assert.deepEqual(result.actions, [{ op: 'hire', trade: 'structure', n: 3 }]);
  });

  it('dismiss 未知工种被丢弃且不抛错', async (t) => {
    const state = createState(1, '测试');
    state.crews.earth.n = 2;
    const { result } = await runOnline(t, '撤掉一个土方队', payload([
      { op: 'dismiss', trade: 'unknown', n: 1 },
    ]), state);
    assert.equal(state.crews.earth.n, 2);
    assert.deepEqual(result.actions, []);
  });

  it('talk 非法 npc 被丢弃且不进入聊天', async (t) => {
    const { state, result } = await runOnline(t, '阿芳，最近伙食怎么样', payload([
      { op: 'talk', npc: 'unknown', topic: '伙食' },
    ]));
    assert.equal(result.speaker, 'li');
    assert.deepEqual(result.actions, []);
    assert.equal(state.npcs.fang.talks, 0);
  });

  it('actions 超过 6 条时整组回退', async (t) => {
    const actions = Array.from({ length: 7 }, () => ({ op: 'hire', trade: 'structure', n: 1 }));
    const { state, result } = await runOnline(t, '招两个土方队', payload(actions));
    assert.equal(state.crews.structure.incoming.length, 0);
    assert.equal(state.crews.earth.incoming.reduce((sum, item) => sum + item.n, 0), 2);
    assert.deepEqual(result.actions, [{ op: 'hire', trade: 'earth', n: 2 }]);
  });

  it('解析成功但执行失败不计入有效指令', async () => {
    const state = createState(1);
    state.crews.earth.n = 6;
    setAiMode('offline');
    const result = await radio(state, '招一个土方队');
    assert.equal(result.valid, false);
    assert.equal(result.executed, 0);
  });

  it('在线数值必须是协议范围内的整数', async (t) => {
    const { state, result } = await runOnline(t, '招两个土方队', payload([
      { op: 'hire', trade: 'earth', n: 1.5 },
    ]));
    assert.equal(state.crews.earth.incoming.reduce((sum, item) => sum + item.n, 0), 0);
    assert.deepEqual(result.actions, []);
  });

  it('离线问局势只回正式答复，建议不会自行执行', async () => {
    setAiMode('offline');
    const state = createState(1);
    const advice = await radio(state, '李工，现在最卡的是哪里？');
    assert.equal(advice.speaker, 'li');
    assert.ok(advice.valid);
    assert.match(advice.text, /场地准备.*没有土方队/);
    assert.doesNotMatch(advice.text, /没听清|暂无|。。/);
    assert.deepEqual(advice.suggestions[0].actions, [{ op: 'hire', trade: 'earth', n: 2 }]);
    assert.equal(state.crews.earth.incoming.length, 0);

    await radio(state, '招两个土方队');
    const waiting = await radio(state, '李工，现在最卡的是哪里？');
    assert.match(waiting.text, new RegExp(`土方队.*第 ${state.crews.earth.incoming[0].arrive} 天进场`));
    assert.ok(waiting.suggestions.every((option) => !option.actions.some((action) => action.op === 'hire' && action.trade === 'earth')));
  });

  it('在线解析的问局势文本由真正的分析替换', async (t) => {
    const { result } = await runOnline(t, '最卡的是哪里？', payload([{ op: 'ask_advice' }]));
    assert.match(result.text, /场地准备.*土方队/);
    assert.doesNotMatch(result.text, /在线回话|没听清/);
  });

  it('clarify 存在时不执行任何在线指令', async (t) => {
    const { state, result } = await runOnline(t, '教学楼优先', {
      ...payload([{ op: 'set_priority', pkg: 'P02', level: 'high' }]),
      clarify: '你说的是哪一栋楼？',
    });
    assert.equal(state.packages.P02.priority, 'normal');
    assert.deepEqual(result.actions, []);
    assert.equal(result.text, '你说的是哪一栋楼？');
  });
});
