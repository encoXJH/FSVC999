import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, InstancedMesh, BoxGeometry, MeshBasicMaterial, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { scanTyphoonTargets, createTyphoonPrepView } from '../src/game/typhoon-prep-view.js';

test('防台清单只统计可见板房片区，忽略装饰和隐藏塔吊', () => {
  const scene = new Group(), camp = new Group(), hidden = new Group();
  scene.position.x = 20;
  camp.name = 'worker-camp';
  scene.add(camp, hidden);
  hidden.visible = false;
  const crane = new Group();
  crane.name = 'tower-crane';
  hidden.add(crane);
  function instances(name, xs) {
    const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), xs.length);
    mesh.name = name;
    xs.forEach((x, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0, 0)));
    camp.add(mesh);
  }
  instances('camp-units', [0, 8, 170]);
  instances('lights', [-200]);
  const { camps, cranes } = scanTyphoonTargets(scene);
  assert.deepEqual(camps.map(c => c.center.x), [24, 190]);
  assert.equal(cranes.length, 0);
});

test('点击旗帜外沿即可撤人，完成后不能重复点击', () => {
  const scene = new Group(), camera = new PerspectiveCamera(60, 1, 1, 100);
  camera.position.set(0, 26.4, 60);
  camera.updateMatrixWorld();
  const view = createTyphoonPrepView(scene);
  view.start({ muster: { x: 0, z: 0 } });
  scene.updateMatrixWorld();
  const v = new Vector3(10, 26.4, 0).project(camera);
  const pick = () => view.pick((1 + v.x) * 300, (1 - v.y) * 300,
    { left: 0, top: 0, width: 600, height: 600 }, camera);
  assert.equal(pick()?.id, 'muster0');
  view.markDone('muster0');
  assert.equal(pick(), null);
  view.hide();
});
