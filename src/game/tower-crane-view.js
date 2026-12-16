// src/game/tower-crane-view.js — 塔吊吊装的场景层（E27）
// 只负责把规则层的状态画出来；判定全在规则层（tower-crane.js），这里不读状态、不结算、不碰时钟。
//
// 规则层的坐标系：塔吊在原点，x 向右、z 朝向默认机位；画面上直接当世界坐标的 (x, z)，塔吊立在作业面的原点上。
// 塔吊按真实结构搭建：塔身（桁架）、回转平台、驾驶室、平衡臂和配重、起重臂（桁架）、变幅小车、钢丝绳、吊钩滑轮组和吊具。
// 楼、料场、钢梁的尺寸都取自规则层（config.js 和 tower-crane.js），画面和判定用的是同一组数。
// 贴图和材质全部用项目里已有的程序化贴图，不引入外部图片。
import {castHousing,glazing,enamel} from './machine-finish.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { concreteTexture, soilTexture, netTexture } from '../textures.js';
import {
  CRANE_JIB, CRANE_HEIGHT, CRANE_BEAMS, CRANE_BEAM_LEN, CRANE_BEAM_H, CRANE_BEAM_W, CRANE_SLOT_X, CRANE_YARD_Z, CRANE_YARD_FLOOR,
  CRANE_ROOF, CRANE_HOOK_DROP, CRANE_HOOK_HALF, CRANE_HOOK_REACH, CRANE_RIG,
} from './data/config.js';
import { LANE_X, BUILDING, YARD, supportTop, craneTarget, craneStatus } from './tower-crane.js';
import { addYard,kit,contact } from './machine-yard.js';
import { fitCraneShot } from './tower-crane-shot.js';

const C = Object.freeze({
  crane: 0xe8b31e, craneDark: 0xb97a12, steel: 0xb9c2c8, steelDark: 0x4a5157,
  cab: 0xf1f3f0, glass: 0x2b3d47, rope: 0x1c2226, beam: 0x9aa7b0, beamOk: 0x5fbf82, slot: 0xf3c873, yard: 0x8a6a48,
});
const MAST_W = 2.2;            // 塔身截面宽度（米）
// 回转平台的高度：比吊钩的上限高 2 米，小车在平台上方 1.1 米 —— 吊钩只能升到小车下方。
const SLEW_Y = CRANE_HEIGHT + 2;
const COUNTER = 12;            // 平衡臂长度（米）
const HALF_LEN = CRANE_BEAM_LEN / 2, HALF_W = CRANE_BEAM_W / 2;
const FLOOR_H = 4;             // 楼的层高（米）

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
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false });

// 一段桁架（塔身的一节）：四根弦杆 + 四面的斜腹杆。用于塔身。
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

// 工字钢：上下翼缘 + 腹板，长边沿 z
let beamGeo = null;
function beamGeometry() {
  if (!beamGeo) {
    const flange = 0.12, web = 0.1;
    beamGeo = mergeGeometries([
      new THREE.BoxGeometry(CRANE_BEAM_W, flange, CRANE_BEAM_LEN).translate(0, CRANE_BEAM_H / 2 - flange / 2, 0),
      new THREE.BoxGeometry(CRANE_BEAM_W, flange, CRANE_BEAM_LEN).translate(0, -CRANE_BEAM_H / 2 + flange / 2, 0),
      new THREE.BoxGeometry(web, CRANE_BEAM_H - 2 * flange, CRANE_BEAM_LEN),
      ...[-1,1].flatMap(side=>[.19,1.13].map(distance=>
        new THREE.BoxGeometry(CRANE_BEAM_W*.87,CRANE_BEAM_H-2*flange,.065)
          .translate(0,0,side*(CRANE_BEAM_LEN/2-distance)))),
    ], false);
  }
  return beamGeo;
}

