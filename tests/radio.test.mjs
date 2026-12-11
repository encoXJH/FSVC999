import { describe, it } from 'node:test';
import assert from 'node:assert';
import { radio } from '../src/game/ai/radio.js';
import { createState } from '../src/game/state.js';
import { REPLY_TEMPLATES } from '../src/game/data/text.js';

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

describe('对讲回话：负责这一块的工友用自己的话说', () => {
  it('招工、租塔吊、优先级：由对应的人说，带进场日和数量，不复述系统摘要', async () => {
    const state = createState(1);
    assert.deepEqual((await radio(state, '招两个土方队')).lines, [{ speaker: 'li', text: '收到，2 个土方队，第 6 天进场。' }]);
    assert.deepEqual((await radio(state, '租两台塔吊')).lines, [{ speaker: 'chen', text: '收到收到！2 台塔吊，第 6 天立起来！' }]);
    assert.deepEqual((await radio(state, '食堂优先')).lines, [{ speaker: 'li', text: '食堂 提到优先，人和塔吊先紧着它。' }]);
    // 同一句话有两个说法时，按这是第几次对讲交替
    state.stats.radioTotal = 2;
    assert.deepEqual((await radio(state, '招两个土方队')).lines, [{ speaker: 'li', text: '好，土方队 2 个，我去联系。' }]);
  });

  it('改政策：由管这件事的人评一句（04 §5.3）', async () => {
    const state = createState(1);
    assert.deepEqual((await radio(state, '开始加班')).lines, [{ speaker: 'li', text: '连轴转可以，但人不是机器。' }]);
    assert.deepEqual((await radio(state, '安全投入加强')).lines, [{ speaker: 'zhou', text: '谢谢经理！安全帽我全换新的。' }]);
    assert.deepEqual((await radio(state, '给大家加餐')).lines, [{ speaker: 'fang', text: '加餐！今晚红烧肉！' }]);
    assert.deepEqual([state.policies.shift, state.policies.safety, state.policies.meals], ['overtime', 'high', 'extra']);
  });

  it('办不了、没听懂、调速各有各的说法', async () => {
    const full = createState(1);
    full.crews.earth.n = 6;
    const fail = await radio(full, '招一个土方队');
    assert.equal(fail.valid, false);
    assert.deepEqual(fail.lines, [{ speaker: 'li', text: '经理，这个办不了：市场上土方队最多 6 个，现在已经有 6 个。' }]);
    assert.deepEqual((await radio(createState(1), '你好')).lines, [{ speaker: 'li', text: REPLY_TEMPLATES.unknown[0] }]);
    assert.deepEqual((await radio(createState(1), '暂停')).lines, [{ speaker: 'system', text: '时间：暂停。' }]);
  });

  it('一句话里指令多了：最多说 3 句，其余一句带过', async () => {
    const state = createState(1);
    const r = await radio(state, '招三个结构队，租两台塔吊，教学楼优先，食堂优先');
    assert.equal(r.executed, 4);
    assert.deepEqual(r.lines.slice(0, 3).map((line) => line.speaker), ['li', 'chen', 'li']);
    assert.equal(r.lines[3].text, '……都安排了。');
  });

  it('事件由回话的人说一句；喊人聊天由被叫到的人回答', async () => {
    const state = createState(1);
    state.events.active = 'E15';
    const answer = await radio(state, '选A');
    assert.equal(answer.valid, true);
    assert.deepEqual(answer.lines, [{ speaker: 'zhou', text: '（愣了一下）……谢谢。今晚我能睡个好觉了。' }]);
    assert.equal(state.events.active, null);
    const talk = await radio(state, '阿芳，最近伙食怎么样');
    assert.equal(talk.lines.length, 1);
    assert.equal(talk.lines[0].speaker, 'fang');
    assert.equal(state.npcs.fang.talks, 1);
  });

  it('对讲不改变随机数序列：玩家对讲多不多，不影响后面的天气和事故', async () => {
    const state = createState(4);
    const before = JSON.stringify(state.rng);
    for (const text of ['招两个土方队', '租两台塔吊', '食堂优先', '开始加班', '阿芳，最近伙食怎么样', '李工，现在最卡的是哪里？']) {
      await radio(state, text);
    }
    assert.equal(JSON.stringify(state.rng), before);
  });
});
