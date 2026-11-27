import test from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIAL } from '../src/game/data/text.js';
import { createState } from '../src/game/state.js';
import { tutorialCheck } from '../src/game/tutorial.js';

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

test('首次大雨会引导雨天政策，跳过教程时不提示', () => {
  const state = only('G6');
  assert.equal(tutorialCheck(state), null);
  state.weather.today.type = 'heavy_rain';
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
