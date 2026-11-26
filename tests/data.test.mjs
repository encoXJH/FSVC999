// tests/data.test.mjs — T02-A 数据自洽性校验
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/layout.js';
import { PACKAGES, PHASES, PHASE_ORDER, validateCoverage } from '../src/game/data/packages.js';
import { CLIMATE, WEATHER } from '../src/game/data/climate.js';
import { WEATHER_SCRIPT } from '../src/game/data/weather-script.js';
import { ACHIEVEMENTS } from '../src/game/data/achievements.js';
import { PKG_ALIASES, GROUP_ALIASES } from '../src/game/data/aliases.js';

test('58+ buildings each belong to exactly one package', () => {
  const r = validateCoverage();
  assert.ok(r.ok, r.error);
  // layout.js 有 69 个对象（含连接体），允许有未覆盖的（如 nw_link 等已归入 P06）
  console.log(`  coverage: ${r.covered}/${r.total}, uncovered: ${r.uncovered.join(', ') || 'none'}`);
});

test('package prereqs reference existing packages, no cycles', () => {
  const ids = new Set(Object.keys(PACKAGES));
  // 拓扑排序检查循环
  const visited = new Set(), stack = new Set();
  function visit(id) {
    if (stack.has(id)) throw new Error(`cycle at ${id}`);
    if (visited.has(id)) return;
    stack.add(id);
    // 从 prereq 源码里提取引用的包号
    const src = PACKAGES[id].prereq.toString();
    for (const m of src.matchAll(/P\d{2}/g)) {
      assert.ok(ids.has(m[0]), `${id} references unknown ${m[0]}`);
      if (m[0] !== id) visit(m[0]);
    }
    stack.delete(id);
    visited.add(id);
  }
  for (const id of ids) visit(id);
});

test('package phases are valid and in order', () => {
  const validPhases = new Set(['SITE', 'EX', 'FD', 'ST', 'TR', 'FA', 'OUT']);
  for (const pkg of Object.values(PACKAGES)) {
    for (const p of pkg.phases) {
      assert.ok(validPhases.has(p), `${pkg.id} has invalid phase ${p}`);
      assert.ok(PHASES[p], `${pkg.id} phase ${p} not in PHASES`);
    }
    // 顺序必须递增
    const indices = pkg.phases.map((p) => PHASE_ORDER.indexOf(p));
    for (let i = 1; i < indices.length; i++) {
      assert.ok(indices[i] > indices[i - 1], `${pkg.id} phases out of order: ${pkg.phases.join(',')}`);
    }
    // wu 必须覆盖所有阶段
    for (const p of pkg.phases) {
      assert.ok(pkg.wu[p] > 0, `${pkg.id} missing wu for ${p}`);
    }
  }
});

test('climate table has 12 months', () => {
  assert.equal(CLIMATE.length, 13);  // null + 12 个月
  for (let m = 1; m <= 12; m++) {
    assert.ok(CLIMATE[m], `month ${m} missing`);
    assert.equal(CLIMATE[m].month, m);
  }
});

test('weather script dates in 1..1199', () => {
  for (const w of WEATHER_SCRIPT) {
    assert.ok(w.d0 >= 1 && w.d0 <= 1199, `d0 ${w.d0} out of range`);
    assert.ok(w.d1 >= w.d0 && w.d1 <= 1199, `d1 ${w.d1} out of range`);
    if (w.type) assert.ok(WEATHER[w.type], `unknown weather type ${w.type}`);
    if (w.forecast) assert.ok(WEATHER[w.forecast], `unknown forecast ${w.forecast}`);
  }
});

test('package aliases reference existing packages', () => {
  const ids = new Set(Object.keys(PACKAGES));
  for (const [pkg, aliases] of Object.entries(PKG_ALIASES)) {
    assert.ok(ids.has(pkg), `PKG_ALIASES has unknown ${pkg}`);
    assert.ok(aliases.length > 0, `${pkg} has no aliases`);
  }
  for (const [word, pkgs] of Object.entries(GROUP_ALIASES)) {
    for (const p of pkgs) assert.ok(ids.has(p), `GROUP_ALIASES "${word}" references unknown ${p}`);
  }
});

test('16 achievements match 03-DATA §11', () => {
  const expected = ['luban', 'zero_accident', 'on_semester', 'xiaoyu', 'well', 'clean_hands',
    'typhoon_x2', 'reunion', 'night_sparks', 'thrifty', 'one_sentence', 'listener',
    'hundred_days', 'comeback', 'master', 'stone'];
  assert.equal(ACHIEVEMENTS.length, 16);
  for (const k of expected) {
    assert.ok(ACHIEVEMENTS.find((a) => a.key === k), `missing achievement ${k}`);
  }
});