// 贴在水平面上的空心框（落点标记）：外框 w × d（x × z），边宽 t
function outline(w, d, t, material) {
  const g = new THREE.Group();
  const bar = (bw, bd, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.06, bd), material); m.position.set(x, 0, z); g.add(m); };
  bar(w, t, 0, -d / 2 + t / 2); bar(w, t, 0, d / 2 - t / 2);
  bar(t, d - 2 * t, -w / 2 + t / 2, 0); bar(t, d - 2 * t, w / 2 - t / 2, 0);
  return g;
}

export function createTowerCraneView(scene, center = { x: 0, z: 0 }) {
  const root = new THREE.Group();
  root.name = 'tower-crane-lift';
  root.visible = false;
  root.position.set(center.x, 0, center.z);
  scene.add(root);

  // ---------- 地面：一片施工场地，上面是一块 0.25 米高的作业平台（规则层的地面高度就是它） ----------
  const groundTex = soilTexture().clone();
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(52, 52);
  groundTex.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(180, 64), new THREE.MeshStandardMaterial({ map: groundTex, color: 0xc4bba8, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.05;
  ground.receiveShadow = true;
  root.add(ground);
  const padTex = concreteTexture().clone();
  padTex.wrapS = padTex.wrapT = THREE.RepeatWrapping;
  padTex.repeat.set(18, 18);
  padTex.needsUpdate = true;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, CRANE_YARD_FLOOR, 48), new THREE.MeshStandardMaterial({ map: padTex, color: 0xcfccc2, roughness: 0.95 }));
  pad.position.set(12, CRANE_YARD_FLOOR / 2, 4);
  pad.receiveShadow = true;
  root.add(pad);
  addYard(root,true);
  const railing=kit(root);
  for(let floor=1;floor<=3;floor++){
    const y=floor*FLOOR_H;
    for(let j=0;j<=8;j++)railing.box(0xffb940,14+j*2,y+.55,5.05,.08,1.1,.08);
    for(const dy of [.5,1.04])railing.box(0xfec145,22,y+dy,5.05,16.1,.08,.08);
    for(let j=0;j<16;j++)railing.box(j%2?0xf4df92:0x394449,14.5+j,y+.12,5.05,1,.24,.12);
  }
  for(let k=0;k<CRANE_BEAMS;k++){
    for(const side of [-1,1])railing.box(0x5c7180,CRANE_SLOT_X[k],CRANE_ROOF+.025,4.05*side,1,.05,.66);
  }
  railing.build();
  contact(root,18,.311,11,22,15,.52);
  // 料场：压实的土场（比周围的混凝土平台颜色深，一眼能认出来），上面两排枕木，钢梁搁在枕木上
  const yardMat = std(C.yard, { emissive: 0x6a4416, emissiveIntensity: 0, roughness: 0.95 });
  root.add(mesh([box(YARD.x1 - YARD.x0 + 2, 0.04, YARD.z1 - YARD.z0 + 2, (YARD.x0 + YARD.x1) / 2, CRANE_YARD_FLOOR + 0.015, (YARD.z0 + YARD.z1) / 2)], yardMat, false));
  const timber = std(0x6b4f33, { roughness: 0.85 });
  const sleepers = [];
  for (const dz of [-CRANE_BEAM_LEN / 2 + 1.2, CRANE_BEAM_LEN / 2 - 1.2]) sleepers.push(box(YARD.x1 - YARD.x0 - 0.6, 0.14, 0.5, (YARD.x0 + YARD.x1) / 2, CRANE_YARD_FLOOR + 0.07, CRANE_YARD_Z + dz));
  root.add(mesh(sleepers, timber, false));

  // ---------- 塔身：桁架，从作业平台立到回转平台 ----------
  const mast = mesh(trussSection(MAST_W, SLEW_Y - CRANE_YARD_FLOOR, MAST_W, 10), enamel(C.crane));
  mast.position.y = CRANE_YARD_FLOOR;
  root.add(mast);
  // 基础承台和压重
  root.add(mesh([box(6, 1.0, 6, 0, CRANE_YARD_FLOOR + 0.5, 0), box(3.6, 1.4, 3.6, 0, CRANE_YARD_FLOOR + 1.7, 0)], std(0xb9bdb6, { roughness: 0.9 })));

  // ---------- 回转部分：平台、驾驶室、塔帽、平衡臂、起重臂 ----------
  // 整个上车绕塔身转：规则层的回转角 θ = 起重臂的方位角。起重臂沿局部 +x 方向伸出。
  const slew = new THREE.Group();
  slew.position.y = SLEW_Y;
  root.add(slew);
  slew.add(mesh([new THREE.CylinderGeometry(2.0, 2.0, 1.2, 20).translate(0, 0.6, 0)], std(C.steelDark, { metalness: 0.5 })));
  // 驾驶室：挂在平台一侧
  slew.add(castHousing([[2,2,1.8,1.5,1.6,1.9,.105],[2.24,.2,2.04,1.5,2.7,1.9,.075]],std(C.cab)));
  const windows=[], cabin=kit(slew);
  for(const s of [-1,1]){
    windows.push(box(1.72,1.18,.06,1.5,1.84,1.9+s*.91),box(.06,1.18,1.54,1.5+s*1.01,1.84,1.9));
    cabin.box(0x293d47,1.35,1.84,1.9+s*.95,.063,1.22,.046);
    cabin.box(0x293d47,1.5,1.24,1.9+s*.95,1.8,.065,.046);
    cabin.box(C.crane,1.5,.91,1.9+s*.91,1.91,.15,.05);
    cabin.box(0x28353e,2.55,2.52,1.9+s*.57,.2,.2,.39);
    cabin.box(0xffedb6,2.66,2.52,1.9+s*.57,.05,.145,.31);
  }
  cabin.box(0x293d47,2.55,1.84,1.9,.05,1.26,.052);
  cabin.round(0xe96624,1.1,2.94,2.43,.105,.14,.28);
  cabin.build();
  slew.add(glazing(windows));
  // 塔帽：回转平台上方立起来的锥形塔顶，拉杆从塔顶拉到臂端和平衡臂端
  const TOWER_TOP = 8;
  slew.add(mesh([strut([0, 1.2, 0], [0, TOWER_TOP, 0], 0.45, true)], std(C.craneDark, { metalness: 0.3 })));
  // 平衡臂：往 -x 方向伸出，两根下弦杆加一根上弦杆的三角桁架，末端挂配重
  const counterParts = [
    strut([-COUNTER, 1.8, -0.8], [0, 1.8, -0.8], 0.26), strut([-COUNTER, 1.8, 0.8], [0, 1.8, 0.8], 0.26),
    strut([-COUNTER, 3.2, 0], [0, 3.2, 0], 0.26),
  ];
  for (let i = 0; i < 6; i++) {
    const x0 = (-COUNTER * i) / 6, x1 = (-COUNTER * (i + 1)) / 6;
    const flip = i % 2 === 0;
    for (const side of [-1, 1]) {
      counterParts.push(strut([x0, 1.8, side * 0.8], [flip ? x1 : x0, 3.2, 0], 0.1));
      counterParts.push(strut([flip ? x0 : x1, 1.8, side * 0.8], [x1, 3.2, 0], 0.1));
    }
    counterParts.push(strut([x1, 1.8, -0.8], [x1, 1.8, 0.8], 0.1));
  }
  slew.add(mesh(counterParts, std(C.crane, { roughness: 0.5, metalness: 0.3 })));
  // 配重块：用四根吊杆挂在平衡臂的下弦下面
  const weightParts = [box(3.0, 2.2, 2.0, -COUNTER + 1.5, 0.4, 0)];
  for (const dx of [-1.1, 1.1]) for (const dz of [-0.8, 0.8]) weightParts.push(strut([-COUNTER + 1.5 + dx, 1.5, dz], [-COUNTER + 1.5 + dx, 1.75, dz * 0.9], 0.12, true));
  slew.add(mesh(weightParts, std(0x3a4046, { roughness: 0.85 })));
  // 起重臂：沿 +x 方向伸出 CRANE_JIB 米，三角形截面的桁架
  const jibParts = [
    strut([0, 1.6, -0.9], [CRANE_JIB, 1.6, -0.9], 0.24), strut([0, 1.6, 0.9], [CRANE_JIB, 1.6, 0.9], 0.24),
    strut([0, 3.4, 0], [CRANE_JIB, 3.4, 0], 0.24),
  ];
  const BAYS = 10;
  for (let i = 0; i < BAYS; i++) {
    const x0 = (CRANE_JIB * i) / BAYS, x1 = (CRANE_JIB * (i + 1)) / BAYS;
    const flip = i % 2 === 0;
    for (const side of [-1, 1]) {
      jibParts.push(strut([x0, 1.6, side * 0.9], [flip ? x1 : x0, 3.4, 0], 0.11));
      jibParts.push(strut([flip ? x0 : x1, 1.6, side * 0.9], [x1, 3.4, 0], 0.11));
    }
    jibParts.push(strut([x1, 1.6, -0.9], [x1, 1.6, 0.9], 0.1));
  }
  const jib = mesh(jibParts, std(C.crane, { roughness: 0.5, metalness: 0.3 }));
  slew.add(jib);
  // 拉杆：塔顶到臂端、到平衡臂端
  const ties = mesh([
    strut([0, TOWER_TOP, 0], [CRANE_JIB * 0.55, 3.5, 0], 0.12, true), strut([0, TOWER_TOP, 0], [CRANE_JIB * 0.92, 3.5, 0], 0.12, true),
    strut([0, TOWER_TOP, 0], [-COUNTER + 1, 1.9, 0], 0.12, true),
  ], std(C.steelDark, { metalness: 0.5 }));
  slew.add(ties);

  // ---------- 变幅小车和吊钩：挂在起重臂下，沿臂前后移动 ----------
  const trolley = new THREE.Group();
  trolley.add(mesh([box(2.2, 0.5, 2.2, 0, 1.1, 0), box(0.5, 0.5, 1.6, 0, 0.7, -0.7), box(0.5, 0.5, 1.6, 0, 0.7, 0.7)], std(C.craneDark, { metalness: 0.3 })));
  const rollers=kit(trolley);
  for(const side of [-1,1]){
    rollers.box(0xe1a038,0,1.12,side*1.12,2.18,.24,.055);
    for(const x of [-.78,.78]){
      rollers.round(0x252e31,x,1.32,side*1.02,.29,.29,.28,Math.PI/2);
      rollers.round(0x94a5a4,x,1.32,side*1.18,.17,.17,.065,Math.PI/2);
      rollers.round(0x303638,x,1.32,side*1.22,.08,.08,.06,Math.PI/2);
    }
  }
  rollers.build();
  slew.add(trolley);
  const overheadMaterials = [jib.material, ties.material, ...trolley.children.map(child=>child.material)];
  for (const mat of overheadMaterials) mat.transparent = true;
  // 钢丝绳：四根，从小车垂到吊钩；长度随吊钩高度变化
  const ropes = [];
  const ropeMat = std(C.rope, { roughness: 0.4, metalness: 0.6 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), ropeMat);
    rope.userData.offset = [sx * 0.5, sz * 0.5];
    slew.add(rope);
    ropes.push(rope);
  }
  // 吊钩：滑轮组 + 吊杆 + 吊具（横担，底面在滑轮组中心下方 CRANE_HOOK_DROP 米）
  const hookGroup = new THREE.Group();
  hookGroup.add(mesh([
    box(1.2, 0.3, 0.8, 0, 0.3, 0), box(1.2, 0.3, 0.8, 0, -0.3, 0), box(0.2, 0.6, 0.8, -0.5, 0, 0), box(0.2, 0.6, 0.8, 0.5, 0, 0),
    new THREE.CylinderGeometry(.34,.34,1.25,16).rotateZ(Math.PI/2),
  ], std(C.crane, { metalness: 0.35 })));
  const block=kit(hookGroup);
  for(const s of [-1,1]){
    block.box(0x303c44,s*.62,0,0,.065,.66,.69);
    block.box(0xffbc28,s*.655,0,0,.05,.41,.41);
    block.box(0xd1d5c6,s*.695,0,0,.056,.139,.139);
    block.box(0x303c44,0,0,s*.415,1.09,.69,.064);
    for(let i=-2;i<=2;i++) block.box(0xfcc240,i*.19,0,s*.457,.091,.62,.03,0,-.32);
    block.round(0x26323b,0,0,s*.49,.2,.2,.075,Math.PI/2);
    block.round(0xb8c2be,0,0,s*.54,.113,.113,.043,Math.PI/2);
  }
  block.build();
  slew.add(hookGroup);
  // 吊具和吊着的钢梁：一起跟着摆动偏移走（吊具夹着钢梁，钢梁顶面贴着吊具底）
  const rig = new THREE.Group();
  rig.add(mesh([
    box(CRANE_HOOK_HALF * 2, 0.3, CRANE_HOOK_REACH * 2, 0, -CRANE_HOOK_DROP + 0.15, 0),
    box(0.5, 0.12, 0.3, 0, -CRANE_HOOK_DROP + 0.36, CRANE_HOOK_REACH - 0.3), box(0.5, 0.12, 0.3, 0, -CRANE_HOOK_DROP + 0.36, -CRANE_HOOK_REACH + 0.3),
  ], std(C.steelDark, { metalness: 0.5 })));
  hookGroup.add(rig);
  const lines=[];
  const wire=std(0x303d42,{metalness:.3});
  for (const sign of [-1,1]) {
    const line=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,1,8),wire);
    hookGroup.add(line);lines.push(line);
  }
  const up=new THREE.Vector3(0,1,0),end=new THREE.Vector3();
  const harness=kit(rig);
  for(const sign of [-1,1]){
    harness.box(0xffaf22,0,-CRANE_HOOK_DROP+.16,sign*1,.62,.33,.5);
    for(const s of [-1,1])harness.box(0x25343c,s*.28,-CRANE_HOOK_DROP+.1,sign*1,.08,.39,.37);
  }
  harness.build();
  const beamMat = () => enamel(0xabb9c4,.51,.45);
  const carriedBeam = new THREE.Mesh(beamGeometry(), beamMat());
  carriedBeam.position.y = -CRANE_RIG;
  carriedBeam.castShadow = true;
  carriedBeam.visible = false;
  rig.add(carriedBeam);

  // ---------- 料场：5 根钢梁沿 z 摆在垫层上，各自对着楼顶的一个落点 ----------
  const stack = [];
  for (let j = 0; j < CRANE_BEAMS; j++) {
    const m = new THREE.Mesh(beamGeometry(), beamMat());
    m.position.set(LANE_X[j], CRANE_YARD_FLOOR + CRANE_BEAM_H / 2, CRANE_YARD_Z);
    m.castShadow = true;
    root.add(m);
    stack.push(m);
  }

  // ---------- 目标落点：一栋在建楼，钢梁放在楼顶 ----------
  // 楼的骨架：柱子从作业平台通到楼顶，每层铺楼板和边梁。楼顶那一层的板顶面与落点齐平，钢梁就放在板面上。
  // 规则层的"钢梁不能低于屋面进楼"用的就是这里的平面范围和楼顶高度（BUILDING）。
  const frameParts = [];
  const { x0, x1, z0, z1 } = BUILDING;
  // 混凝土：带模板缝和裂纹的贴图。楼板、梁、柱合并成一个网格，按 4 米一个贴图单元重复
  const concreteTex = concreteTexture().clone();
  concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping;
  concreteTex.repeat.set(1 / 4, 1 / 4);
  concreteTex.needsUpdate = true;
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xe4e1d8, roughness: 0.9 });
  // 安全网：楼的北侧、东侧、西侧各挂一面，从地面挂到屋面以上一层。南侧朝向镜头，不挂，否则会挡住落点和吊钩
  const netTex = netTexture().clone();
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  netTex.needsUpdate = true;
  // 网只挂到屋面：施工中的安全网不会高过当前施工层（原来比屋面高出一大截，看着像网把楼包了起来）
  const NET_H = CRANE_ROOF;
  const netFace = (w, x, z, rotY) => {
    const t = netTex.clone();
    t.repeat.set(w / 6, NET_H / 6);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, NET_H), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.92, side: THREE.DoubleSide, roughness: 1, depthWrite: false }));
    m.position.set(x, NET_H / 2, z);
    m.rotation.y = rotY;
    root.add(m);
  };
  netFace(x1 - x0 + 2.4, (x0 + x1) / 2, z0 - 1.2, 0);
  netFace(z1 - z0 + 2.4, x1 + 1.2, (z0 + z1) / 2, Math.PI / 2);
  netFace(z1 - z0 + 2.4, x0 - 1.2, (z0 + z1) / 2, Math.PI / 2);

  for (const cx of [x0 + 0.4, (x0 + x1) / 2, x1 - 0.4]) for (const cz of [z0 + 0.4, z1 - 0.4]) {
    frameParts.push(box(0.8, CRANE_ROOF - CRANE_YARD_FLOOR, 0.8, cx, (CRANE_ROOF + CRANE_YARD_FLOOR) / 2, cz));
  }
  for (let h = FLOOR_H; h <= CRANE_ROOF + 0.5; h += FLOOR_H) {
    frameParts.push(box(x1 - x0, 0.6, 0.5, (x0 + x1) / 2, h - 0.3, z0 + 0.25), box(x1 - x0, 0.6, 0.5, (x0 + x1) / 2, h - 0.3, z1 - 0.25));
    frameParts.push(box(0.5, 0.6, z1 - z0 - 1, x0 + 0.25, h - 0.3, (z0 + z1) / 2), box(0.5, 0.6, z1 - z0 - 1, x1 - 0.25, h - 0.3, (z0 + z1) / 2));
    frameParts.push(box(x1 - x0 - 1, 0.3, z1 - z0 - 1, (x0 + x1) / 2, h - 0.15, (z0 + z1) / 2));
  }
  root.add(mesh(frameParts, concrete));
  // 屋面四周的女儿墙和临边栏杆（施工层的标配）：南侧的栏杆只到齐腰高，不挡住落点
  const PARAPET = 0.35;   // 女儿墙只到脚踝高：再高会在视觉上把落点围起来
  root.add(mesh([
    box(x1 - x0, PARAPET, 0.25, (x0 + x1) / 2, CRANE_ROOF + PARAPET / 2, z0 + 0.125),
    box(0.25, PARAPET, z1 - z0, x1 - 0.125, CRANE_ROOF + PARAPET / 2, (z0 + z1) / 2),
    box(0.25, PARAPET, z1 - z0, x0 + 0.125, CRANE_ROOF + PARAPET / 2, (z0 + z1) / 2),
  ], concrete, false));

  const slots = [];
  for (let i = 0; i < CRANE_BEAMS; i++) {
    // 落点标记：贴在屋面上的金色空心框；下一个该放的最亮
    const frameMat = glow(C.slot, 0.4);
    const frame = outline(CRANE_BEAM_W + 0.9, CRANE_BEAM_LEN + 0.6, 0.22, frameMat);
    frame.position.set(CRANE_SLOT_X[i], CRANE_ROOF + 0.04, 0);
    root.add(frame);
    const piece = new THREE.Mesh(beamGeometry(), new THREE.MeshStandardMaterial({ color: C.beamOk, roughness: 0.4, metalness: 0.5 }));
    piece.position.set(CRANE_SLOT_X[i], CRANE_ROOF + CRANE_BEAM_H / 2, 0);
    piece.visible = false;
    piece.castShadow = true;
    root.add(piece);
    slots.push({ frame, frameMat, piece });
  }
  // 料场里下一根该吊的钢梁：金色空心框
  const laneMat = glow(C.slot, 1);
  const laneFrame = outline(CRANE_BEAM_W + 0.9, CRANE_BEAM_LEN + 0.6, 0.22, laneMat);
  root.add(laneFrame);
  // 吊钩正下方的投影：告诉玩家吊钩（或钢梁）落在哪个支撑面上；对准目标时变成金色
  const shadowMat = glow(0x000000, 0.32);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat);
  root.add(shadow);
  const plumbMat = glow(C.slot, 0.4);
  const plumb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), plumbMat);
  root.add(plumb);

  const placedShift = (s) => new THREE.Vector3(center.x + s.position.x, s.position.y, center.z + s.position.z);
  const first = fitCraneShot(50, 16 / 9);
  const settle = new Map();          // 落点序号 → 钢梁从放下位置滑到落点的过渡
  const lift = { k: 0, x: 0, y: 0, z: 0 }; // 吊起时钢梁从料位滑到吊钩正下方的过渡
  let lastCarrying = -1, lastPlaced = new Set();
  const prevLoad = { x: 0, y: 0, z: 0 };   // 上一帧钢梁的位置：刚放稳的那一根从那里滑到落点

  return {
    root,
    // 镜头要看的点、默认机位（beginHandsOn 和 R 键复位用）
    center: new THREE.Vector3(center.x + first.target.x, first.target.y, center.z + first.target.z),
    cameraFrom: placedShift(first),
    // 按视口求默认机位：整个作业面落在面板、顶栏和对讲栏之外
    shot(fov, aspect, insets) {
      const s = fitCraneShot(fov, aspect, insets);
      return { center: new THREE.Vector3(center.x + s.target.x, s.target.y, center.z + s.target.z), from: placedShift(s) };
    },
    // 切到俯视时淡出吊臂，保留吊具和落点，避免桁架压住对位标记。
    setPitch(sine) {
      const opacity = 1 - .86 * THREE.MathUtils.smoothstep(sine, .77, .95);
      for(const mat of overheadMaterials){
        mat.opacity = opacity;
        mat.depthWrite = opacity > .96;
      }
    },
    show() {
      root.visible = true;
      settle.clear();
      lift.k = 0;
      lastCarrying = -1; lastPlaced = new Set();
    },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面。dt 是这一帧经过的秒数，只用来做两处过渡动画。
    sync(session, dt = 0) {
      // 上车绕塔身转：起重臂的方位角 = 回转角
      slew.rotation.y = -session.angle;
      trolley.position.x = session.r;
      // 吊钩：挂在小车上，钢丝绳的长度 = 小车高度 − 吊钩高度
      const hookY = session.h - SLEW_Y;               // 吊钩相对回转平台的高度
      hookGroup.position.set(session.r, hookY, 0);
      const ropeLen = Math.max(0.3, 1.0 - hookY);
      for (const rope of ropes) {
        const [ox, oz] = rope.userData.offset;
        rope.scale.y = ropeLen;
        rope.position.set(session.r + ox, hookY + ropeLen / 2, oz);
      }

      // 过渡：吊起时钢梁从料位滑到吊钩正下方；放稳时从放下位置滑到落点（都是 0.3 秒内收完）
      if (session.carrying !== lastCarrying) {
        if (session.carrying >= 0 && session.pickedFrom) {
          lift.k = 1;
          lift.x = session.pickedFrom.x - session.x; lift.z = session.pickedFrom.z - session.z;
          lift.y = CRANE_YARD_FLOOR + CRANE_BEAM_H / 2 - (session.h - CRANE_RIG);
        }
        lastCarrying = session.carrying;
      }
      for (const i of session.placed) if (!settle.has(i) && !lastPlaced.has(i)) settle.set(i, { k: 1, x: prevLoad.x - CRANE_SLOT_X[i], y: prevLoad.y - (CRANE_ROOF + CRANE_BEAM_H / 2), z: prevLoad.z });
      lastPlaced = new Set(session.placed);
      const fade = Math.exp(-dt * 10);
      lift.k *= fade;
      for (const s of settle.values()) s.k *= fade;

      // 吊具和钢梁跟着摆动偏移走（规则层的摆动是世界坐标里的偏移，这里换到上车的局部坐标）
      const carrying = session.carrying >= 0;
      const cos = Math.cos(session.angle), sin = Math.sin(session.angle);
      const sx = session.sway.x + lift.k * lift.x, sz = session.sway.z + lift.k * lift.z;
      rig.position.set(sx * cos + sz * sin, 0, -sx * sin + sz * cos);
      rig.rotation.y = session.angle;   // 抵消上车的回转：吊具和钢梁在世界里始终顺着 z 方向
      // 两条吊索从滑轮组连到横担两端，随载荷惯性偏移，吊具不脱节。
      rig.updateMatrix();
      for(let i=0;i<2;i++){
        end.set(0,-CRANE_HOOK_DROP+.35,i?1:-1).applyMatrix4(rig.matrix);
        const line=lines[i];
        line.position.copy(end).multiplyScalar(.5);
        line.scale.y=end.length();
        line.quaternion.setFromUnitVectors(up,end.normalize());
      }
      carriedBeam.visible = carrying;
      carriedBeam.position.y = -CRANE_RIG + lift.k * lift.y;

      const target = session.phase === 'done' ? null : craneTarget(session);
      const st = craneStatus(session);
      const signal=st.aligned?0x80ffd0:0xffbd3d;
      laneMat.color.setHex(signal);
      plumbMat.color.setHex(signal);
      plumbMat.opacity=.92;
      yardMat.emissiveIntensity = carrying ? 0 : 0.23;
      for (let j = 0; j < stack.length; j++) {
        stack[j].visible = !session.used.includes(j);
        stack[j].material.emissive.setHex(!carrying && target?.index===j ? 0xb37624 : 0);
      }
      laneFrame.visible = !carrying && !!target;
      if (target && !carrying) laneFrame.position.set(target.x, CRANE_YARD_FLOOR + 0.06, target.z);
      for (let i = 0; i < slots.length; i++) {
        const placed = session.placed.includes(i);
        const s = settle.get(i);
        slots[i].piece.visible = placed;
        slots[i].piece.position.set(CRANE_SLOT_X[i] + (s ? s.k * s.x : 0), CRANE_ROOF + CRANE_BEAM_H / 2 + (s ? s.k * s.y : 0), s ? s.k * s.z : 0);
        slots[i].frame.visible = !placed;
        const highlight=target?.kind==='slot' && target.index===i;
        slots[i].frameMat.color.setHex(highlight?signal:0x665542);
        slots[i].frameMat.opacity=highlight?1:.49;
      }

      // 投影：贴在吊钩（或钢梁）正下方的支撑面上
      const hx = carrying ? HALF_W : CRANE_HOOK_HALF, hz = carrying ? HALF_LEN : CRANE_HOOK_REACH;
      const top = supportTop(session, session.x, session.z, hx, hz);
      const px = session.x + (carrying ? session.sway.x : 0), pz = session.z + (carrying ? session.sway.z : 0);
      shadow.position.set(px, top + 0.05, pz);
      shadow.scale.set(hx * 2 + 0.1, 1, hz * 2 + 0.1);
      shadowMat.color.set(st.aligned ? C.slot : 0x000000);
      shadowMat.opacity = st.aligned ? 0.6 : 0.32;
      const drop = session.h - (carrying ? CRANE_RIG + CRANE_BEAM_H / 2 : CRANE_HOOK_DROP) - top;
      plumb.visible = drop > 0.4;
      plumb.scale.y = Math.max(0.01, drop);
      plumb.position.set(session.x, top + drop / 2, session.z);
      prevLoad.x = session.x + session.sway.x; prevLoad.y = session.h - CRANE_RIG; prevLoad.z = session.z + session.sway.z;
    },
    get visible() { return root.visible; },
  };
}
