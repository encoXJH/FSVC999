// tests/scoring.test.mjs — 计分与结局测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { computeScore, grade, ending } from '../src/game/scoring.js';
import { SCORE, SEMESTER_DAY, DEADLINE } from '../src/game/data/config.js';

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
  // 评级线是数据（03-DATA §10）：每档的线上归上一档，线下归下一档
  assert.equal(grade(SCORE.gradeS), 'S');
  assert.equal(grade(SCORE.gradeS - 1), 'A');
  assert.equal(grade(SCORE.gradeA), 'A');
  assert.equal(grade(SCORE.gradeA - 1), 'B');
  assert.equal(grade(SCORE.gradeB), 'B');
  assert.equal(grade(SCORE.gradeB - 1), 'C');
  assert.equal(grade(SCORE.gradeC), 'C');
  assert.equal(grade(SCORE.gradeC - 1), 'D');
  assert.equal(grade(1000), 'S');
  assert.equal(grade(0), 'D');
});

// 结局线和评级线是同一条：S 结局读 SCORE.gradeS，A 结局读 SCORE.gradeA（原来写死 900 / 650，S 永不出现）
function finished(day, score) {
  const state = createState(1);
  state.milestones.M4 = { done: true, day, onTime: day <= DEADLINE };
  state.metrics.quality = 95;
  state.acc.moraleSum = 90 * day;
  state.acc.days = day;
  state.received = state.contract * 0.97;
  state.spent = { material: 5000, labor: 3000, equip: 500, overhead: 500, policy: 200, event: 0, penalty: 0, interest: 0 };
  for (const n of Object.values(state.npcs)) n.aff = 70;
  // 把总分凑到指定值：先按实际竣工日算出工期分，其余（质量分 250 封顶）用质量补
  state.metrics.quality = 0;
  const fixed = computeScore(state).total;
  state.metrics.quality = Math.max(0, Math.min(100, 60 + 32 * (score - fixed) / SCORE.qualityMax));
  return state;
}

test('S 结局的分数线和评级 S 是同一条；差一分就不是 S', () => {
  const at = (score) => { const s = finished(880, score); s.cash = 5000; return s; };
  assert.equal(computeScore(at(SCORE.gradeS)).total, SCORE.gradeS, '凑出来的分数正好在 S 线上');
  assert.equal(ending(at(SCORE.gradeS)).id, 'S');
  assert.equal(ending(at(SCORE.gradeS - 1)).id, 'A', '差一分：第 916 天前竣工但分数不够，是 A');
});

test('S 结局还要求第 916 天前竣工；过了这一天分数再高也是 A', () => {
  const state = finished(SEMESTER_DAY, SCORE.gradeS);
  state.cash = 5000;
  assert.equal(ending(state).id, 'A');
  const late = finished(DEADLINE + 1, SCORE.gradeS);
  late.cash = 5000;
  assert.equal(ending(late).variant, 'late');
});

test('A 结局的分数线和评级 A 是同一条；差一分就是 B-低分', () => {
  const at = (score) => { const s = finished(950, score); s.cash = 5000; return s; };
  assert.equal(computeScore(at(SCORE.gradeA)).total, SCORE.gradeA);
  assert.equal(ending(at(SCORE.gradeA)).id, 'A');
  assert.equal(ending(at(SCORE.gradeA - 1)).variant, 'low');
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
