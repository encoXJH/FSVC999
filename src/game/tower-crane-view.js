// src/game/tower-crane-view.js — 塔吊吊装的场景层（E27）
// 只负责把规则层的状态画出来；判定全在规则层（tower-crane.js），这里不读状态、不结算、不碰时钟。
//
// 规则层的坐标系：塔吊在原点，回转角 θ，小车距离 r，吊钩高度 h；平面位置 = (r·cosθ, r·sinθ)。
// 画面上把规则层的 (x, z) 直接当世界坐标的 (x, z)，塔吊立在作业面的原点上。
// 塔吊按真实结构搭建：塔身（桁架）、回转平台、驾驶室、平衡臂和配重、起重臂（桁架）、变幅小车、钢丝绳、吊钩滑轮组。
// 贴图和材质全部用项目里已有的程序化贴图，不引入外部图片。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { concreteTexture } from '../textures.js';
import { CRANE_JIB, CRANE_HEIGHT, CRANE_BEAMS } from './data/config.js';
import { BEAM_TARGETS, polar } from './tower-crane.js';

const C = Object.freeze({
  crane: 0xe8b31e, craneDark: 0xb97a12, steel: 0xb9c2c8, steelDark: 0x4a5157,
  cab: 0xf1f3f0, glass: 0x2b3d47, rope: 0x1c2226, beam: 0x9aa7b0, beamOk: 0x5fbf82, slot: 0xf3c873, yard: 0x8a6a48,
});
const MAST_W = 2.2;            // 塔身截面宽度（米）
const SLEW_Y = CRANE_HEIGHT - 2;   // 回转平台的高度：吊钩最高升到塔顶
const BEAM = { w: 9, h: 0.9, d: 0.6 };   // 钢梁的尺寸（长、高、宽）

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
  return g;
}
function strut(a, b, t = 0.2, round = false) {
  const p = new THREE.Vector3(...a), r = new THREE.Vector3(...b);
  const dir = r.clone().sub(p), len = dir.length();
  const g = round ? new THREE.CylinderGeometry(t / 2, t / 2, len, 8) : new THREE.BoxGeometry(t, len, t);
  g.applyMatrix4(_m.compose(p.add(r).multiplyScalar(0.5), _q.setFromUnitVectors(UP, dir.normalize()), _one));
  return g;
}
function mesh(parts, material, shadow = true) {
  const m = new THREE.Mesh(mergeGeometries(parts, false), material);
  m.castShadow = shadow; m.receiveShadow = shadow;
  return m;
}
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, ...extra });

// 一段桁架（塔身的一节）：四根弦杆 + 四面的斜腹杆。用于塔身、起重臂和平衡臂。
function trussSection(w, h, d, bays) {
  const parts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(strut([sx * w / 2, 0, sz * d / 2], [sx * w / 2, h, sz * d / 2], 0.22));
  for (let k = 0; k < bays; k++) {
    const y0 = (h * k) / bays, y1 = (h * (k + 1)) / bays;
    const flip = k % 2 === 0;
    const a = flip ? -1 : 1;
    parts.push(strut([a * w / 2, y0, -d / 2], [-a * w / 2, y1, -d / 2], 0.12), strut([a * w / 2, y0, d / 2], [-a * w / 2, y1, d / 2], 0.12));
    parts.push(strut([-w / 2, y0, a * d / 2], [-w / 2, y1, -a * d / 2], 0.12), strut([w / 2, y0, a * d / 2], [w / 2, y1, -a * d / 2], 0.12));
    parts.push(strut([-w / 2, y1, -d / 2], [w / 2, y1, -d / 2], 0.1), strut([-w / 2, y1, d / 2], [w / 2, y1, d / 2], 0.1));
  }
  return parts;
}

