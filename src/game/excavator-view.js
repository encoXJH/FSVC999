// src/game/excavator-view.js — 挖掘机出土的场景层（E28）
// 只负责把规则层的状态画出来；判定全在规则层（excavator.js），这里不读状态、不结算、不碰时钟。
//
// 规则层的坐标系：挖掘机在原点，回转角 θ；铲斗在方位 θ 上、大臂伸出的距离处（bucketPos 给出）。
// 画面上：上车绕履带转（回转角），大臂和斗杆按规则层给出的铲斗位置摆成一条"手臂"，铲斗按翻转角度转。
// 土堆挖一次少一点；卡车车斗里的土逐渐变高，装满后开走、换下一辆空车。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soilTexture, concreteTexture } from '../textures.js';
import { EXC_TRUCKS, EXC_DIG_ANGLE, EXC_TRUCK_ANGLE, EXC_DIG_REACH, EXC_DUMP_REACH, EXC_DUMP_MIN_HEIGHT, EXC_REACH } from './data/config.js';
import { bucketPos } from './excavator.js';

const C = Object.freeze({
  machine: 0xe8a01c, machineDark: 0xb97a12, steel: 0x4a5157, track: 0x2b2f33,
  cab: 0xf1f3f0, glass: 0x2b3d47, bucket: 0x3a4046, soil: 0x9b7d5a, truck: 0x2f6e9c, truckBed: 0x7b858b, tire: 0x1f2327,
});
const PIVOT_Y = 2.2;            // 大臂根部的铰点离地高度
const PIVOT_R = 1.2;            // 铰点离回转中心的距离（米）
const BOOM_LEN = 6.4;           // 大臂长度
const STICK_LEN = 4.6;          // 斗杆长度
const BUCKET_R = 1.1;           // 铲斗的半径（画铲斗用）

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
  return g;
}
function strut(a, b, t = 0.3, round = false) {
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

export function createExcavatorView(scene, center = { x: 0, z: 0 }) {
  const root = new THREE.Group();
  root.name = 'excavator-dig';
  root.visible = false;
  root.position.set(center.x, 0, center.z);
  scene.add(root);

  // ---------- 场地 ----------
  const soil = soilTexture().clone();
  soil.wrapS = soil.wrapT = THREE.RepeatWrapping;
  soil.repeat.set(14, 14);
  soil.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 40), new THREE.MeshStandardMaterial({ map: soil, color: 0xc9b79c, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.05;
  ground.receiveShadow = true;
  root.add(ground);
  // 基坑的边：场地边缘一圈护栏，说明这里是挖开的基坑
  const fence = [];
  for (let a = 0; a < 360; a += 12) {
    const r = 30, x = Math.cos((a * Math.PI) / 180) * r, z = Math.sin((a * Math.PI) / 180) * r;
    fence.push(strut([x, 0, z], [x, 1.6, z], 0.12, true));
    const x2 = Math.cos(((a + 12) * Math.PI) / 180) * r, z2 = Math.sin(((a + 12) * Math.PI) / 180) * r;
    fence.push(strut([x, 1.5, z], [x2, 1.5, z2], 0.08, true), strut([x, 0.8, z], [x2, 0.8, z2], 0.08, true));
  }
  root.add(mesh(fence, std(0xd8b23a, { roughness: 0.6 }), false));

  // ---------- 挖掘机（按真实液压挖掘机的结构搭：履带底盘、回转平台、发动机罩和配重、
  //            驾驶室、带折角的动臂、斗杆、铲斗，每处铰接各有一根油缸） ----------
  // 履带底盘：不转。两条履带，每条由驱动轮、引导轮、支重轮和一圈履带板组成
  const trackMat = std(C.track, { roughness: 0.85 });
  const TRACK_L = 6.6, TRACK_Z = 1.3, TRACK_W = 0.8;
  const trackParts = [];
  const wheelParts = [];
  for (const side of [-1, 1]) {
    const z = side * TRACK_Z;
    // 履带板：一圈，上段平直、两端绕着轮子
    const PLATES = 34;
    for (let i = 0; i < PLATES; i++) {
      const u = i / PLATES;
      let x, y, rot;
      if (u < 0.36) { x = -TRACK_L / 2 + 0.55 + (u / 0.36) * (TRACK_L - 1.1); y = 1.02; rot = 0; }                 // 上段
      else if (u < 0.5) { const a = ((u - 0.36) / 0.14) * Math.PI; x = TRACK_L / 2 - 0.55 + Math.sin(a) * 0.55; y = 0.55 + Math.cos(a) * 0.47; rot = -a; }   // 前端绕轮
      else if (u < 0.86) { x = TRACK_L / 2 - 0.55 - ((u - 0.5) / 0.36) * (TRACK_L - 1.1); y = 0.08; rot = Math.PI; }   // 下段
      else { const a = ((u - 0.86) / 0.14) * Math.PI; x = -TRACK_L / 2 + 0.55 - Math.sin(a) * 0.55; y = 0.55 - Math.cos(a) * 0.47; rot = Math.PI - a; }  // 后端绕轮
      trackParts.push(box(0.42, 0.1, TRACK_W, x, y, z, 0, 0, rot));
    }
    // 驱动轮（后端）、引导轮（前端）、支重轮
    wheelParts.push(new THREE.CylinderGeometry(0.52, 0.52, TRACK_W * 0.8, 14).rotateX(Math.PI / 2).translate(-TRACK_L / 2 + 0.55, 0.55, z));
    wheelParts.push(new THREE.CylinderGeometry(0.5, 0.5, TRACK_W * 0.8, 14).rotateX(Math.PI / 2).translate(TRACK_L / 2 - 0.55, 0.55, z));
    for (let k = 0; k < 6; k++) wheelParts.push(new THREE.CylinderGeometry(0.24, 0.24, TRACK_W * 0.85, 10).rotateX(Math.PI / 2).translate(-TRACK_L / 2 + 1.3 + k * 0.8, 0.3, z));
    // 行走架（履带梁）
    wheelParts.push(box(TRACK_L - 1.4, 0.5, 0.45, 0, 0.62, z));
  }
  root.add(mesh(trackParts, trackMat));
  root.add(mesh(wheelParts, std(0x2f3337, { roughness: 0.8, metalness: 0.2 })));
  // 行走架中间的横梁和回转支承
  root.add(mesh([
    box(3.6, 0.5, 2.0, 0, 1.0, 0),
    new THREE.CylinderGeometry(1.45, 1.55, 0.45, 24).translate(0, 1.28, 0),
  ], std(C.steelDark, { metalness: 0.4 })));

  // 上车：绕履带转（回转角）。前部是驾驶室和动臂根部，后部是发动机罩和配重
  const slew = new THREE.Group();
  slew.position.y = 1.5;
  root.add(slew);
  const bodyMat = std(C.machine, { roughness: 0.5, metalness: 0.25 });
  const darkMat = std(C.machineDark, { roughness: 0.55, metalness: 0.3 });
  // 上车的布局按真实挖掘机：驾驶室在前部一侧，动臂在前部另一侧，两者并排、互不遮挡。
  // 动臂在 z = 0（见下面 boom 的位置），所以驾驶室整体放在 z = 1.45 那一侧（局部 +z）。
  // 原来驾驶室的 z 范围是 0.275–1.725，和动臂（z ±0.35）在 0.275–0.35 重叠，动臂根部会从驾驶室里穿过去。
  const CAB_Z = 1.45;
  slew.add(mesh([
    box(4.6, 0.5, 3.4, -0.5, 0.25, 0),              // 回转平台
    box(2.3, 1.5, 3.3, -1.3, 1.2, 0),               // 发动机罩
    box(1.1, 1.25, 3.35, -3.0, 0.9, 0),             // 配重（后部最厚的一块）
    box(1.3, 0.9, 0.9, 1.5, 0.75, 0),               // 动臂根部的支座（在中间）
    box(2.2, 0.55, 1.4, 1.0, 0.55, CAB_Z),          // 驾驶室底座
  ], bodyMat));
  // 发动机罩的散热格栅（深色条）、排气管、扶手
  slew.add(mesh([
    box(0.06, 0.9, 2.4, -2.48, 1.25, 0), box(1.5, 0.06, 2.4, -1.3, 1.97, 0),
  ], std(0x2a2f33, { roughness: 0.8 })));
  slew.add(mesh([
    new THREE.CylinderGeometry(0.11, 0.11, 1.3, 8).translate(-1.6, 2.6, -1.2),
    strut([0.2, 2.0, CAB_Z + 0.8], [2.2, 2.0, CAB_Z + 0.8], 0.07, true), strut([0.2, 1.2, CAB_Z + 0.8], [0.2, 2.0, CAB_Z + 0.8], 0.07, true),
  ], darkMat, false));
  // 驾驶室：玻璃罩、顶棚、后视镜（整体在 z = CAB_Z 一侧，和动臂并排）
  slew.add(mesh([box(1.9, 0.14, 1.45, 1.1, 3.2, CAB_Z), box(1.9, 1.75, 0.12, 1.1, 2.25, CAB_Z - 0.7)], std(C.cab, { roughness: 0.6 })));
  slew.add(mesh([
    box(1.7, 1.45, 0.06, 1.1, 2.35, CAB_Z + 0.7), box(0.06, 1.45, 1.25, 2.03, 2.35, CAB_Z), box(0.06, 1.45, 1.25, 0.17, 2.35, CAB_Z),
    box(0.1, 0.35, 0.3, 2.1, 2.9, CAB_Z + 0.85),
  ], std(C.glass, { roughness: 0.15, metalness: 0.5 })));

  // 大臂（动臂）、斗杆、铲斗：三段铰接。每帧按铲斗的位置反算关节角度（两段连杆的解析解）。
  const boomMat = bodyMat;
  const boom = new THREE.Group();          // 根部铰在 (PIVOT_R, PIVOT_Y − 1.5)
  boom.position.set(PIVOT_R, PIVOT_Y - 1.5, 0);
  // 动臂：根部宽、往前收窄的箱形梁，中间有一个明显的折角（真实挖掘机的动臂是弯的）
  const KNEE = 0.52;                       // 折角在动臂长度上的位置
  const kneeY = BOOM_LEN * 0.16;           // 折角往上拱起的高度
  const boomTaper = (w0, w1, x0, y0, x1, y1) => {
    // 一段渐变的箱形梁：用上下两块板和两侧的板拼出梯形截面
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const g = new THREE.BoxGeometry(len, 1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) / len + 0.5;                 // 0 → 1
      const h = w0 + (w1 - w0) * t;
      p.setXYZ(i, (t - 0.5) * len, p.getY(i) * h, p.getZ(i) * 0.7);
    }
    g.applyMatrix4(_m.compose(_v.set((x0 + x1) / 2, (y0 + y1) / 2, 0), _q.setFromEuler(_e.set(0, 0, ang)), _one));
    g.computeVertexNormals();
    return g;
  };
  boom.add(mesh([
    boomTaper(1.0, 0.95, 0, 0, BOOM_LEN * KNEE, kneeY),
    boomTaper(0.95, 0.55, BOOM_LEN * KNEE, kneeY, BOOM_LEN, 0),
    new THREE.CylinderGeometry(0.42, 0.42, 0.95, 14).rotateX(Math.PI / 2).translate(0, 0, 0),
    new THREE.CylinderGeometry(0.36, 0.36, 0.8, 14).rotateX(Math.PI / 2).translate(BOOM_LEN, 0, 0),
  ], boomMat));
  const stick = new THREE.Group();         // 斗杆：铰在动臂末端，根部往上伸出一截（装斗杆油缸的）
  stick.add(mesh([
    boomTaper(0.8, 0.5, -0.2, 0, STICK_LEN, 0),
    boomTaper(0.55, 0.8, -1.2, 0.75, -0.2, 0),
    new THREE.CylinderGeometry(0.34, 0.34, 0.85, 14).rotateX(Math.PI / 2).translate(0, 0, 0),
  ], boomMat));
  const bucket = new THREE.Group();        // 铲斗：铰在斗杆末端
  const bucketMat = std(C.bucket, { roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide });
  const bucketParts = [
    new THREE.CylinderGeometry(BUCKET_R, BUCKET_R * 0.8, 1.3, 16, 1, true, Math.PI * 0.25, Math.PI * 1.5).rotateX(Math.PI / 2),
    box(BUCKET_R * 1.3, 0.16, 1.3, BUCKET_R * 0.45, -BUCKET_R * 0.8, 0),
  ];
  // 斗齿：铲斗前沿一排
  for (const z of [-0.45, -0.15, 0.15, 0.45]) bucketParts.push(box(0.5, 0.12, 0.16, BUCKET_R * 1.25, -BUCKET_R * 0.78, z, 0, 0, -0.25));
  bucket.add(mesh(bucketParts, bucketMat));
  // 斗里的土：填在圆弧壳的内部（斗口朝 +x，斗底朝 −x）。用半个圆柱，轴线沿 z，占满圆弧里侧。
  const loadGeo = new THREE.CylinderGeometry(BUCKET_R * 0.9, BUCKET_R * 0.75, 1.2, 14, 1, false, Math.PI * 0.5, Math.PI);
  loadGeo.rotateX(Math.PI / 2);
  const loadMesh = new THREE.Mesh(loadGeo, std(C.soil, { roughness: 1 }));
  loadMesh.visible = false;
  bucket.add(loadMesh);
  boom.add(stick);
  stick.add(bucket);
  slew.add(boom);

  // 油缸：缸筒（深色粗）+ 活塞杆（银白细）。每帧按两端的铰点位置摆放。
  // 三处铰接各有一根：动臂油缸（平台 → 动臂中段）、斗杆油缸（动臂背面 → 斗杆上端）、铲斗油缸（斗杆背面 → 铲斗）。
  const cylMat = std(0x3a4046, { roughness: 0.5, metalness: 0.5 });
  const rodMat = std(0xd8dde2, { roughness: 0.25, metalness: 0.85 });
  function makeCylinder(barrel = 0.3, rod = 0.16) {
    const g = new THREE.Group();
    const barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(barrel / 2, barrel / 2, 1, 12), cylMat);
    const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(rod / 2, rod / 2, 1, 10), rodMat);
    g.add(barrelMesh, rodMesh);
    slew.add(g);
    return { g, barrelMesh, rodMesh };
  }
  // 把油缸从 (ax, ay) 摆到 (bx, by)：缸筒占前 55%，活塞杆占后 45%
  function placeCylinder(cyl, ax, ay, bx, by, z) {
    const dx = bx - ax, dy = by - ay, len = Math.max(0.5, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const k = 0.55;
    cyl.g.position.set(0, 0, z);
    cyl.g.rotation.set(0, 0, ang - Math.PI / 2);
    cyl.barrelMesh.scale.set(1, len * k, 1);
    cyl.barrelMesh.position.set(0, len * k / 2, 0);
    cyl.rodMesh.scale.set(1, len * (1 - k), 1);
    cyl.rodMesh.position.set(0, len * k + len * (1 - k) / 2, 0);
  }
  const boomCylL = makeCylinder(0.34, 0.18), boomCylR = makeCylinder(0.34, 0.18);
  const stickCyl = makeCylinder(0.3, 0.16), bucketCyl = makeCylinder(0.26, 0.14);

  // ---------- 土堆：挖一次少一截 ----------
  const pileMat = std(C.soil, { roughness: 1 });
  const pile = new THREE.Mesh(new THREE.ConeGeometry(5.2, 5.0, 22), pileMat);
  const pilePos = { x: Math.cos(EXC_DIG_ANGLE) * EXC_DIG_REACH, z: Math.sin(EXC_DIG_ANGLE) * EXC_DIG_REACH };
  pile.position.set(pilePos.x, 2.5, pilePos.z);
  pile.castShadow = true; pile.receiveShadow = true;
  root.add(pile);
  // 土堆上的一圈标记：告诉玩家"挖这里"
  const pileRing = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.0, 32), new THREE.MeshBasicMaterial({ color: 0xf3c873, transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false }));
  pileRing.rotation.x = -Math.PI / 2;
  pileRing.position.set(pilePos.x, 0.12, pilePos.z);
  root.add(pileRing);

  // ---------- 卡车：停在挖掘机旁边，车斗对着铲斗 ----------
  const truckPos = { x: Math.cos(EXC_TRUCK_ANGLE) * (EXC_DUMP_REACH + 4.2), z: Math.sin(EXC_TRUCK_ANGLE) * (EXC_DUMP_REACH + 4.2) };
  const truck = new THREE.Group();
  truck.position.set(truckPos.x, 0, truckPos.z);
  // 车头朝外（远离挖掘机），车斗靠近挖掘机
  truck.rotation.y = -EXC_TRUCK_ANGLE;
  const bedX = -4.2;      // 车斗中心在卡车的局部坐标里往挖掘机方向偏
  truck.add(mesh([
    box(2.6, 2.4, 2.6, 4.6, 1.9, 0),                // 驾驶室
    box(7.2, 0.4, 2.7, bedX, 1.5, 0),               // 车斗底板
    box(7.2, 1.3, 0.2, bedX, 2.3, 1.35), box(7.2, 1.3, 0.2, bedX, 2.3, -1.35),   // 车斗两侧
    box(0.2, 1.3, 2.7, bedX - 3.6, 2.3, 0), box(0.2, 1.3, 2.7, bedX + 3.6, 2.3, 0), // 车斗前后挡板
    box(9.2, 0.4, 1.0, 0.6, 0.95, 0),               // 大梁
  ], std(C.truck, { roughness: 0.55, metalness: 0.3 })));
  truck.add(mesh([box(1.9, 0.9, 0.08, 4.8, 2.4, 1.31)], std(C.glass, { roughness: 0.15, metalness: 0.5 })));
  const wheels = [];
  for (const x of [4.2, -1.6, -3.0, -4.4]) for (const side of [-1, 1]) {
    wheels.push(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 14).rotateX(Math.PI / 2).translate(x, 0.62, side * 1.2));
  }
  truck.add(mesh(wheels, std(C.tire, { roughness: 0.9 })));
  // 车斗里的土：高度随装载量变化
  const bedLoad = new THREE.Mesh(new THREE.BoxGeometry(6.9, 1, 2.4), std(C.soil, { roughness: 1 }));
  bedLoad.position.set(bedX, 1.7, 0);
  bedLoad.visible = false;
  truck.add(bedLoad);
  // 车斗上方的落料圈：告诉玩家"倒这里"
  const dumpRing = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 28), new THREE.MeshBasicMaterial({ color: 0xf3c873, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
  dumpRing.rotation.x = -Math.PI / 2;
  dumpRing.position.set(bedX, EXC_DUMP_MIN_HEIGHT, 0);   // 画在铲斗该到的高度：玩家一眼知道要升到多高
  truck.add(dumpRing);
  root.add(truck);

  return {
    root,
    center: new THREE.Vector3(center.x, 3, center.z),
    cameraFrom: new THREE.Vector3(center.x + 18, 15, center.z + 21),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      const p = bucketPos(session);
      // 上车回转：规则层的方位角 → 上车的朝向
      slew.rotation.y = -session.angle;
      // 两段连杆的解析解：已知根部铰点 P 和铲斗末端 B，求肘部 E
      const px = PIVOT_R, py = PIVOT_Y - 1.5;
      const bx = p.reach, by = p.y + BUCKET_R * 0.6;      // 铲斗末端（局部坐标：大臂所在平面内）
      const dx = bx - px, dy = by - py;
      const d = Math.min(BOOM_LEN + STICK_LEN - 0.05, Math.max(Math.abs(BOOM_LEN - STICK_LEN) + 0.05, Math.hypot(dx, dy)));
      const base = Math.atan2(dy, dx);
      const cosA = (BOOM_LEN * BOOM_LEN + d * d - STICK_LEN * STICK_LEN) / (2 * BOOM_LEN * d);
      const a = base + Math.acos(Math.max(-1, Math.min(1, cosA)));      // 大臂朝上拱
      const ex = px + Math.cos(a) * BOOM_LEN, ey = py + Math.sin(a) * BOOM_LEN;
      boom.rotation.z = a;
      const stickAngle = Math.atan2(by - ey, bx - ex);
      stick.position.set(BOOM_LEN, 0, 0);
      stick.rotation.z = stickAngle - a;
      bucket.position.set(STICK_LEN, 0, 0);
      // 铲斗翻转：0 = 收着（斗口朝外挖土），1 = 翻过来（斗口朝下倒土）
      // 铲斗翻转（相对斗杆）：0 = 收着，斗齿顺着斗杆方向朝前；1 = 翻过来，斗口正朝下。
      // 斗杆在世界里的角度是 stickAngle（斗杆组相对动臂转了 stickAngle − a），所以这里要减掉 stickAngle 才是"翻正"。
      // 原来的写法里又减了一次 a，铲斗的角度变成 2×stickAngle − a，斗杆一动铲斗就多转一倍，看着像翻在外面。
      bucket.rotation.z = -stickAngle * session.bucket - 0.25;
      // 三根油缸：按各自的两个铰点位置摆放。坐标都在上车的局部平面里（x 沿上车前方、y 向上）。
      // 方向：动臂从根部 P 指向肘部 E（角 a）；斗杆从肘部 E 指向铲斗（角 stickAngle）；斗杆背面是垂直于斗杆朝上的一侧（角 stickAngle + 90°）。
      const boomDirX = Math.cos(a), boomDirY = Math.sin(a);
      const stickDirX = Math.cos(stickAngle), stickDirY = Math.sin(stickAngle);
      const backX = Math.cos(stickAngle + Math.PI / 2), backY = Math.sin(stickAngle + Math.PI / 2);   // 斗杆背面（朝上）的方向
      // 动臂油缸（两根，在动臂两侧）：平台前部 → 动臂折角下方一点
      const boomCylX = px + boomDirX * BOOM_LEN * KNEE * 0.85, boomCylY = py + boomDirY * BOOM_LEN * KNEE * 0.85 - 0.35;
      placeCylinder(boomCylL, 2.4, 0.45, boomCylX, boomCylY, 0.5);
      placeCylinder(boomCylR, 2.4, 0.45, boomCylX, boomCylY, -0.5);
      // 斗杆油缸：动臂折角的背面 → 斗杆根部往上伸出的那一截（在斗杆的反方向上）
      const kneeX = px + boomDirX * BOOM_LEN * KNEE, kneeY2 = py + boomDirY * BOOM_LEN * KNEE;
      placeCylinder(stickCyl, kneeX, kneeY2 + 0.55, ex - stickDirX * 1.2 + backX * 0.3, ey - stickDirY * 1.2 + backY * 0.3, 0);
      // 铲斗油缸：斗杆背面的中段 → 铲斗铰点（斗杆末端）往上的位置
      const tipX = ex + stickDirX * STICK_LEN, tipY = ey + stickDirY * STICK_LEN;
      placeCylinder(bucketCyl, ex + stickDirX * STICK_LEN * 0.35 + backX * 0.5, ey + stickDirY * STICK_LEN * 0.35 + backY * 0.5, tipX + backX * 0.6, tipY + backY * 0.6, 0);
      // 斗里的土：装满才显示
      loadMesh.visible = session.load > 0.5;
      // 土堆：每装满一车矮一截
      // 土堆随装车缩小：装满全部车后只剩原来的四分之一
      const left = Math.max(0.25, 1 - (session.trucks + session.truck) / EXC_TRUCKS * 0.75);
      pile.scale.set(0.5 + left * 0.5, left, 0.5 + left * 0.5);
      pile.position.y = 2.5 * left;
      pileRing.material.opacity = session.phase === 'dig' ? 0.8 : 0.25;
      // 车斗里的土：高度随装载量
      bedLoad.visible = session.truck > 0.02;
      bedLoad.scale.y = Math.max(0.05, session.truck * 1.25);
      bedLoad.position.y = 1.7 + bedLoad.scale.y / 2;
      // 车斗上方的圈：铲斗升到够高时变绿（可以倒），还不够高是红色（要抬臂）；不在卸土阶段时淡掉
      dumpRing.material.opacity = session.phase === 'haul' ? 0.9 : 0.25;
      dumpRing.material.color.setHex(session.phase !== 'haul' ? 0xf3c873 : p.y >= EXC_DUMP_MIN_HEIGHT ? 0x82eca9 : 0xef6a5a);
    },
    get visible() { return root.visible; },
  };
}
