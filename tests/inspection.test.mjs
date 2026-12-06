// 巡检找茬（T24）：找到几处、换算成原 E15 的哪个选项
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { applyChoice } from '../src/game/events.js';
import { INSPECTION_HAZARDS, INSPECTION_FULL, INSPECTION_PARTIAL, INSPECTION_RESULT, INSPECTION_SECONDS } from '../src/game/data/config.js';
import { startInspection, findHazard, isFound, inspectionProgress, inspectionResult } from '../src/game/inspection.js';

const targets = (n = INSPECTION_HAZARDS) => Array.from({ length: n }, (_, i) => ({ id: `hazard${i}`, kind: ['edge', 'box', 'helmet', 'rebar', 'ladder', 'fire'][i % 6] }));

test('找到一处算一处；重复点、点错不算', () => {
  const s = startInspection(targets());
  assert.equal(findHazard(s, 'hazard0'), true);
  assert.equal(findHazard(s, 'hazard0'), false, '重复点');
  assert.equal(findHazard(s, 'nope'), false);
  assert.equal(findHazard(null, 'hazard0'), false);
  assert.equal(isFound(s, 'hazard0'), true);
  assert.equal(isFound(s, 'hazard1'), false);
  assert.deepEqual(s.found, ['hazard0']);
});

test('进度：已找到、总数、还剩哪些', () => {
  const s = startInspection(targets());
  findHazard(s, 'hazard2');
  const p = inspectionProgress(s);
  assert.equal(p.found, 1);
  assert.equal(p.total, INSPECTION_HAZARDS);
  assert.equal(p.left.length, INSPECTION_HAZARDS - 1);
  assert.equal(p.left.includes('hazard2'), false);
});

test('换算：找到 5 处以上 = 全部整改（A），2–4 处 = 先改最要紧的（B），更少 = 压下（C）', () => {
  const withFound = (n) => { const s = startInspection(targets()); for (let i = 0; i < n; i++) findHazard(s, `hazard${i}`); return inspectionResult(s); };
  assert.equal(withFound(6), 'A');
  assert.equal(withFound(5), 'A');
  assert.equal(withFound(4), 'B');
  assert.equal(withFound(2), 'B');
  assert.equal(withFound(1), 'C');
  assert.equal(withFound(0), 'C');
  assert.deepEqual(INSPECTION_RESULT, { full: 'A', partial: 'B', none: 'C' });
  assert.ok(INSPECTION_FULL > INSPECTION_PARTIAL && INSPECTION_PARTIAL > 0);
});

test('结果对应的原选项效果：全部整改涨安全、压下扣安全', () => {
  const settle = (found) => {
    const state = createState(1);
    state.events.active = 'E15';
    const s = startInspection(targets());
    for (let i = 0; i < found; i++) findHazard(s, `hazard${i}`);
    const before = state.metrics.safety;
    const r = applyChoice(state, 'E15', inspectionResult(s));
    return { ok: r.ok, safety: state.metrics.safety - before, cash: Math.round(state.cash - createState(1).cash), active: state.events.active };
  };
  assert.deepEqual(settle(6), { ok: true, safety: 10, cash: -100, active: null });
  assert.deepEqual(settle(3), { ok: true, safety: 4, cash: -40, active: null });
  assert.deepEqual(settle(0), { ok: true, safety: -5, cash: 0, active: null });
});

test('限时 90 秒；目标不足 6 处时按实际数量算', () => {
  assert.equal(INSPECTION_SECONDS, 90);
  const s = startInspection(targets(3));
  for (const t of s.targets) findHazard(s, t.id);
  assert.equal(inspectionProgress(s).found, 3);
  assert.equal(inspectionResult(s), 'B');
  assert.deepEqual(startInspection([]).targets, []);
  assert.equal(inspectionResult(startInspection([])), 'C');
});
