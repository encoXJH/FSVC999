// 镜头不进楼（camera-guard.js）：已建成高度、楼体盒子、把镜头沿视线推到离楼够远
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/layout.js';
import { builtHeight } from '../src/game/visual-bridge.js';
import { cameraInside, cameraClear, insideBuilding, pushCameraOut, partCorners, pointInPart, builtTop, guardTop, CAMERA_CLEARANCE } from '../src/game/camera-guard.js';

const built = (b) => b.height;
const unbuilt = () => 0;
const unit = (a, b) => { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }; const len = Math.hypot(d.x, d.y, d.z); return { x: d.x / len, y: d.y / len, z: d.z / len, len }; };
const lcg = (seed) => { let v = seed >>> 0; return () => { v = (Math.imul(v, 1664525) + 1013904223) >>> 0; return v / 4294967296; }; };
const byId = (id) => BUILDINGS.find((b) => b.id === id);
const assertClear = (p, heightNow, label) => {
  assert.equal(cameraInside(p.x, p.y, p.z, heightNow), false, `${label}：还在楼体里面`);
  assert.equal(cameraClear(p.x, p.y, p.z, heightNow), true, `${label}：离楼不够远`);
};
// 约束不改镜头的水平方向：方位角（绕注视点的左右方向）不变；升高会让俯角变陡（不超过 85°），后退会让距离变远
const assertSameDirection = (target, before, after, label) => {
  const d0 = unit(target, before), d1 = unit(target, after);
  const az0 = Math.atan2(d0.x, d0.z), az1 = Math.atan2(d1.x, d1.z);
  // 沿球面重算位置会有浮点误差，所以按 0.01° 判断（人眼分辨不出这么小的方向差）
  assert.ok(Math.abs(Math.atan2(Math.sin(az1 - az0), Math.cos(az1 - az0))) < 0.01 * Math.PI / 180, `${label}：水平方向变了（方位角 ${(az0 * 180 / Math.PI).toFixed(3)}° → ${(az1 * 180 / Math.PI).toFixed(3)}°）`);
  assert.ok(Math.asin(d1.y) <= 85 * Math.PI / 180 + 1e-6, `${label}：俯角太陡`);
  assert.ok(Math.asin(d1.y) >= Math.asin(d0.y) - 1e-6, `${label}：没有抬高`);
  const len0 = Math.hypot(before.x - target.x, before.y - target.y, before.z - target.z), len1 = Math.hypot(after.x - target.x, after.y - target.y, after.z - target.z);
  assert.ok(len1 >= len0 - 1e-6, `${label}：反而更靠近注视点了（${len0.toFixed(2)} → ${len1.toFixed(2)}）`);
  return len1 - len0;
};

test('已建成高度：主体开工前为 0，主体完工后等于楼高，中间逐层长上去', () => {
  for (const b of BUILDINGS) {
    assert.equal(builtHeight(b, b.sched.st0 - 5), 0, `${b.name} 主体开工前`);
    assert.equal(builtHeight(b, b.sched.st0), 0, `${b.name} 主体开工当天`);
    assert.equal(builtHeight(b, b.sched.st1), b.height, `${b.name} 主体完工`);
    assert.equal(builtHeight(b, 666), b.height, `${b.name} 全部建成`);
    const mid = builtHeight(b, (b.sched.st0 + b.sched.st1) / 2);
    assert.ok(mid > 0 && mid < b.height, `${b.name} 主体施工中：${mid}`);
    let prev = 0;
    for (let k = 0; k <= 20; k++) {
      const h = builtHeight(b, b.sched.st0 + (b.sched.st1 - b.sched.st0) * k / 20);
      assert.ok(h >= prev - 1e-9, `${b.name} 虚拟日越大建得越高`);
      prev = h;
    }
    // 施工到一半时不超过"建到的那一层"的楼面
    const fl = Math.floor(0.5 * b.floors);
    assert.ok(mid <= b.gf + fl * b.fh + 1e-9, `${b.name} 不超过已建楼层的楼面`);
  }
});

