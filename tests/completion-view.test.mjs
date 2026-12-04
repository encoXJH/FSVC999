import test from 'node:test';
import assert from 'node:assert/strict';
import { captureCampusComparison } from '../src/game/completion-view.js';
import { createState } from '../src/game/state.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { packageWu } from '../src/game/effects.js';
import { buildEnding } from '../src/game/ending.js';

test('成果对照用同一镜头与光照重绘两帧，只在真实竣工后采集', () => {
  const state = createState(1);
  const trace = [];
  let position, target;
  const building = { id: PACKAGES.P02.buildings[0], sched: { ex0: 27 } };
  const core = {
    camera: { aspect: 1.6, position: { set: (...v) => { position = v; } }, up: { set() {} }, lookAt: (...v) => { target = v; },
      updateProjectionMatrix() {}, updateMatrixWorld() {} },
    rain: { visible: true },
    renderer: { domElement: { toDataURL: () => `data:image/jpeg;base64,${trace.length}` } },
    applyEnvironment: () => ({ night: 0 }),
    updateScene(dayOf, _, env) { trace.push({ progress: dayOf(building), day: env.siteDay }); },
    renderFrame(env, opt) { Object.assign(trace.at(-1), { position, target, shade: [env.tod, env.rain, env.cloud], fade: opt.fade }); },
  };
  assert.equal(captureCampusComparison(core, state), null);
  assert.equal(trace.length, 0);
  state.milestones.M4 = { done: true, day: 876 };
  for (const [id, pkg] of Object.entries(state.packages)) { pkg.doneDay = 875; pkg.wuDone = packageWu(state, id); }
  const original = JSON.stringify(state);
  const comparison = captureCampusComparison(core, state);
  assert.ok(comparison.before && comparison.after);
  assert.notEqual(comparison.before, comparison.after);
  assert.deepEqual(trace.map(({ day, progress, fade }) => [day, progress, fade]), [[0, 26, 0], [630, 666, 0]]);
  for (const key of ['position', 'target', 'shade']) assert.deepEqual(trace[0][key], trace[1][key], key);
  assert.equal(core.rain.visible, false);
  assert.equal(JSON.stringify(state), original);
});

test('只累计过台风的旧档不凭空生成第一次防台损失；成果清单优先真实事实', () => {
  const state = createState(5);
  state.stats.typhoonDamage = 777;
  state.facts.push({ day: 31, text: '教学楼开工', w: 2 }, { day: 12, text: '完成场平', w: 3 });
  const old = buildEnding(state).projectMoments;
  assert.deepEqual(old, ['第 12 天 · 完成场平', '第 31 天 · 教学楼开工']);
  assert.doesNotMatch(old.join(), /777/);
  state.stats.typhoonReports = { typhoon1: { day: 150, loss: 75, severe: false } };
  assert.deepEqual(buildEnding(state).projectMoments, ['第 150 天 · 第一次台风过境，工地直接损失 75 万。']);
});
