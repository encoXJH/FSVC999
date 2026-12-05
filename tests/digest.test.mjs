// tests/digest.test.mjs — digest 状态摘要测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { digest } from '../src/game/digest.js';
import { createState } from '../src/game/state.js';
import { advisor } from '../src/game/ai/advisor.js';

describe('digest', () => {
  it('第 300 天状态摘要长度 ≤ 1200 字', () => {
    const s = createState(1, '测试');
    s.day = 300;
    s.crews.structure.n = 6;
    s.crews.finish.n = 6;
    s.crews.earth.n = 3;
    s.cranes.n = 8;
    // 只写真实状态字段；摘要应自行推导阶段、进度和分配。
    s.packages.P01.doneDay = 1;
    s.packages.P02.phaseIdx = 2;
    s.packages.P02.prog = 345;
    s.packages.P02.wuDone = 685;
    s.packages.P02.startDay = 20;
    s.packages.P02.priority = 'high';
    s.packages.P06.phaseIdx = 2;
    s.packages.P06.prog = 43.2;
    s.packages.P06.wuDone = 228.2;
    s.packages.P06.startDay = 25;
    const text = digest(s);
    console.log(`digest 长度: ${text.length} 字`);
    console.log(text);
    assert.ok(text.length <= 1200, `长度 ${text.length} > 1200`);
    assert.ok(text.includes('P02教学主楼 主体46%'));
    assert.ok(text.includes('P06西北宿舍 主体12%'));
    assert.ok(!text.includes('undefined') && !text.includes('NaN'));
  });

  it('包含关键行', () => {
    const s = createState(1, '测试');
    s.day = 237;
    const text = digest(s);
    assert.ok(text.includes('第237/999天'), '应包含天数');
    assert.ok(text.includes('资金'), '应包含资金');
    assert.ok(text.includes('队伍'), '应包含队伍');
    assert.ok(text.includes('政策'), '应包含政策');
    assert.ok(text.includes('工程'), '应包含工程');
    assert.ok(text.includes('待处理事件'), '应包含待处理事件');
  });

  it('局势分析使用 metrics 和真实 ST 塔吊分配', async () => {
    const s = createState(7);
    s.day = 1000;
    s.metrics.morale = 40;
    s.metrics.safety = 50;
    s.packages.P01.doneDay = 1;
    s.packages.P02.phaseIdx = 2;
    s.packages.P02.startDay = 20;
    s.crews.structure.n = 5;
    s.crews.finish.n = 2;
    const result = await advisor(s);
    assert.ok(result.reply.includes('士气只有 40'));
    assert.ok(result.reply.includes('安全只有 50'));
    assert.ok(result.reply.includes('缺 4 台塔吊'));
    assert.ok(!result.reply.includes('undefined') && !result.reply.includes('NaN'));
  });
});

// T22：信任过低或验收卡住时，李工先说这件事
describe('advisor 信任提醒', () => {
  it('信任低于 20 时先提醒进度款要扣', async () => {
    const s = createState(1, '测试');
    s.day = 300;
    s.metrics.trust = 12;
    const result = await advisor(s);
    assert.match(result.reply, /建设方的信任只有 12/);
    assert.match(result.suggestions[0].text, /按期交付节点/);
  });

  it('验收卡在签字上时先说卡在哪、几天后复核', async () => {
    const s = createState(1, '测试');
    s.day = 910;
    s.metrics.trust = 15;
    s.flags.E26_hold = { reasons: ['trust'], since: 890 };
    s.flags.E26_passDay = 930;
    const result = await advisor(s);
    assert.match(result.reply, /竣工验收卡在签字上/);
    assert.match(result.suggestions[0].text, /20 天后复核/);
  });

  it('信任正常时不提这件事', async () => {
    const s = createState(1, '测试');
    s.day = 300;
    s.metrics.trust = 60;
    const result = await advisor(s);
    assert.doesNotMatch(result.reply, /信任/);
  });
});