test('楼体盒子：角点与 layout.js 的尺寸、朝向一致；带朝向的楼沿长边在内、长边外侧在外', () => {
  let parts = 0, rotated = 0;
  for (const b of BUILDINGS) for (const p of b.parts) {
    parts++;
    const c = partCorners(p);
    const side = (i, j) => Math.hypot(c[i].x - c[j].x, c[i].z - c[j].z);
    assert.ok(Math.abs(side(0, 1) - p.w) < 1e-9 && Math.abs(side(1, 2) - p.d) < 1e-9 && Math.abs(side(2, 3) - p.w) < 1e-9 && Math.abs(side(3, 0) - p.d) < 1e-9, `${b.name} 的边长`);
    assert.ok(Math.abs((c[0].x + c[2].x) / 2 - p.cx) < 1e-9 && Math.abs((c[0].z + c[2].z) / 2 - p.cz) < 1e-9, `${b.name} 的中心`);
    const a = ((p.rot || 0) * Math.PI) / 180;
    assert.ok(Math.abs((c[1].x - c[0].x) / p.w - Math.cos(a)) < 1e-9 && Math.abs((c[1].z - c[0].z) / p.w - Math.sin(a)) < 1e-9, `${b.name} 的长边方向`);
    assert.equal(pointInPart(p, p.cx, p.cz), true);
    assert.equal(pointInPart(p, p.cx, p.cz, CAMERA_CLEARANCE - 0.01), true, '外扩后中心仍在内');
    if (p.rot) {
      rotated++;
      assert.equal(pointInPart(p, p.cx + Math.cos(a) * p.w * 0.4, p.cz + Math.sin(a) * p.w * 0.4), true, `${b.name} 沿长边 40% 处在楼内`);
      assert.equal(pointInPart(p, p.cx - Math.sin(a) * (p.d / 2 + 0.5), p.cz + Math.cos(a) * (p.d / 2 + 0.5)), false, `${b.name} 长边外侧 0.5 米在楼外`);
    }
  }
  assert.ok(parts >= 58 && rotated >= 20, `${parts} 个部分，其中 ${rotated} 个带朝向`);
});

test('镜头在楼里：平面在楼内且低于屋面；没建起来的楼和屋面以上不算', () => {
  for (const b of BUILDINGS) {
    const p = b.parts[0];
    assert.equal(insideBuilding(b, p.cx, Math.min(5, b.height / 2), p.cz, built), true, b.name);
    assert.equal(insideBuilding(b, p.cx, b.height + 0.1, p.cz, built), false, `${b.name} 屋面以上`);
    assert.equal(insideBuilding(b, p.cx, 1, p.cz, unbuilt), false, `${b.name} 没建起来`);
    assert.equal(insideBuilding(b, p.cx, 1, p.cz, () => b.height / 2), true, `${b.name} 建到一半时镜头在一半以下算在楼里`);
  }
  assert.equal(cameraInside(300, 215, 480, built), false, '校园全景机位不在楼里');
  assert.equal(cameraInside(300, 215, 480, unbuilt), false);
});

test('要避开的高度：已建高度 + 屋面上的东西（或脚手架）+ 余量；没建的不挡', () => {
  for (const b of BUILDINGS) {
    assert.equal(guardTop(b, unbuilt), 0, `${b.name} 没建`);
    const top = guardTop(b, built);
    assert.ok(top >= b.height + CAMERA_CLEARANCE, `${b.name} 建成后至少高出屋面 ${CAMERA_CLEARANCE} 米`);
    assert.ok(top <= b.height + 8.5 + CAMERA_CLEARANCE + 1e-9, `${b.name} 屋面上的东西不超过 8.5 米`);
    const half = guardTop(b, () => b.height / 2);
    assert.ok(half > b.height / 2 && half < top, `${b.name} 施工中：${half} 介于一半和建成之间`);
  }
  // 镜头在楼正上方 10 米：没建时可以看进去；建成后离屋面不够远
  const gate = byId('tb_gate'), p = gate.parts[0];
  assert.equal(cameraClear(p.cx, gate.height + 10, p.cz, unbuilt), true);
  assert.equal(cameraClear(p.cx, gate.height + 10, p.cz, built), false);
  // 这一点周围有好几栋楼：高出其中最高的限高就够远了，矮一点点都还不够
  const highest = Math.max(...BUILDINGS.filter((b) => b.parts.some((part) => pointInPart(part, p.cx, p.cz, CAMERA_CLEARANCE))).map((b) => guardTop(b, built)));
  assert.ok(highest > guardTop(gate, built), `旁边有比校门楼限高更高的楼：${highest.toFixed(1)} > ${guardTop(gate, built).toFixed(1)}`);
  assert.equal(cameraClear(p.cx, highest + 0.5, p.cz, built), true);
  assert.equal(cameraClear(p.cx, highest - 0.5, p.cz, built), false);
});

test('镜头落进楼里：沿视线退到楼外，不改朝向和注视点；本来就在楼外的不动', () => {
  const b = byId('tb_gate'), p = b.parts[0];
  const target = { x: p.cx, y: 5, z: p.cz };                 // 注视点在楼里（点楼之后就是这样）
  const inside = { x: p.cx + 3, y: 6, z: p.cz + 4 };         // 低角度拉近：镜头在楼体内部
  assert.equal(cameraInside(inside.x, inside.y, inside.z, built), true);
  const out = pushCameraOut(target, inside, built);
  assert.equal(out.moved, true);
  assertClear(out, built, '校门楼里推出来');
  assert.ok(assertSameDirection(target, inside, out, '校门楼里推出来') >= 0);
  assert.deepEqual([target.x, target.y, target.z], [p.cx, 5, p.cz], '注视点不动');

  // 本来就在楼外：空地上、很高的上方
  for (const [label, pos] of [['空地', { x: 300, y: 215, z: 480 }], ['所有楼的上方', { x: p.cx, y: 120, z: p.cz }]]) {
    const same = pushCameraOut(target, pos, built);
    assert.equal(same.moved, false, label);
    assert.deepEqual([same.x, same.y, same.z], [pos.x, pos.y, pos.z], label);
  }
  // 楼还没建：可以看进去
  assert.equal(pushCameraOut(target, inside, unbuilt).moved, false);
  // 楼建到一半：屋面以下算在楼里，屋面以上够远的不算
  const half = () => b.height / 2;
  const below = { x: p.cx + 2, y: b.height / 2 - 1, z: p.cz + 3 };
  assert.equal(cameraInside(below.x, below.y, below.z, half), true);
  assertClear(pushCameraOut(target, below, half), half, '建到一半');
  const high = { x: p.cx + 2, y: guardTop(b, half) + 1, z: p.cz + 3 };
  assert.equal(pushCameraOut(target, high, half).moved, false);
});

