// tests/director.test.mjs — 导演张力与调度
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { computeTension, directorTick } from '../src/game/director.js';
import { createState } from '../src/game/state.js';

describe('director', () => {
  it('张力在 0–100，资金为负时 F=25', () => {
    const s = createState(1);
    s.cash = -1;
    const t = computeTension(s);
    assert.ok(t.T >= 0 && t.T <= 100);
    assert.equal(t.F, 25);
  });

  it('距上个事件不足 20 天不抽随机事件', () => {
    const s = createState(1);
    s.day = 100;
    s.events.recent = [{ id: 'E01', title: '开工', day: 95 }];
    assert.equal(directorTick(s), null);
    assert.equal(s.events.active, null);
  });

  it('满足间隔后从随机池抽事件', () => {
    const s = createState(1);
    s.day = 100;
    s.events.recent = [{ id: 'E01', title: '开工', day: 1 }];
    const r = directorTick(s);
    assert.ok(r && r.type === 'event');
    assert.ok(s.events.active.startsWith('R'));
  });

  it('AI 在线时只登记 pending，不同步调用 LLM', () => {
    const s = createState(1);
    // 找到会走 AI 分支的种子
    let found = false;
    for (let seed = 1; seed < 30 && !found; seed++) {
      const x = createState(seed);
      x.day = 100;
      x.aiOnline = true;
      x.events.recent = [{ id: 'E01', title: '开工', day: 1 }];
      const r = directorTick(x);
      if (r?.type === 'aiPending') {
        assert.ok(x.pendingAiEvent);
        assert.equal(x.events.active, null);
        found = true;
      }
    }
    assert.ok(found, '前 30 个种子应至少有一个走 AI 分支');
  });
});
