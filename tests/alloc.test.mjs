// tests/alloc.test.mjs — 分配器测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { allocate, canWork, craneCoeff } from '../src/game/alloc.js';

test('respects work face cap', () => {
  const state = createState(1);
  state.crews.earth.n = 10;  // 超过 P01 的 SITE 上限 4
  state.day = 1;
  const a = allocate(state);
  // P01 SITE 上限 4
  assert.ok((a.P01?.earth || 0) <= 4, `P01 earth ${a.P01?.earth} > 4`);
});

test('priority high gets crews first', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  state.crews.structure.n = 5;
  state.crews.earth.n = 4;
  state.packages.P02.priority = 'high';
  state.packages.P03.priority = 'normal';
  state.packages.P02.phaseIdx = 1;
  state.packages.P03.phaseIdx = 1;
  // P02 和 P03 都需要 structure，P02 优先
  const a = allocate(state);
  assert.equal(a.P02?.structure, 3);
  assert.equal(a.P03?.structure, 1);
});

test('locks are satisfied first', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  state.crews.structure.n = 8;
  // 让 P02 进入 FD 阶段（需要结构队）
  state.packages.P02.phaseIdx = 1;  // FD
  state.packages.P02.startDay = 10;
  state.packages.P02.locks.structure = 3;
  const a = allocate(state);
  assert.ok((a.P02?.structure || 0) >= 3, 'locked crews should be assigned');
});

test('locks cannot exceed the phase work face cap', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  state.packages.P03.phaseIdx = 1;
  state.packages.P03.startDay = 10;
  state.packages.P03.locks.structure = 5;
  state.crews.structure.n = 8;
  const a = allocate(state);
  assert.equal(a.P03?.structure, 1);
});

test('OUT uses finish crews when no earth crew is available', () => {
  const state = createState(1);
  for (const [id, pkg] of Object.entries(state.packages)) pkg.doneDay = id === 'P15' ? null : 1;
  state.flags.E21_done = true;
  state.packages.P15.startDay = 10;
  state.crews.finish.n = 4;
  const a = allocate(state);
  assert.equal(a.P15?.earth || 0, 0);
  assert.equal(a.P15?.finish, 3);
});

test('cranes allocated to ST phase by need', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  state.cranes.n = 10;
  // 让 P02 进入 ST 阶段
  state.packages.P02.phaseIdx = 2;  // ST
  state.packages.P02.startDay = 10;
  state.crews.structure.n = 5;
  const a = allocate(state);
  // P02 需要 4 台塔吊
  assert.ok((a.P02?.cranes || 0) <= 4, `P02 cranes ${a.P02?.cranes} > 4`);
});

test('P05 prerequisite remains satisfied after P02 leaves ST', () => {
  const state = createState(1);
  state.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('FA');
  state.packages.P02.prog = 0;
  assert.equal(canWork(state, 'P05'), true);
});

test('craneCoeff scales with got/need', () => {
  const state = createState(1);
  // P02 需要 4 台
  assert.ok(Math.abs(craneCoeff(state, 'P02', 4) - 1.0) < 0.01, 'full cranes should be ~1.0');
  assert.ok(Math.abs(craneCoeff(state, 'P02', 2) - 0.65) < 0.01, 'half cranes should be ~0.65');
  assert.ok(Math.abs(craneCoeff(state, 'P02', 0) - 0.3) < 0.01, 'no cranes should be 0.3');
});
