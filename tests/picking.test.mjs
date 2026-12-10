// 点击拾取（picking.js）：拾取盒必须和画出来的楼在同一个位置、同一个朝向
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BUILDINGS } from '../src/layout.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { createPickBoxes } from '../src/game/picking.js';

// 画出来的楼：construction.js 的 buildPart 把每个部分的分组放在 (cx, 0, cz)、绕 y 轴转 -rot，
// 楼体在分组的局部坐标里是 w × height × d 的盒子。这里用同样的办法搭出来，当作"玩家看到的楼"。
function renderedBoxes() {
  return BUILDINGS.flatMap((b) => b.parts.map((p) => {
    const grp = new THREE.Group();
    grp.position.set(p.cx, 0, p.cz);
    grp.rotation.y = (-p.rot * Math.PI) / 180;
    grp.updateMatrixWorld(true);
    const geo = new THREE.BoxGeometry(p.w, b.height, p.d);
    geo.translate(0, b.height / 2, 0);
    geo.applyMatrix4(grp.matrixWorld);
    return { id: b.id, name: b.name, rot: p.rot || 0, mesh: new THREE.Mesh(geo), part: p, b };
  }));
}

test('每个楼的每个部分都有一个拾取盒，数量和归属正确', () => {
  const scene = new THREE.Scene();
  const boxes = createPickBoxes(scene);
  assert.equal(boxes.length, BUILDINGS.reduce((n, b) => n + b.parts.length, 0));
  const expected = {};
  for (const [id, def] of Object.entries(PACKAGES)) for (const bid of def.buildings) expected[bid] = id;
  for (const b of BUILDINGS) for (const p of b.parts) {
    const box = boxes.find((m) => m.userData.bid === b.id && Math.hypot(m.position.x - p.cx, m.position.z - p.cz) < 1e-9);
    assert.ok(box, `${b.name} 的拾取盒`);
    assert.equal(box.userData.name, b.name);
    assert.equal(box.userData.pkg, expected[b.id] || null, `${b.name} 属于的工程包`);
    assert.ok(Math.abs(box.geometry.parameters.width - p.w) < 1e-9 && Math.abs(box.geometry.parameters.depth - p.d) < 1e-9 && Math.abs(box.geometry.parameters.height - b.height) < 1e-9, `${b.name} 的拾取盒尺寸`);
  }
  assert.equal(scene.getObjectByName('pickBoxes').children.length, boxes.length);
});

test('拾取盒的角点和画出来的楼的角点重合（未旋转的和带朝向的都一样）', () => {
  const scene = new THREE.Scene();
  const boxes = createPickBoxes(scene);
  scene.updateMatrixWorld(true);
  const corners = (obj, w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => new THREE.Vector3(sx * w / 2, 0, sz * d / 2).applyMatrix4(obj.matrixWorld));
  let parts = 0, rotated = 0;
  for (const b of BUILDINGS) for (const p of b.parts) {
    parts++;
    if (p.rot) rotated++;
    const grp = new THREE.Group();
    grp.position.set(p.cx, 0, p.cz);
    grp.rotation.y = (-p.rot * Math.PI) / 180;
    grp.updateMatrixWorld(true);
    const box = boxes.find((m) => m.userData.bid === b.id && Math.hypot(m.position.x - p.cx, m.position.z - p.cz) < 1e-9);
    const a = corners(grp, p.w, p.d), c = corners(box, p.w, p.d);
    const err = Math.max(...a.map((pt, i) => Math.hypot(pt.x - c[i].x, pt.z - c[i].z)));
    assert.ok(err < 1e-9, `${b.name}（朝向 ${p.rot || 0}°）：拾取盒的角点和画出来的楼差 ${err.toFixed(2)} 米`);
  }
  assert.ok(parts >= 58 && rotated >= 20, `${parts} 个楼体部分，其中 ${rotated} 个带朝向`);
});

test('指着画出来的楼的表面，拾取到的就是这栋楼（四面各取采样点，几个机位）', () => {
  const scene = new THREE.Scene();
  const boxes = createPickBoxes(scene);
  const rendered = renderedBoxes();
  for (const r of rendered) scene.add(r.mesh);
  scene.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 9000);
  const raycaster = new THREE.Raycaster();
  const eye = new THREE.Vector3(), look = new THREE.Vector3(0, 10, 60);
  let total = 0, wrong = [];
  for (const az of [150, 210, 270, 330, 30, 90]) for (const dist of [260, 420]) {
    eye.set(Math.sin((az * Math.PI) / 180) * dist, dist * 0.55, 60 + Math.cos((az * Math.PI) / 180) * dist);
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateMatrixWorld(true);
    for (const r of rendered) {
      const { part: p } = r;
      // 楼体侧面上的采样点（世界坐标）
      const a = (-p.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      const point = (lx, ly, lz) => new THREE.Vector3(p.cx + lx * c + lz * s, ly, p.cz - lx * s + lz * c);
      const samples = [];
      // 四个侧面：每个采样点带上它所在侧面的朝外法线（世界坐标）
      const normal = (lx, lz) => new THREE.Vector3(lx * c + lz * s, 0, -lx * s + lz * c);
      for (const u of [0.2, 0.5, 0.8]) for (const v of [0.15, 0.45, 0.75]) {
        const y = v * r.b.height;   // 用这栋楼的真实高度
        samples.push([normal(0, 1), point(u * p.w - p.w / 2, y, p.d / 2)], [normal(0, -1), point(u * p.w - p.w / 2, y, -p.d / 2)]);
        samples.push([normal(1, 0), point(p.w / 2, y, u * p.d - p.d / 2)], [normal(-1, 0), point(-p.w / 2, y, u * p.d - p.d / 2)]);
      }
      for (const [faceNormal, w] of samples) {
        const dir = w.clone().sub(eye).normalize();
        // 只取玩家真正看得到的点：这一面朝向镜头，并且点在画面里（四周各留 20 像素）
        if (faceNormal.dot(dir) >= 0) continue;   // 背面：看不到
        const ndc = w.clone().project(camera);
        if (ndc.z > 1 || Math.abs(ndc.x) > 0.98 || Math.abs(ndc.y) > 0.96) continue;
        raycaster.set(eye, dir);
        // 这个方向上玩家看到的楼（画出来的楼里最近的那个）
        const seen = raycaster.intersectObjects(rendered.map((x) => x.mesh), false)[0]?.object;
        if (!seen || seen !== r.mesh) continue;   // 被别的楼挡住了
        // 鼠标点这个像素时的射线：直接用屏幕坐标发射线（和游戏里的做法一致）
        raycaster.setFromCamera(ndc, camera);
        const picked = raycaster.intersectObjects(boxes, false)[0]?.object?.userData ?? null;
        total++;
        if (!picked || picked.bid !== r.id) wrong.push(`${r.name}（朝向 ${r.rot}°）→ ${picked ? picked.name : '（没拾取到）'}`);
      }
    }
  }
  console.log(`  采样 ${total} 个点，拾取错 ${wrong.length} 个${wrong.length ? `，例如：${wrong.slice(0, 3).join('；')}` : ''}`);
  assert.ok(total > 5000, `采样点太少（${total}），这个测试没测到东西`);
  assert.deepEqual(wrong, []);
});

test('拾取盒是不可见的，不会被画出来', () => {
  const scene = new THREE.Scene();
  const boxes = createPickBoxes(scene);
  for (const box of boxes) {
    assert.equal(box.material.visible, false);
    assert.equal(box.visible, true, '盒子本身要参与射线检测');
  }
});
