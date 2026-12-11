// tests/bridge.test.mjs — 渲染桥接测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { targetVday, siteDay, stagger, smoothVday, envFromState, isNightShift } from '../src/game/visual-bridge.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { BUILDINGS } from '../src/layout.js';

const tb_s = BUILDINGS.find((b) => b.id === 'tb_s');
const gym = BUILDINGS.find((b) => b.id === 'gym');

test('vday is monotonically non-decreasing as package progresses', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  const def = PACKAGES.P02;
  let prev = -Infinity;
  // 模拟 P02 从 EX 到 FA 的完整过程
  for (let phaseIdx = 0; phaseIdx < def.phases.length; phaseIdx++) {
    for (let prog = 0; prog <= 100; prog += 10) {
      const pkg = { phaseIdx, prog: (def.wu[def.phases[phaseIdx]] || 100) * prog / 100, wait: 0, startDay: 10, doneDay: null };
      const v = targetVday(tb_s, pkg, def);
      assert.ok(v >= prev, `vday decreased: ${prev} -> ${v} at phase ${phaseIdx} prog ${prog}`);
      prev = v;
    }
  }
});

test('vday endpoints are correct', () => {
  const def = PACKAGES.P02;
  // 未开工
  assert.equal(targetVday(tb_s, { startDay: null }, def), tb_s.sched.ex0 - 1);
  // 完工
  assert.equal(targetVday(tb_s, { startDay: 10, doneDay: 100 }, def), 666);
  // EX 开始
  const exStart = targetVday(tb_s, { phaseIdx: 0, prog: 0, wait: 0, startDay: 10, doneDay: null }, def);
  assert.ok(Math.abs(exStart - tb_s.sched.ex0) < 1, `EX start ${exStart} should be ~${tb_s.sched.ex0}`);
});

test('stagger is in 0..1 and varies by building', () => {
  const b1 = BUILDINGS[0], b2 = BUILDINGS[1];
  const s1 = stagger(0.5, b1), s2 = stagger(0.5, b2);
  assert.ok(s1 >= 0 && s1 <= 1);
  assert.ok(s2 >= 0 && s2 <= 1);
  // 不同楼的错峰值应该不同
  assert.notEqual(s1, s2);
});

test('siteDay segments are correct', () => {
  const state = createState(1);
  // P01 未开工
  assert.ok(siteDay(state) < 40, 'P01 not done, siteDay < 40');
  // P01 完成，无室外
  state.packages.P01.doneDay = 10;
  const sd1 = siteDay(state);
  assert.ok(sd1 >= 40 && sd1 <= 500, `P01 done, siteDay ${sd1} in 40..500`);
  // 全部完工
  for (const [id, pkg] of Object.entries(state.packages)) {
    pkg.doneDay = 100;
    pkg.wuDone = Object.values(PACKAGES[id].wu).reduce((a, b) => a + b, 0);
  }
  const sd2 = siteDay(state);
  assert.ok(sd2 >= 500 && sd2 <= 630, `all done, siteDay ${sd2} in 500..630`);
});

test('阶段工作量修正同步影响虚拟日和场地总进度', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 10;
  const def = PACKAGES.P02;
  const pkg = state.packages.P02;
  pkg.startDay = 10;
  pkg.phaseIdx = def.phases.indexOf('EX');
  pkg.prog = (def.wu.EX || 1) * 0.5;
  pkg.wuDone = pkg.prog;
  const baseVday = targetVday(tb_s, pkg, def);
  const baseSiteDay = siteDay(state);
  pkg.wuDelta = { EX: (def.wu.EX || 1) * 2 };
  assert.ok(targetVday(tb_s, pkg, def) < baseVday);
  assert.ok(siteDay(state) < baseSiteDay);
});

test('smoothVday converges to target', () => {
  let v = 0;
  for (let i = 0; i < 100; i++) v = smoothVday(v, 100, 0.1);
  assert.ok(Math.abs(v - 100) < 1, `smoothVday ${v} should converge to 100`);
});

test('gym truss phase uses truss schedule', () => {
  const def = PACKAGES.P12;
  const pkg = { phaseIdx: 3, prog: 30, wait: 0, startDay: 10, doneDay: null };  // TR 阶段，50% 进度
  const v = targetVday(gym, pkg, def);
  assert.ok(v >= gym.truss.d0 && v <= gym.truss.d1, `gym TR vday ${v} in truss range`);
});

test('夜班：每 4 天一个夜景日，画面参数跟着它走', () => {
  const state = createState(1);
  state.policies.shift = 'night';
  for (const day of [4, 8, 12]) { state.day = day; assert.equal(isNightShift(state), true); }
  for (const day of [1, 5, 6, 7]) { state.day = day; assert.equal(isNightShift(state), false); }
  state.day = 8;
  assert.equal(envFromState(state, 0).night, 1);
  state.policies.shift = 'normal';
  assert.equal(isNightShift(state), false);
  assert.equal(envFromState(state, 0).night, 0);
});