export function createTowerCraneView(scene, center = { x: 0, z: 0 }) {
  const root = new THREE.Group();
  root.name = 'tower-crane-lift';
  root.visible = false;
  root.position.set(center.x, 0, center.z);
  scene.add(root);

  // ---------- 地面：一片施工场地，料场和料堆 ----------
  const groundTex = concreteTexture().clone();
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(30, 30);
  groundTex.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 48), new THREE.MeshStandardMaterial({ map: groundTex, color: 0xb9b3a6, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.05;
  ground.receiveShadow = true;
  root.add(ground);

  // ---------- 塔身：桁架，从地面立到回转平台 ----------
  const mast = mesh(trussSection(MAST_W, SLEW_Y, MAST_W, 15), std(C.crane, { roughness: 0.5, metalness: 0.3 }));
  root.add(mast);
  // 基础承台和压重
  root.add(mesh([box(7, 1.2, 7, 0, 0.6, 0), box(4.2, 1.6, 4.2, 0, 2.0, 0)], std(0xb9bdb6, { roughness: 0.9 })));

  // ---------- 回转部分：平台、驾驶室、塔帽、平衡臂、起重臂 ----------
  // 整个上车绕塔身转：规则层的回转角 θ = 起重臂的方位角。起重臂沿局部 +x 方向伸出。
  const slew = new THREE.Group();
  slew.position.y = SLEW_Y;
  root.add(slew);
  slew.add(mesh([new THREE.CylinderGeometry(2.2, 2.2, 1.2, 20).translate(0, 0.6, 0)], std(C.steelDark, { metalness: 0.5 })));
  // 驾驶室：挂在平台一侧
  slew.add(mesh([box(2.2, 2.2, 2.0, 1.6, 1.6, 2.0), box(2.4, 0.2, 2.2, 1.6, 2.8, 2.0)], std(C.cab, { roughness: 0.6 })));
  slew.add(mesh([box(1.8, 1.2, 0.1, 1.6, 1.8, 3.01), box(0.1, 1.2, 1.6, 2.71, 1.8, 2.0)], std(C.glass, { roughness: 0.15, metalness: 0.5 })));
  // 塔帽：回转平台上方立起来的锥形塔顶，拉杆从塔顶拉到臂端和平衡臂端
  const TOWER_TOP = 9;
  slew.add(mesh([strut([0, 1.2, 0], [0, TOWER_TOP, 0], 0.5, true)], std(C.craneDark, { metalness: 0.3 })));
  // 平衡臂：往 -x 方向伸出 15 米，两根下弦杆加一根上弦杆的三角桁架，末端挂配重
  const COUNTER = 15;
  const counterParts = [
    strut([-COUNTER, 1.8, -0.8], [0, 1.8, -0.8], 0.26), strut([-COUNTER, 1.8, 0.8], [0, 1.8, 0.8], 0.26),
    strut([-COUNTER, 3.2, 0], [0, 3.2, 0], 0.26),
  ];
  for (let i = 0; i < 7; i++) {
    const x0 = (-COUNTER * i) / 7, x1 = (-COUNTER * (i + 1)) / 7;
    const flip = i % 2 === 0;
    for (const side of [-1, 1]) {
      counterParts.push(strut([x0, 1.8, side * 0.8], [flip ? x1 : x0, 3.2, 0], 0.1));
      counterParts.push(strut([flip ? x0 : x1, 1.8, side * 0.8], [x1, 3.2, 0], 0.1));
    }
    counterParts.push(strut([x1, 1.8, -0.8], [x1, 1.8, 0.8], 0.1));
  }
  slew.add(mesh(counterParts, std(C.crane, { roughness: 0.5, metalness: 0.3 })));
  slew.add(mesh([box(3.2, 2.6, 2.2, -COUNTER + 1.6, 0.4, 0), box(2.6, 1.6, 2.0, -COUNTER + 5.2, 0.6, 0)], std(0x3a4046, { roughness: 0.85 })));
  // 起重臂：沿 +x 方向伸出 CRANE_JIB 米，三角形截面的桁架
  const jibParts = [
    strut([0, 1.6, -0.9], [CRANE_JIB, 1.6, -0.9], 0.24), strut([0, 1.6, 0.9], [CRANE_JIB, 1.6, 0.9], 0.24),
    strut([0, 3.4, 0], [CRANE_JIB, 3.4, 0], 0.24),
  ];
  const BAYS = 14;
  for (let i = 0; i < BAYS; i++) {
    const x0 = (CRANE_JIB * i) / BAYS, x1 = (CRANE_JIB * (i + 1)) / BAYS;
    const flip = i % 2 === 0;
    for (const side of [-1, 1]) {
      jibParts.push(strut([x0, 1.6, side * 0.9], [flip ? x1 : x0, 3.4, 0], 0.11));
      jibParts.push(strut([flip ? x0 : x1, 1.6, side * 0.9], [x1, 3.4, 0], 0.11));
    }
    jibParts.push(strut([x1, 1.6, -0.9], [x1, 1.6, 0.9], 0.1));
  }
  slew.add(mesh(jibParts, std(C.crane, { roughness: 0.5, metalness: 0.3 })));
  // 拉杆：塔顶到臂端、到平衡臂端
  slew.add(mesh([
    strut([0, TOWER_TOP, 0], [CRANE_JIB * 0.55, 3.5, 0], 0.12, true), strut([0, TOWER_TOP, 0], [CRANE_JIB * 0.9, 3.5, 0], 0.12, true),
    strut([0, TOWER_TOP, 0], [-COUNTER + 1, 1.9, 0], 0.12, true),
  ], std(C.steelDark, { metalness: 0.5 })));

  // ---------- 变幅小车和吊钩：挂在起重臂下，沿臂前后移动 ----------
  const trolley = new THREE.Group();
  trolley.add(mesh([box(2.2, 0.5, 2.2, 0, 1.1, 0), box(0.5, 0.5, 1.6, 0, 0.7, -0.7), box(0.5, 0.5, 1.6, 0, 0.7, 0.7)], std(C.craneDark, { metalness: 0.3 })));
  slew.add(trolley);
  // 钢丝绳：四根，从小车垂到吊钩；长度随吊钩高度变化
  const ropes = [];
  const ropeMat = std(C.rope, { roughness: 0.4, metalness: 0.6 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), ropeMat);
    rope.userData.offset = [sx * 0.5, sz * 0.5];
    slew.add(rope);
    ropes.push(rope);
  }
  // 吊钩：滑轮组 + 吊钩
  const hookGroup = new THREE.Group();
  hookGroup.add(mesh([
    box(1.4, 0.3, 0.8, 0, 0.3, 0), box(1.4, 0.3, 0.8, 0, -0.3, 0), box(0.2, 0.6, 0.8, -0.6, 0, 0), box(0.2, 0.6, 0.8, 0.6, 0, 0),
    new THREE.CylinderGeometry(0.12, 0.12, 0.9, 8).translate(0, -0.9, 0),
    new THREE.TorusGeometry(0.35, 0.1, 8, 14, Math.PI * 1.45).rotateZ(Math.PI * 0.72).translate(0, -1.5, 0),
  ], std(C.crane, { metalness: 0.35 })));
  slew.add(hookGroup);
  // 吊着的钢梁和它的吊索
  const carried = new THREE.Group();
  const beamMat = () => new THREE.MeshStandardMaterial({ color: C.beam, roughness: 0.4, metalness: 0.6 });
  const carriedBeam = new THREE.Mesh(new THREE.BoxGeometry(BEAM.w, BEAM.h, BEAM.d), beamMat());
  carriedBeam.castShadow = true;
  carriedBeam.position.y = -2.6;
  carried.add(carriedBeam);
  carried.add(mesh([
    strut([0, -1.7, 0], [-BEAM.w * 0.38, -2.2, 0], 0.07, true), strut([0, -1.7, 0], [BEAM.w * 0.38, -2.2, 0], 0.07, true),
  ], ropeMat, false));
  carried.visible = false;
  slew.add(carried);

  // ---------- 料场：规则层里的料场位置（方位 π、距离 30），地上摆着待吊的钢梁 ----------
  const yard = polar(Math.PI, 30);
  const yardMat = std(C.yard, { emissive: 0x6a4416, emissiveIntensity: 0 });
  root.add(mesh([box(BEAM.w + 3, 0.2, 3.4, yard.x, 0.15, yard.z, 0, Math.PI / 2, 0)], yardMat));
  const stack = [];
  for (let i = 0; i < CRANE_BEAMS; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(BEAM.w, BEAM.h, BEAM.d), beamMat());
    m.position.set(yard.x + (i % 2 ? 0.9 : -0.9), 0.7 + Math.floor(i / 2) * 0.55, yard.z);
    m.rotation.y = Math.PI / 2;
    m.castShadow = true;
    root.add(m);
    stack.push(m);
  }

  // ---------- 目标落点：一栋正在施工的楼的 5 个位置，分布在不同的层和方位 ----------
  // 楼的骨架：角柱从地面通到楼顶；已建好的楼层铺楼板和边梁；正在施工的层（有落点的那一层）是敞开的，只有柱子。
  // 这样每个落点都露在外面，不会被楼板挡住。
  // 第一版每个落点各立两根从地面到 30–42 米的细柱子，画面里像一片柱子林；第二版整层铺了楼板，金色落点被盖住看不清。
  const frameParts = [];
  const FLOOR_T = 3.2;                         // 每层的层高（米）
  const topH = Math.max(...BEAM_TARGETS.map((t) => t.h)) + FLOOR_T;
  // 楼的平面范围：5 个落点的包围范围外扩 3 米
  const xs = BEAM_TARGETS.map((t) => polar(t.angle, t.r).x), zs = BEAM_TARGETS.map((t) => polar(t.angle, t.r).z);
  const x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, z0 = Math.min(...zs) - 3, z1 = Math.max(...zs) + 3;
  const concrete = std(0xd2cfc6, { roughness: 0.9 });
  // 角柱和中间的柱子：从地面通到楼顶
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1]]) {
    frameParts.push(box(1.0, topH, 1.0, cx, topH / 2, cz));
  }
  // 已建好的楼层：最低的落点以下，每 FLOOR_T 一层，铺楼板和边梁
  const lowest = Math.min(...BEAM_TARGETS.map((t) => t.h));
  for (let h = FLOOR_T; h < lowest - 0.5; h += FLOOR_T) {
    frameParts.push(box(x1 - x0 + 1, 0.7, 1.0, (x0 + x1) / 2, h - 0.35, z0), box(x1 - x0 + 1, 0.7, 1.0, (x0 + x1) / 2, h - 0.35, z1));
    frameParts.push(box(1.0, 0.7, z1 - z0 + 1, x0, h - 0.35, (z0 + z1) / 2), box(1.0, 0.7, z1 - z0 + 1, x1, h - 0.35, (z0 + z1) / 2));
    frameParts.push(box(x1 - x0 - 0.5, 0.3, z1 - z0 - 0.5, (x0 + x1) / 2, h - 0.5, (z0 + z1) / 2));
  }
  root.add(mesh(frameParts, concrete));

  const slots = [];
  for (let i = 0; i < CRANE_BEAMS; i++) {
    const t = BEAM_TARGETS[i];
    const p = polar(t.angle, t.r);
    // 托座：钢梁两端的下方各一根短柱，撑到下面已建好的楼板上
    const below = Math.floor((t.h - 0.5) / FLOOR_T) * FLOOR_T;
    if (t.h - below > 1.5) {
      const dx = Math.cos(t.angle) * 0, dz = Math.sin(t.angle) * 0;
      const alongX = Math.sin(t.angle), alongZ = -Math.cos(t.angle);   // 垂直于塔吊方向的单位向量（钢梁沿这个方向摆）
      root.add(mesh([
        box(0.7, t.h - below, 0.7, p.x + alongX * (BEAM.w / 2 - 0.8), below + (t.h - below) / 2, p.z + alongZ * (BEAM.w / 2 - 0.8)),
        box(0.7, t.h - below, 0.7, p.x - alongX * (BEAM.w / 2 - 0.8), below + (t.h - below) / 2, p.z - alongZ * (BEAM.w / 2 - 0.8)),
      ], concrete));
      void dx; void dz;
    }
    // 落点标记：一个金色的空心框，标出"梁放这里"；下一个该放的最亮
    const frameMat = new THREE.MeshBasicMaterial({ color: C.slot, transparent: true, opacity: 0.4, toneMapped: false });
    const frame = new THREE.Group();
    const edge = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), frameMat); m.position.set(x, 0, z); frame.add(m); };
    edge(BEAM.w + 1.0, 0.45, 0, -BEAM.d / 2); edge(BEAM.w + 1.0, 0.45, 0, BEAM.d / 2);
    edge(0.45, BEAM.d + 0.45, -BEAM.w / 2 - 0.5, 0); edge(0.45, BEAM.d + 0.45, BEAM.w / 2 + 0.5, 0);
    frame.position.set(p.x, t.h, p.z);
    frame.rotation.y = -t.angle + Math.PI / 2;
    root.add(frame);
    // 标杆：落点上方一根带旗子的金色立杆。镜头离得远，只靠空心框的话看不出"下一个该放哪"。
    const BEACON = 6;
    const beaconMat = new THREE.MeshBasicMaterial({ color: C.slot, toneMapped: false });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, BEACON, 6), beaconMat);
    pole.position.set(p.x, t.h + BEACON / 2, p.z);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.08), beaconMat);
    flag.position.set(p.x + 1.1, t.h + BEACON - 0.9, p.z);
    root.add(pole, flag);
    const piece = new THREE.Mesh(new THREE.BoxGeometry(BEAM.w, BEAM.h, BEAM.d), new THREE.MeshStandardMaterial({ color: C.beamOk, roughness: 0.4, metalness: 0.5 }));
    piece.position.set(p.x, t.h + BEAM.h / 2, p.z);
    piece.rotation.y = -t.angle + Math.PI / 2;
    piece.visible = false;
    piece.castShadow = true;
    root.add(piece);
    slots.push({ frame, frameMat, piece, pole, flag, beaconMat });
  }

  return {
    root,
    // 镜头要看的点：塔吊上半段和作业区的中点
    // 镜头要看的点：塔身中段和楼的中间
    center: new THREE.Vector3(center.x + 14, SLEW_Y * 0.42, center.z + 10),
    // 机位：从正面偏左上方看（料场在左、楼在右，塔吊在中间）
    cameraFrom: new THREE.Vector3(center.x - 30, SLEW_Y * 1.05, center.z + 98),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      // 上车绕塔身转：起重臂的方位角 = 回转角
      slew.rotation.y = -session.angle;
      trolley.position.x = session.r;
      // 吊钩：挂在小车上，钢丝绳的长度 = 小车高度 − 吊钩高度
      const hookLocalY = session.h - SLEW_Y;          // 吊钩相对回转平台的高度
      hookGroup.position.set(session.r, hookLocalY, 0);
      const ropeLen = Math.max(0.3, 1.0 - hookLocalY);
      for (const rope of ropes) {
        const [ox, oz] = rope.userData.offset;
        rope.scale.y = ropeLen;
        rope.position.set(session.r + ox, hookLocalY + ropeLen / 2, oz);
      }
      const carrying = session.carrying >= 0;
      carried.visible = carrying;
      if (carrying) {
        // 钢梁跟着吊钩，但被摆动偏移带出去（规则层的摆动是世界坐标里的偏移，这里换到上车的局部坐标）
        const s = session.sway;
        const cos = Math.cos(session.angle), sin = Math.sin(session.angle);
        const lx = s.x * cos + s.z * sin, lz = -s.x * sin + s.z * cos;
        carried.position.set(session.r + lx, hookLocalY, lz);
        carriedBeam.rotation.z = lz * 0.06;
      }
      yardMat.emissiveIntensity = session.phase === 'pickup' ? 1 : 0;
      const next = session.placed.length;
      for (let i = 0; i < stack.length; i++) stack[i].visible = i < CRANE_BEAMS - next - (carrying ? 1 : 0);
      for (let i = 0; i < slots.length; i++) {
        const placed = i < next;
        slots[i].piece.visible = placed;
        slots[i].frame.visible = !placed;
        slots[i].frameMat.opacity = i === next ? 1 : 0.3;
        // 已放稳的落点收起标杆和旗子；下一个该放的标杆最亮
        slots[i].pole.visible = !placed;
        slots[i].flag.visible = !placed;
        slots[i].beaconMat.opacity = i === next ? 1 : 0.45;
        slots[i].beaconMat.transparent = true;
      }
    },
    get visible() { return root.visible; },
  };
}
