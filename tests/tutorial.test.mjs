import test from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIAL } from '../src/game/data/text.js';
import { createState } from '../src/game/state.js';
import { configureTutorial, tutorialCheck } from '../src/game/tutorial.js';
import { deserializeState, serializeState } from '../src/game/save.js';

function only(step) {
  const state = createState(1);
  state.tutorial = { enabled: true, seen: TUTORIAL.map(({ id }) => id).filter((id) => id !== step) };
  return state;
}

for (const [id, event, target] of [['G1', 'E01', 'earth'], ['G4', 'E02', 'structure']]) {
  test(`${id} 仅在剧情事件结束后给出对应调度指引`, () => {
    const state = only(id);
    assert.equal(tutorialCheck(state), null);
    state.events.fired[event] = state.day;
    state.events.active = event;
    assert.equal(tutorialCheck(state), null);
    state.events.active = null;
    assert.equal(tutorialCheck(state).dispatch, target);
    assert.equal(tutorialCheck(state), null);
  });
}

test('首次大雨会引导雨天政策，跳过教程时不提示；没开工时不提示', () => {
  const state = only('G6');
  state.weather.today.type = 'heavy_rain';
  // 还没开工（完成量为 0）：提醒浇筑没有意义
  assert.equal(tutorialCheck(state), null);
  // 已经开工后的第一场雨
  state.stats.wuDone = 120;
  state.tutorial.enabled = false;
  assert.equal(tutorialCheck(state), null);
  assert.equal(state.tutorialLines, undefined);
  state.tutorial.enabled = true;
  assert.equal(tutorialCheck(state).dispatch, 'rain');
  assert.equal(tutorialCheck(state), null);
});

test('首次主体和首次验收等待分别定位塔吊和装饰队', () => {
  const structural = only('G5');
  structural.packages.P02.phaseIdx = 2; // P02: EX → FD → ST → FA
  assert.equal(tutorialCheck(structural).dispatch, 'crane');
  const acceptance = only('G10');
  assert.equal(tutorialCheck(acceptance), null);
  acceptance.packages.P02.wait = 1;
  assert.equal(tutorialCheck(acceptance).dispatch, 'finish');
});


test('旧版直接开工存档跨读档保留本局教学偏好', () => {
  const state = createState(1);
  state.events.fired.E01 = 1;
  state.tutorial = { enabled: false, seen: [], fastStart: true };
  assert.equal(tutorialCheck(state), null);
  const loaded = deserializeState(serializeState(state));
  configureTutorial(loaded, { skipInSettings: false });
  assert.equal(loaded.tutorial.fastStart, true);
  assert.equal(loaded.tutorial.enabled, false);
  assert.equal(tutorialCheck(loaded), null);
});

test('正常开局遵循实时教学设置，已有教学记录不会重复或漏出已排队的台词', () => {
  const state = createState(1);
  state.events.fired.E01 = 1;
  configureTutorial(state);
  assert.equal(state.tutorial.fastStart, undefined);
  assert.equal(tutorialCheck(state).id, 'G1');
  configureTutorial(state, { skipInSettings: true });
  assert.equal(tutorialCheck(state), null);
  assert.deepEqual(state.tutorialLines, []);
  configureTutorial(state, { skipInSettings: false });
  assert.deepEqual(state.tutorial.seen, ['G1']);
  assert.equal(tutorialCheck(state), null);
});
