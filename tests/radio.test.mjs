import { describe, it } from 'node:test';
import assert from 'node:assert';
import { radio } from '../src/game/ai/radio.js';
import { createState } from '../src/game/state.js';

describe('本地对讲指令与建议', () => {
  it('解析成功但执行失败不计入有效指令', async () => {
    const state = createState(1);
    state.crews.earth.n = 6;
    const result = await radio(state, '招一个土方队');
    assert.equal(result.valid, false);
    assert.equal(result.executed, 0);
  });

  it('离线问局势只回正式答复，建议不会自行执行', async () => {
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

  it('明确招工使用本地命令，遇到不明确的队伍不擅自执行', async () => {
    const state = createState(1);
    assert.equal((await radio(state, '招两个土方队')).executed, 1);
    assert.equal(state.crews.earth.incoming[0].n, 2);
    const before = JSON.stringify(state.crews);
    assert.equal((await radio(state, '帮我招几个队伍')).executed, 0);
    assert.equal(JSON.stringify(state.crews), before);
  });
});
