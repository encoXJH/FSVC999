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

  it('旧存档的联网和待生成标记既不改变本地事件，也不会卡住', () => {
    const state = createState(8);
    state.day = 100;
    const legacy = JSON.parse(JSON.stringify(state));
    legacy.aiOnline = true;
    legacy.pendingAiEvent = { day: 99 };
    assert.deepEqual(directorTick(legacy), directorTick(state));
    assert.deepEqual(legacy.rng, state.rng);
    assert.equal(legacy.events.active, state.events.active);
  });
});
