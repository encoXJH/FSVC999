// 镜头飞行（camera.js）：回到已知机位时途中不受相机约束，到位后同步一次
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/game/camera.js';

const view = (px, py, pz, tx, ty, tz) => ({ position: new THREE.Vector3(px, py, pz), target: new THREE.Vector3(tx, ty, tz) });

// 仿 OrbitControls：update() 每次都把相机到注视点的距离夹到 [minDistance, maxDistance]（不看 enabled），
// 并记下调用次数——用来确认"飞回已知机位"的途中没有经过这个约束。
function fakeControls(minDistance = 40) {
  return {
    target: new THREE.Vector3(), enabled: true, minDistance, maxDistance: 1900, updates: 0,
    update() {
      this.updates++;
      const offset = this.camera.position.clone().sub(this.target);
      const d = offset.length();
      if (d < this.minDistance) this.camera.position.copy(this.target).addScaledVector(offset.normalize(), this.minDistance);
      this.camera.lookAt(this.target);
    },
  };
}
function setup() {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 9000);
  const controls = fakeControls();
  controls.camera = camera;
  const rig = createCameraRig(camera, controls);
  return { camera, controls, rig };
}

test('flyTo：飞行途中经过相机约束，结束后放开相机', () => {
  const { camera, controls, rig } = setup();
  camera.position.set(0, 50, 0);
  controls.target.set(0, 0, 0);
  rig.flyTo(new THREE.Vector3(100, 0, 0), 200, 1);
  assert.equal(controls.enabled, false, '飞行时玩家不能拖动');
  assert.equal(rig.flying, true);
  // 飞向注视点 (100, 0, 0)，沿原来的方向（正上方）退 200 米
  assert.deepEqual(rig.destination.position.toArray(), [100, 200, 0]);
  for (let i = 0; i < 12 && rig.flying; i++) rig.update(0.1);   // 飞到结束为止（0.1 秒累加 10 次是 0.9999…，差一帧）
  assert.equal(rig.flying, false);
  assert.equal(controls.enabled, true);
  assert.ok(controls.updates > 0, 'flyTo 途中调用了约束');
});

test('flyToView：回到已知机位，途中不经过相机约束，到位后同步一次并回调', () => {
  const { camera, controls, rig } = setup();
  // 玩法里的近景：离注视点只有 12 米（比最近距离 40 米近得多）
  camera.position.set(-2.6, 5.9, 92.5);
  controls.target.set(-2.6, 1.7, 80.9);
  const before = view(240, 170, 380, 0, 18, 60);   // 玩法开始前玩家看的地方
  let arrived = 0;
  rig.flyToView(before, 0.9, () => { arrived++; });
  assert.equal(controls.enabled, false);
  const updatesBefore = controls.updates;
  const seen = [];
  // 逐帧飞到结束为止（0.1 秒累加 9 次是 0.8999…，差一帧才到 0.9 秒）。
  // 每一帧：调用前还在飞 → 这一帧结束时必须仍在飞（最后一帧除外），而且这一帧没有调用约束。
  let steps = 0, inFlightFrames = 0;
  while (rig.flying && steps < 12) {
    const updatesAtStart = controls.updates;
    rig.update(0.1);
    steps++;
    seen.push(camera.position.distanceTo(before.position));
    if (rig.flying) { inFlightFrames++; assert.equal(controls.updates, updatesAtStart, '途中不调用约束'); }
  }
  assert.ok(inFlightFrames >= 8, `飞行帧数 ${inFlightFrames}`);
  // 途中：镜头按缓动靠近目的地，没有被"最近距离"一把推出去
  assert.ok(seen.every((d, i) => i === 0 || d <= seen[i - 1] + 1e-9), '一路靠近目的地');
  assert.ok(seen.some((d) => d > 1), '不是一步到位');
  assert.equal(rig.flying, false);
  assert.ok(camera.position.distanceTo(before.position) < 1e-6, '到位：位置就是记下的那个');
  assert.ok(controls.target.distanceTo(before.target) < 1e-9, '注视点也是记下的那个');
  assert.equal(controls.updates, updatesBefore + 1, '到位后同步一次');
  assert.equal(controls.enabled, true);
  assert.equal(arrived, 1, '回调只触发一次');
  // 到位后不再动
  rig.update(0.1);
  assert.ok(camera.position.distanceTo(before.position) < 1e-6);
  assert.equal(arrived, 1);
});

