// tests/hands-on-view.test.mjs — 台风抢险和巡检的场景层：点得中，处理过的目标不挡后面的目标
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTyphoonPrepView } from '../src/game/typhoon-prep-view.js';
import { createInspectionView } from '../src/game/inspection-view.js';

const RECT = { left: 0, top: 0, width: 1600, height: 900 };
function cameraAt(x, y, z, tx = 0, ty = 10, tz = 0) {
  const camera = new THREE.PerspectiveCamera(50, RECT.width / RECT.height, 1, 9000);
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
}
const screenOf = (camera, point) => {
  const v = point.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * RECT.width, y: (1 - (v.y * 0.5 + 0.5)) * RECT.height };
};

test('台风抢险：处理过的塔吊不再挡住它后面的工棚', () => {
  const scene = new THREE.Scene();
  const view = createTyphoonPrepView(scene);
  // 塔吊立在镜头和工棚之间、挡住了工棚中心的那条视线
  const crane = new THREE.Group();
  crane.position.set(0, 0, 150);
  crane.userData = { head: { position: { y: 30 } } };
  const campBox = new THREE.Box3(new THREE.Vector3(-20, 0, -215), new THREE.Vector3(20, 7, -185));
  const targets = view.start({ cranes: [crane], camps: [{ center: campBox.getCenter(new THREE.Vector3()), box: campBox }], muster: { x: 60, z: -200 } });
  assert.deepEqual(targets.map((t) => t.id), ['crane0', 'camp0', 'muster0']);

  const camera = cameraAt(0, 60, 400);
  const atCamp = screenOf(camera, view.anchorOf('camp0'));
  const atCrane = screenOf(camera, view.anchorOf('crane0'));
  const atMuster = screenOf(camera, view.anchorOf('muster0'));
  // 没处理塔吊时：点工棚中心，射线先碰到塔吊
  assert.equal(view.pick(atCamp.x, atCamp.y, RECT, camera)?.id, 'crane0');
  assert.equal(view.pick(atCrane.x, atCrane.y, RECT, camera)?.id, 'crane0');
  assert.equal(view.pick(atMuster.x, atMuster.y, RECT, camera)?.id, 'muster0');
  // 处理过塔吊：点同一个位置，点中的是工棚；再点塔吊本身没有反应
  view.markDone('crane0');
  assert.equal(view.pick(atCamp.x, atCamp.y, RECT, camera)?.id, 'camp0');
  assert.equal(view.pick(atCrane.x, atCrane.y, RECT, camera), null);
  assert.equal(view.pick(atMuster.x, atMuster.y, RECT, camera)?.id, 'muster0');
  // 画面外的位置点不中任何东西
  assert.equal(view.pick(-50, -50, RECT, camera), null);
  view.hide();
  assert.equal(view.pick(atCamp.x, atCamp.y, RECT, camera), null, '收起后点不中');
});

test('安全巡检：每处隐患都点得中；找到之后它不再响应', () => {
  const scene = new THREE.Scene();
  const view = createInspectionView(scene);
  const targets = view.start(200, []);
  assert.equal(targets.length, 6);
  // 从高处往下看：六处隐患的标杆互不遮挡
  const camera = cameraAt(0, 1500, 200, 0, 0, 40);
  for (const target of targets) {
    const at = screenOf(camera, view.anchorOf(target.id));
    assert.equal(view.pick(at.x, at.y, RECT, camera)?.id, target.id, `${target.id} 点得中`);
  }
  const first = screenOf(camera, view.anchorOf(targets[0].id));
  view.markFound(targets[0].id);
  assert.equal(view.pick(first.x, first.y, RECT, camera), null, '找到过的再点没有反应');
  for (const target of targets.slice(1)) view.markFound(target.id);
  assert.equal(view.pick(first.x, first.y, RECT, camera), null);
});
