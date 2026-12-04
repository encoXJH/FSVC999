import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTrailSceneView } from '../src/game/trail-scene-view.js';
import { trailSceneStatus } from '../src/game/trail-scene.js';
import { createState } from '../src/game/state.js';

test('射线只拾取实际开放的现场点位，摆件可整体隐藏', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 2, 0.1, 2000);
  const canvas = { getBoundingClientRect: () => ({ left: 20, top: 40, width: 800, height: 400 }) };
  const view = createTrailSceneView(scene, camera, canvas);
  const state = createState(5);
  view.update(trailSceneStatus(state));
  assert.equal(view.pointOf('stone'), null);
  assert.equal(view.pick(420, 240), null);
  state.flags.well = 'protected';
  state.flags.trail = 'stone';
  view.update(trailSceneStatus(state));
  const point = view.pointOf('stone');
  camera.position.copy(point).add(new THREE.Vector3(23, 15, 31));
  camera.lookAt(point);
  assert.equal(view.pick(420, 240), 'stone');
  assert.equal(view.pick(45, 75), null);
  assert.equal(view.pointOf('hull'), null);
  assert.equal(scene.getObjectByName('trail-plaque').visible, false);
  view.setVisible(false);
  assert.equal(view.pick(420, 240), null);
});
