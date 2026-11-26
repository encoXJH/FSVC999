// tests/sim.test.mjs — 模拟核心测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { runBot } from './helpers/bot.mjs';

test('1200 days random bot produces no NaN', () => {
  const state = createState(42);
  // 简单随机策略：每 30 天招一队
  for (let d = 0; d < 1200 && state.phase === 'play'; d++) {
    if (state.day % 30 === 1) {
      const trades = ['earth', 'structure', 'finish'];
      const t = trades[Math.floor(Math.random() * 3)];
      if (state.crews[t].n < 10) {
        state.cash -= 10;
        state.crews[t].incoming.push({ arrive: state.day + 5, n: 1 });
      }
    }
    stepDay(state);
    assert.ok(!Number.isNaN(state.cash), `cash NaN at day ${state.day}`);
    assert.ok(!Number.isNaN(state.metrics.morale), `morale NaN at day ${state.day}`);
    assert.ok(!Number.isNaN(state.metrics.quality), `quality NaN at day ${state.day}`);
  }
});

test('prereq dependencies are respected', () => {
  const state = createState(1);
  // P02 需要 P01 完成
  state.crews.structure.n = 10;
  state.crews.earth.n = 4;
  // P01 未完成时，P02 不应该被分配
  let assignments = null;
  // 通过 stepDay 间接验证：P02 的 prog 应该保持 0
  for (let i = 0; i < 10; i++) stepDay(state);
  assert.equal(state.packages.P02.prog, 0, 'P02 should not start before P01 done');
});

test('milestone M1 triggers when all FD done', () => {
  const state = createState(1);
  // 手动设置所有建筑包 FD 完成
  const buildingPkgs = ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14'];
  for (const id of buildingPkgs) {
    const def = PACKAGES[id];
    const fdIdx = def.phases.indexOf('FD');
    state.packages[id].phaseIdx = fdIdx + 1;
    state.packages[id].startDay = 10;
  }
  state.packages.P01.doneDay = 1;
  stepDay(state);
  assert.ok(state.milestones.M1.done, 'M1 should be done');
  assert.ok(state.milestones.M1.onTime, 'M1 should be on time (day 2)');
});

test('progress payment every 30 days', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  state.crews.structure.n = 10;
  state.crews.earth.n = 4;
  state.cranes.n = 10;
  const cashBefore = state.cash;
  for (let i = 0; i < 30; i++) stepDay(state);
  // 第 30 天应该有进度款
  assert.ok(state.received > 15204 - 3000, `should have received progress payment, got ${state.received}`);
});

test('58 buildings mapped to packages', async () => {
  const { validateCoverage } = await import('../src/game/data/packages.js');
  const r = validateCoverage();
  assert.ok(r.ok, r.error);
  assert.ok(r.uncovered.length === 0, `uncovered: ${r.uncovered.join(', ')}`);
});
