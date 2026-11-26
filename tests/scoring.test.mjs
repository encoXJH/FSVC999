// tests/scoring.test.mjs — 计分与结局测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { computeScore, grade, ending } from '../src/game/scoring.js';

test('score boundaries', () => {
  const state = createState(1);
  // 完美局：第 850 天竣工，质量 92，零事故，利润 12%，士气 90，好感 60
  state.milestones.M4 = { done: true, day: 850, onTime: true };
  state.metrics.quality = 92;
  state.metrics.morale = 90;
  state.acc.moraleSum = 90 * 900;
  state.acc.days = 900;
  state.received = state.contract * 0.97;
  state.spent = { material: 10000, labor: 5000, equip: 1000, overhead: 1000, policy: 500, event: 0, penalty: 0, interest: 0 };
  for (const n of Object.values(state.npcs)) n.aff = 60;
  const s = computeScore(state);
  assert.equal(s.duration, 300);
  assert.ok(s.quality >= 240, `quality ${s.quality} should be high`);
  assert.equal(s.safety, 200);
  assert.ok(s.cost >= 140, `cost ${s.cost} should be high`);
  assert.ok(s.total >= 900, `total ${s.total} should be >= 900 for S grade`);
});

test('grade thresholds', () => {
  assert.equal(grade(950), 'S');
  assert.equal(grade(850), 'A');
  assert.equal(grade(700), 'B');
  assert.equal(grade(550), 'C');
  assert.equal(grade(400), 'D');
});

test('ending priority: fail > C > S > A > B', () => {
  const state = createState(1);
  // 失败
  state.phase = 'failed';
  assert.equal(ending(state).id, 'fail');
  // C：受贿曝光
  state.phase = 'play';
  state.flags.bribe_exposed = true;
  state.milestones.M4 = { done: true, day: 900, onTime: true };
  assert.equal(ending(state).id, 'C');
  // S
  state.flags.bribe_exposed = false;
  state.accidents.major = 0;
  state.milestones.M4 = { done: true, day: 900, onTime: true };
  state.metrics.quality = 95;
  state.acc.moraleSum = 90 * 900;
  state.acc.days = 900;
  state.received = state.contract * 0.97;
  state.spent = { material: 5000, labor: 3000, equip: 500, overhead: 500, policy: 200, event: 0, penalty: 0, interest: 0 };
  for (const n of Object.values(state.npcs)) n.aff = 70;
  const e = ending(state);
  assert.ok(['S', 'A'].includes(e.id), `expected S or A, got ${e.id}`);
});

test('B ending variants', () => {
  const state = createState(1);
  // B-逾期
  state.milestones.M4 = { done: true, day: 1100, onTime: false };
  assert.equal(ending(state).variant, 'late');
  // B-低分
  state.milestones.M4 = { done: true, day: 950, onTime: true };
  state.metrics.quality = 50;
  state.accidents.light = 5;
  assert.equal(ending(state).variant, 'low');
});