test('flyToView：出发前和到达后都能读到目的地；没在飞时为空', () => {
  const { camera, controls, rig } = setup();
  camera.position.set(0, 50, 0);
  controls.target.set(0, 0, 0);
  assert.equal(rig.destination, null);
  const to = view(10, 20, 30, 1, 2, 3);
  rig.flyToView(to, 1);
  const dest = rig.destination;
  assert.ok(dest.position.distanceTo(to.position) < 1e-9 && dest.target.distanceTo(to.target) < 1e-9);
  // 记下的目的地是副本：之后改相机位置不影响它
  camera.position.set(999, 999, 999);
  assert.ok(rig.destination.position.distanceTo(to.position) < 1e-9);
  rig.update(1);
  assert.equal(rig.destination, null);
  // stop()：取消飞行，镜头停在半路，相机放开
  rig.flyToView(to, 1);
  rig.update(0.2);
  const mid = camera.position.clone();
  assert.equal(rig.stop(), true);
  assert.equal(rig.flying, false);
  assert.equal(rig.destination, null);
  assert.equal(controls.enabled, true);
  rig.update(0.5);
  assert.ok(camera.position.distanceTo(mid) < 1e-9, '取消后镜头不再动');
  assert.equal(rig.stop(), false, '没在飞时返回 false');
});

test('flyToView：相机始终看着注视点（途中转了视角也不丢）', () => {
  const { camera, controls, rig } = setup();
  camera.position.set(0, 50, 0);
  controls.target.set(0, 0, 0);
  rig.flyToView(view(200, 80, -150, -40, 10, 60), 1);
  const dir = new THREE.Vector3();
  for (let i = 0; i < 9; i++) {
    rig.update(0.1);
    camera.getWorldDirection(dir);
    const want = controls.target.clone().sub(camera.position).normalize();
    assert.ok(dir.angleTo(want) < 1e-6, `第 ${i + 1} 步镜头朝向着注视点`);
  }
});

test('飞行没飞完就被顶替或被 stop() 取消：到位回调照样执行一次', () => {
  const { camera, controls, rig } = setup();
  camera.position.set(0, 50, 0);
  controls.target.set(0, 0, 0);
  const calls = [];
  // 顶替：飞回途中又来了一次 flyTo
  rig.flyToView(view(200, 80, -150, -40, 10, 60), 0.9, () => calls.push('first'));
  rig.update(0.2);
  rig.flyTo(new THREE.Vector3(0, 0, 0), 100, 0.5);
  assert.deepEqual(calls, ['first'], '被顶替的那次飞行回调执行了');
  // flyTo 保持当前方位角：注视点是原点，相机落在离它 100 米的地方（不是正上方）
  const dest = rig.destination;
  assert.ok(dest.target.length() < 1e-9, '现在飞向的是新目的地');
  assert.ok(Math.abs(dest.position.distanceTo(dest.target) - 100) < 1e-6, '离新注视点 100 米');
  rig.update(0.6);
  assert.deepEqual(calls, ['first'], '不会重复执行');
  // stop()：取消飞行
  rig.flyToView(view(10, 20, 30, 1, 2, 3), 0.9, () => calls.push('second'));
  rig.update(0.2);
  assert.equal(rig.stop(), true);
  assert.deepEqual(calls, ['first', 'second'], '被取消的那次飞行回调执行了');
  assert.equal(rig.flying, false);
  assert.equal(controls.enabled, true);
  rig.update(1);
  assert.deepEqual(calls, ['first', 'second']);
  // 没有回调的飞行（flyTo）被顶替：不抛错
  rig.flyTo(new THREE.Vector3(0, 0, 0), 100, 0.5);
  rig.flyTo(new THREE.Vector3(5, 0, 0), 100, 0.5);
  assert.equal(rig.flying, true);
});