test('浏览器里复现的两个机位（第 760 天）：贴着屋面的那个和点楼后沿长轴拉近的那个', () => {
  // 1) 默认注视点，压低视角、转 90°、滚轮拉近：镜头在教学楼南翼的平面范围内、高出屋面 2.6 米，旁边塔楼屋面只高出 0.2 米
  const t1 = { x: 0, y: 24, z: 80 }, p1 = { x: -38.9, y: 24.8, z: 70.9 };
  assert.equal(cameraInside(p1.x, p1.y, p1.z, built), false, '这个机位在屋面上方，不在楼体里面');
  assert.equal(cameraClear(p1.x, p1.y, p1.z, built), false, '但贴着屋面');
  const o1 = pushCameraOut(t1, p1, built);
  assert.equal(o1.moved, true);
  assertClear(o1, built, '贴着屋面的机位');
  assert.ok(assertSameDirection(t1, p1, o1, '贴着屋面的机位') >= -1e-9);

  // 2) 点"教学楼主入口"之后沿东西向压低拉近：镜头落进教学楼南翼（162 米长，40 米处还在楼里）
  const gate = byId('tb_gate'), south = byId('tb_s');
  const t2 = { x: gate.parts[0].cx, y: 11, z: gate.parts[0].cz }, p2 = { x: t2.x - 38, y: 11.5, z: t2.z + 0.1 };
  assert.equal(insideBuilding(south, p2.x, p2.y, p2.z, built), true, '镜头在教学楼南翼里面');
  const o2 = pushCameraOut(t2, p2, built);
  assert.equal(o2.moved, true);
  assertClear(o2, built, '南翼里的机位');
  assert.ok(o2.x < south.parts[0].cx - south.parts[0].w / 2 - CAMERA_CLEARANCE + 1e-6, `退到南翼西端外 ${CAMERA_CLEARANCE} 米以外（x = ${o2.x.toFixed(1)}）`);
  assert.ok(assertSameDirection(t2, p2, o2, '南翼里的机位') >= -1e-9);
});

test('随机 3000 个机位（全部建成 / 一栋都没建）：推完之后离所有楼都够远；没被推动的本来就不挡镜头', () => {
  const rnd = lcg(20261210);
  let pushedBuilt = 0, pushedNone = 0;
  for (let i = 0; i < 3000; i++) {
    const b = BUILDINGS[Math.floor(rnd() * BUILDINGS.length)], p = b.parts[0];
    const target = { x: p.cx + (rnd() - 0.5) * p.w, y: 2 + rnd() * Math.min(18, b.height * 0.5), z: p.cz + (rnd() - 0.5) * p.d };
    const az = rnd() * Math.PI * 2, pitch = (1 + rnd() * 45) * Math.PI / 180, dist = 40 + rnd() * 160;
    const pos = { x: target.x + Math.cos(pitch) * Math.sin(az) * dist, y: target.y + Math.sin(pitch) * dist, z: target.z + Math.cos(pitch) * Math.cos(az) * dist };
    const before = cameraClear(pos.x, pos.y, pos.z, built);
    const out = pushCameraOut(target, pos, built);
    assertClear(out, built, `第 ${i} 个机位（${b.name}）`);
    if (!out.moved) {
      assert.equal(before, true, `第 ${i} 个机位本来离楼就不够远却没被推动（${b.name}）`);
    } else {
      pushedBuilt++;
      assert.ok(assertSameDirection(target, pos, out, `第 ${i} 个机位`) >= -1e-9);
    }
    // 一栋都没建：任何机位都不挡
    assert.equal(pushCameraOut(target, pos, unbuilt).moved, false, `第 ${i} 个机位：没建楼时不该推动`);
    if (!cameraClear(pos.x, pos.y, pos.z, unbuilt)) pushedNone++;
  }
  console.log(`  3000 个机位里，全部建成时有 ${pushedBuilt} 个被推到了楼外；一栋没建时有 ${pushedNone} 个本来就离楼不够远（不挡）`);
  assert.ok(pushedBuilt > 100, '随机机位里应当有相当一部分贴着楼，否则这个测试没测到东西');
  assert.equal(pushedNone, 0);
});
