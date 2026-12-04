import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { deserializeState, serializeState } from '../src/game/save.js';
import { buildEnding } from '../src/game/ending.js';
import { observeTrailSpot, resolveTrailScene, trailSceneStatus } from '../src/game/trail-scene.js';
import { TRAIL_SCENE_TEXT } from '../src/game/data/trail-scene.js';

test('三维点位按原线索开放，保留古井三种处理结果', () => {
  const state = createState(2);
  assert.equal(observeTrailSpot(state, 'stone'), false);
  assert.equal(resolveTrailScene(state, 'record'), 'unavailable');
  state.flags.well = 'protected';
  state.flags.trail = 'stone';
  const [stone, hull] = trailSceneStatus(state).spots;
  assert.equal(stone.available, true);
  assert.equal(hull.available, false);
  assert.equal(observeTrailSpot(state, 'hull'), false);
  state.flags.well = 'moved';
  assert.notEqual(trailSceneStatus(state).spots[0].x, stone.x);
  state.flags.well = 'buried';
  assert.match(trailSceneStatus(state).spots[0].hint, /回填前留存/);
  assert.equal(observeTrailSpot(state, 'stone'), true);
  assert.equal(state.flags.well, 'buried');
});

test('三维寻迹不改变原五条线索，支持旧档、进度存取和一次性纪念记录', () => {
  let state = createState(3);
  state.flags.well = 'moved';
  state.flags.trail = 'done'; // 旧档只有 flags.trail 也能进入现场。
  state.day = 700;
  state = deserializeState(serializeState(state));
  assert.equal(resolveTrailScene(state, 'record'), 'unavailable');
  assert.equal(observeTrailSpot(state, 'stone'), true);
  state = deserializeState(serializeState(state));
  assert.equal(observeTrailSpot(state, 'stone'), false);
  assert.equal(observeTrailSpot(state, 'hull'), true);
  const snapshot = serializeState(state);
  assert.equal(resolveTrailScene(state, 'grain'), 'retry');
  assert.equal(serializeState(state), snapshot);
  assert.equal(resolveTrailScene(state, 'record'), 'complete');
  state = deserializeState(serializeState(state));
  assert.equal(trailSceneStatus(state).complete, true);
  assert.equal(resolveTrailScene(state, 'record'), 'unavailable');
  assert.equal(state.flags.trail, 'done');
  assert.equal(state.facts.filter((row) => row.text === TRAIL_SCENE_TEXT.fact).length, 1);
  assert.equal(state.npcs.huang.mem.filter((row) => row.text === TRAIL_SCENE_TEXT.memory).length, 1);
  state.facts.push(...[1, 2, 3].map((day) => ({ day, text: `更高权重事实 ${day}`, w: 5 })));
  assert.ok(buildEnding(state).chronicle.preface.includes(TRAIL_SCENE_TEXT.fact));
});
