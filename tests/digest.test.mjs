// tests/digest.test.mjs — digest 状态摘要测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { digest } from '../src/game/digest.js';
import { createState } from '../src/game/state.js';

describe('digest', () => {
  it('第 300 天状态摘要长度 ≤ 1200 字', () => {
    const s = createState(1, '测试');
    s.day = 300;
    s.crews.structure.n = 6;
    s.crews.finish.n = 6;
    s.crews.earth.n = 3;
    s.cranes.n = 8;
    // 模拟一些包进行中
    s.packages.P02.progress = 0.46;
    s.packages.P02.phase = 'ST';
    s.packages.P02.assigned = { structure: 5 };
    s.packages.P02.cranesAssigned = 4;
    s.packages.P02.priority = 'high';
    s.packages.P06.progress = 0.12;
    s.packages.P06.phase = 'ST';
    s.packages.P06.assigned = { structure: 2 };
    s.packages.P06.cranesAssigned = 3;
    const text = digest(s);
    console.log(`digest 长度: ${text.length} 字`);
    console.log(text);
    assert.ok(text.length <= 1200, `长度 ${text.length} > 1200`);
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
});
