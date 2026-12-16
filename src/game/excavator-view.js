// src/game/excavator-view.js — 挖掘机出土的场景层（E28）
// 只负责把规则层的状态画出来；判定全在规则层（excavator.js），这里不读状态、不结算、不碰时钟。
//
// 规则层的坐标系：挖掘机在原点，回转角 θ；铲斗在方位 θ 上、大臂伸出的距离处（bucketPos 给出）。
// 画面上：上车绕履带转（回转角），大臂和斗杆按规则层给出的铲斗位置摆成一条"手臂"，铲斗按翻转角度转。
// 土堆挖一次少一点；卡车车斗里的土逐渐变高，装满后开走、换下一辆空车。
import {castHousing,glazing,enamel} from './machine-finish.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soilTexture } from '../textures.js';
import { EXC_TRUCKS, EXC_TRUCK_ANGLE, EXC_DUMP_REACH, EXC_DUMP_MIN_HEIGHT } from './data/config.js';
import { kit, contact, addYard, earthPile, soilBurst } from './machine-yard.js';
import { createBucket, bucketPinHeight, bucketPose, bucketLip } from './excavator-bucket.js';
import { pileScale, PILE_X, PILE_Z, PILE_RADIUS } from './excavator-soil.js';
import { bucketPos, excavatorAim } from './excavator.js';

const C = Object.freeze({
  machine: 0xe8a01c, machineDark: 0xb97a12, steelDark: 0x36414a, steel: 0x4a5157, track: 0x2b2f33,
  cab: 0xf1f3f0, glass: 0x2b3d47, tire: 0x1f2327,
});
const PIVOT_Y = 2.2;            // 大臂根部的铰点离地高度
const PIVOT_R = 1.2;            // 铰点离回转中心的距离（米）
const BOOM_LEN = 6.4;           // 大臂长度
const STICK_LEN = 4.6;          // 斗杆长度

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
  soil.repeat.set(22, 22);
  soil.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(125, 48), new THREE.MeshStandardMaterial({ map: soil, color: 0xc9b79c, roughness: 1 }));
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

  addYard(root,false);
  const burst=soilBurst(root);

  // ---------- 挖掘机（按真实液压挖掘机的结构搭：履带底盘、回转平台、发动机罩和配重、
  //            驾驶室、带折角的动臂、斗杆、铲斗，每处铰接各有一根油缸） ----------
  // 履带底盘：不转。两条履带，每条由驱动轮、引导轮、支重轮和一圈履带板组成
  contact(root,0,.064,0,10.1,6.9,.76);
  for(const side of [-1,1]) contact(root,0,.075,side*1.3,8.8,1.74,.91);
  const trackMat = enamel(0x444548,.88,.34);
  const TRACK_L = 6.6, TRACK_Z = 1.3, TRACK_W = 0.8;
  const trackParts = [];
  const wheelParts = [];
  const hubs=kit(root);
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
      hubs.box(0x485054,x-.061*Math.sin(rot),y+.061*Math.cos(rot),z,.082,.036,TRACK_W*.94,0,rot);
      trackParts.push(box(0.42, 0.1, TRACK_W, x, y, z, 0, 0, rot));
    }
    // 驱动轮（后端）、引导轮（前端）、支重轮
    wheelParts.push(new THREE.CylinderGeometry(0.52, 0.52, TRACK_W * 0.8, 14).rotateX(Math.PI / 2).translate(-TRACK_L / 2 + 0.55, 0.55, z));
    wheelParts.push(new THREE.CylinderGeometry(0.5, 0.5, TRACK_W * 0.8, 14).rotateX(Math.PI / 2).translate(TRACK_L / 2 - 0.55, 0.55, z));
    for (let k = 0; k < 6; k++) wheelParts.push(new THREE.CylinderGeometry(0.24, 0.24, TRACK_W * 0.85, 10).rotateX(Math.PI / 2).translate(-TRACK_L / 2 + 1.3 + k * 0.8, 0.3, z));
    for(const x of [-2.75,2.75]){
      const disc=(color,r,offset,depth)=>hubs.round(color,x,.55,z+side*offset,r,r,depth,Math.PI/2);
      disc(0x535d60,.38,.344,.064);
      disc(0x20292e,.29,.38,.024);
      disc(0xb88838,.17,.405,.058);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        hubs.round(0xb3b6ab,x+.232*Math.cos(a),.55+.232*Math.sin(a),z+side*.4,.031,.031,.034,Math.PI/2);
      }
    }
    for(let j=0;j<6;j++) hubs.round(0x667177,-2+j*.8,.3,z+side*.35,.115,.115,.042,Math.PI/2);
    // 行走架（履带梁）
    wheelParts.push(box(TRACK_L - 1.4, 0.5, 0.45, 0, 0.62, z));
  }
  hubs.build();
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
  const bodyMat = enamel(0xf3a721);
  const darkMat = std(C.machineDark, { roughness: 0.55, metalness: 0.3 });
  // 上车的布局按真实挖掘机：驾驶室在前部一侧，动臂在前部另一侧，两者并排、互不遮挡。
  // 动臂在 z = 0（见下面 boom 的位置），所以驾驶室整体放在 z = 1.45 那一侧（局部 +z）。
  // 原来驾驶室的 z 范围是 0.275–1.725，和动臂（z ±0.35）在 0.275–0.35 重叠，动臂根部会从驾驶室里穿过去。
  const CAB_Z = 1.45;
  slew.add(castHousing([
    [4.6,.5,3.4,-.5,.25,0,.075],              // 回转平台
    [2.3,1.5,3.3,-1.3,1.2,0,.13],               // 发动机罩
    [1.1,1.25,3.35,-3,.9,0,.24],             // 配重（后部最厚的一块）
    [1.3,.9,.9,1.5,.75,0,.08],               // 动臂根部的支座（在中间）
    [2.2,.55,1.4,1,.55,CAB_Z,.075],          // 驾驶室底座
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
  slew.add(castHousing([[2.03,.17,1.59,1.1,3.2,CAB_Z,.065]],std(C.cab)));
  slew.add(glazing([
    box(1.7,1.45,.06,1.1,2.35,CAB_Z-.7),
    box(1.7, 1.45, 0.06, 1.1, 2.35, CAB_Z + 0.7), box(0.06, 1.45, 1.25, 2.03, 2.35, CAB_Z), box(0.06, 1.45, 1.25, 0.17, 2.35, CAB_Z),
    box(0.1, 0.35, 0.3, 2.1, 2.9, CAB_Z + 0.85),
  ]));

  const cab=kit(slew);
  cab.box(0x253640,1.1,1.202,CAB_Z,1.88,.822,1.37);
  cab.box(C.cab,2.049,1.12,CAB_Z,.07,.61,1.355);
  cab.box(0x26343a,2.095,1.11,CAB_Z,.04,.4,1.12);
  for(let i=-4;i<=4;i++)cab.box(0x50606a,2.127,1.11,CAB_Z+i*.12,.034,.344,.038);
  cab.box(0x273336,2.107,.747,CAB_Z,.18,.112,1.436);
  for(let i=-3;i<=3;i++)cab.box(i%2===0?0xe8ab26:0x222936,2.205,.747,CAB_Z+i*.19,.022,.1,.186);
  cab.box(0x26343a,2.06,1.525,CAB_Z,.095,.205,1.393);
  cab.box(0x26343a,2.066,3.075,CAB_Z,.086,.086,1.385);
  cab.box(0x202c33,2.085,2.05,CAB_Z,.035,1.02,.031,0,0);
  cab.box(0x202c33,2.092,2.55,CAB_Z,.034,.037,.72);
  for(const z of [-.47,.47]){
    cab.box(0x26343a,2.03,3.13,CAB_Z+z,.25,.28,.425);
    cab.box(0xffedc7,2.16,3.13,CAB_Z+z,.045,.178,.315);
  }
  for(const x of [.2,1.12,2])for(const side of [-1,1])cab.box(0xf1e7ce,x,2.02,CAB_Z+side*.72,.08,2.2,.095);
  for(const side of [-1,1]){
    cab.box(0x273841,1.1,3.09,CAB_Z+side*.73,1.95,.095,.1);
    cab.box(0x273841,1.1,1.645,CAB_Z+side*.73,1.88,.06,.08);
    cab.box(0x273841,1.12,2.35,CAB_Z+side*.764,.056,1.42,.036);
    cab.box(C.glass,1.1,1.2,CAB_Z+side*.68,1.84,.78,.085);
    cab.box(C.machine,1.1,1.57,CAB_Z+side*.74,1.9,.095,.095);
    cab.box(0x313943,-1.34,1.16,side*1.68,1.88,.74,.12);
    for(let j=0;j<7;j++)cab.box(0x82817c,-2.08+j*.24,1.17,side*1.746,.056,.63,.04);

  }
  cab.round(0xf36521,.46,3.42,CAB_Z,.13,.15,.3);
  // Anti-slip sill, engine handrail and reflective counterweight corners.
  for(const side of [-1,1]) {
    cab.box(0x303a42,-.6,.29,side*1.71,4.42,.16,.068);
    cab.box(0x303a42,-3.09,.63,side*1.69,.85,.42,.05);
    for(let n=0;n<3;n++)cab.box(0xffca49,-3.34+n*.245,.63,side*1.73,.115,.42,.038,0,side*.48);
    cab.box(0xca3521,-3.56,1.19,side*1.32,.09,.23,.43);
    cab.box(0x353d44,-1.33,2.44,side*1.45,2.1,.065,.065);
    for(const x of [-2.34,-.33]) cab.box(0x353d44,x,2.18,side*1.45,.065,.57,.065);
    cab.box(0x272f38,1.83,1.74,CAB_Z+side*.79,.21,.055,.07);
    for(let j=0;j<8;j++)cab.box(0x4e5961,-1.98+j*.19,2.017,side*.61,.055,.026,1.11);
  }
  cab.round(0x292f32,-1.6,2.68,-1.2,.119,.119,1.23);
  cab.round(0x636763,-1.6,2.41,-1.2,.148,.148,.79);
  cab.round(0x22292c,-1.6,3.31,-1.2,.154,.143,.065);
  for(const side of [-1,1]){
    cab.box(0x303f44,-1.34,1.62,side*1.657,1.86,.038,.036);
    for(const x of [-2.19,-.49]) for(const y of [.86,1.45])
      cab.round(0xc2c5ba,x,y,side*1.753,.029,.029,.04,Math.PI/2);
  }
  cab.build();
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
  const trim = kit(boom);
  for(const side of [-1,1]) {
    for(const [x,y] of [[0,0],[BOOM_LEN*KNEE,kneeY],[BOOM_LEN,0]]){
      trim.round(0x41484b,x,y,side*.43,.195,.195,.14,Math.PI/2);
      trim.round(0xc7c8bf,x,y,side*.52,.106,.106,.06,Math.PI/2);
    }
    const slope=Math.atan2(kneeY,BOOM_LEN*KNEE);
    trim.box(0x333c41,1.82,.52,side*.36,1.9,.27,.035,0,slope);
    for(let i=0;i<3;i++)trim.box(0xffdc79,2.12+.175*i,.61+.053*i,side*.39,.07,.28,.02,0,slope-.38);
  }
  // Paired hydraulic lines fixed to the boom, with collars on the bends.
  const hoses=[];
  for(const z of [-.19,.19]){
    const curve=new THREE.CatmullRomCurve3([
      [.38,.49],[.71,.83],[BOOM_LEN*KNEE, kneeY+.59],[BOOM_LEN-.74,.73],[BOOM_LEN-.22,.26]
    ].map(([x,y])=>new THREE.Vector3(x,y,z)));
    hoses.push(new THREE.TubeGeometry(curve,26,.043,7,false));
    for(const t of [.13,.5,.86]){
      const p=curve.getPoint(t);
      trim.box(0xb6b8ad,p.x,p.y,p.z,.095,.115,.12,0,Math.atan2(curve.getTangent(t).y,curve.getTangent(t).x));
    }
  }
  boom.add(mesh(hoses,std(0x253038,{roughness:.84}),false));
  trim.build();
  const stick = new THREE.Group();         // 斗杆：铰在动臂末端，根部往上伸出一截（装斗杆油缸的）
  stick.add(mesh([
    boomTaper(0.8, 0.5, -0.2, 0, STICK_LEN, 0),
    boomTaper(0.55, 0.8, -1.2, 0.75, -0.2, 0),
    new THREE.CylinderGeometry(0.34, 0.34, 0.85, 14).rotateX(Math.PI / 2).translate(0, 0, 0),
  ], boomMat));
  const { bucket, load: loadMesh, rocker, link } = createBucket();
  boom.add(stick);
  stick.add(bucket, rocker, link);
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
    cyl.g.position.set(ax, ay, z);
    cyl.g.rotation.set(0, 0, ang - Math.PI / 2);
    cyl.barrelMesh.scale.set(1, len * k, 1);
    cyl.barrelMesh.position.set(0, len * k / 2, 0);
    cyl.rodMesh.scale.set(1, len * (1 - k), 1);
    cyl.rodMesh.position.set(0, len * k + len * (1 - k) / 2, 0);
  }
  const boomCylL = makeCylinder(0.34, 0.18), boomCylR = makeCylinder(0.34, 0.18);
  const stickCyl = makeCylinder(0.3, 0.16), bucketCyl = makeCylinder(0.26, 0.14);

  // ---------- 土堆：挖一次少一截 ----------
  const dirt=soilTexture().clone();
  dirt.wrapS=dirt.wrapT=THREE.RepeatWrapping;dirt.repeat.set(2,2);
  const pile=earthPile(std(0xc79770,{map:dirt,roughness:1,flatShading:true}));
  pile.position.set(PILE_X, 0, PILE_Z);
  const pileShadow = contact(root,PILE_X,.085,PILE_Z,11,11,.62);
  pile.castShadow = true; pile.receiveShadow = true;
  root.add(pile);
  // 土堆上的一圈标记：告诉玩家"挖这里"
  const pileRing = new THREE.Mesh(new THREE.RingGeometry(PILE_RADIUS+.14, PILE_RADIUS+.26, 80), new THREE.MeshBasicMaterial({ color: 0xf3c873, transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false }));
  pileRing.rotation.x = -Math.PI / 2;
  pileRing.position.set(PILE_X, 0.12, PILE_Z);
  root.add(pileRing);

  // ---------- 卡车：停在挖掘机旁边，车斗对着铲斗 ----------
  const truck=new THREE.Group();
  const bedX=0;
  truck.rotation.y=-EXC_TRUCK_ANGLE;
  const bed=kit(truck);
  const frame=0x36434c,paint=0x367a99,white=0xebece4,glass=0x254353;
  bed.box(frame,.9,1,0,7.65,.45,1.92);
  bed.box(paint,0,1.48,0,5.34,.38,2.8);
  bed.box(white,3.91,1.89,0,2.46,1.45,2.62);
  bed.box(white,3.91,3.54,0,2.54,.18,2.75);
  bed.box(glass,3.91,2.95,0,2.32,1.04,2.58);
  bed.box(frame,5.16,1.78,0,.12,.9,2.21);
  for(const x of [-2.56,2.56])bed.box(paint,x,2.26,0,.18,1.38,2.8);
  for(const side of [-1,1]){
    const z=side*1.37;
    bed.box(paint,0,2.26,z,5.32,1.38,.14);
    for(let i=-3;i<=3;i++)bed.box(0x66a4b8,i*.79,2.28,side*1.48,.1,1.29,.13);
    bed.box(0x8fb9c0,0,2.92,z,5.4,.12,.27);
    bed.box(0xe6d899,0,1.69,side*1.52,5.29,.12,.07);
    for(const x of [2.84,3.51,5.01])bed.box(white,x,3,z*.94,.14,1,.14);
    bed.box(0xffe8ab,5.23,1.55,side*1.03,.1,.21,.43);
    bed.box(frame,4.96,2.82,side*1.55,.18,.44,.18);
    bed.box(frame,3.28,1.34,side*1.39,1.35,.18,.18);
    bed.box(frame,3.83,2.32,side*1.34,.33,.074,.06);
    bed.box(paint,3.9,1.98,side*1.33,2.38,.19,.04);
    bed.box(frame,2.7,1.71,side*1.31,.12,1.75,.09);
    bed.box(frame,1.27,.98,side*1.19,1.29,.74,.54);
    bed.box(0x8d9da2,1.27,1,side*1.25,1.19,.61,.5);
    for(const x of [.91,1.64])bed.box(frame,x,1,side*1.51,.08,.65,.055);
    for(let i=0;i<7;i++)bed.box(i%2?0xffefc8:0xc44a36,-2.25+i*.75,1.49,side*1.46,.68,.12,.06);
    for(const x of [-1.81,-.29,3.98]){
      bed.box(frame,x,1.488,side*1.24,1.41,.08,.56);
      bed.box(0x202627,x-.733,1.16,side*1.24,.06,.63,.48);
      bed.box(0xd9b452,x,1.48,side*1.532,.2,.06,.025);
      bed.round(C.tire,x,.76,side*1.16,.71,.71,.48,Math.PI/2);
      bed.round(0x95a3a5,x,.76,side*1.4,.43,.43,.1,Math.PI/2);
      bed.round(frame,x,.76,side*1.46,.21,.21,.1,Math.PI/2);
      for(let i=0;i<6;i++)bed.round(0x29343c,x+.31*Math.cos(i*Math.PI/3),.76+.31*Math.sin(i*Math.PI/3),side*1.46,.046,.046,.04,Math.PI/2);
    }
  }
  bed.build();contact(truck,.9,.12,0,12.2,5.4,.8);
  const standby=truck.clone();
  const bedGeo=new THREE.BoxGeometry(5.01,1.25,2.52,18,1,10);
  const vertices=bedGeo.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i);
    if(vertices.getY(i)>0){
      const crest=.44*Math.max(0,1-(x/2.5)**2-(z/1.28)**2);
      vertices.setY(i,.56+crest+.068*Math.sin(x*4.7+z*7.5));
    }
  }
  bedGeo.computeVertexNormals();
  const departingSoil=new THREE.Mesh(bedGeo,pile.material);
  departingSoil.position.y=2.325;
  standby.add(departingSoil);
  root.add(standby);
  let exchange=0;
  // 车斗里的土：高度随装载量变化
  const bedLoad = departingSoil.clone();
  bedLoad.position.set(bedX, 1.7, 0);
  bedLoad.visible = false;
  truck.add(bedLoad);
  // 车斗上方的落料圈：告诉玩家"倒这里"
  const dumpRing = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.24, 54), new THREE.MeshBasicMaterial({ color: 0xf3c873, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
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
    sync(session,dt=0,events={},wet=0) {
      const p = bucketPos(session);
      const lip = (events.dug || events.dumped || events.spilled) ? bucketLip(p,session.angle,session.bucket) : null;
      burst(session,lip,events,dt,wet);
      if(!session.elapsed)exchange=0;
      if(events.truckDone && session.phase!=='done')exchange=1;
      exchange=Math.max(0,exchange-dt*.37);
      const travel=1-exchange;
      standby.visible=exchange>0 && travel<.92;
      standby.position.z=-EXC_DUMP_REACH-30*travel*travel;
      if(standby.visible)standby.scale.setScalar(Math.min(1,(.92-travel)*7));
      // 后一辆沿侧向车道驶入，前一辆向前驶离。
      const bend=Math.min(1,exchange/.72)**2*Math.PI/2;
      truck.rotation.y=-EXC_TRUCK_ANGLE+bend;
      truck.position.z=-EXC_DUMP_REACH-9*Math.sin(bend);
      truck.position.x=-9*(1-Math.cos(bend));
      // 上车回转：规则层的方位角 → 上车的朝向
      slew.rotation.y = -session.angle;
      // 两段连杆的解析解：已知根部铰点 P 和铲斗末端 B，求肘部 E
      const px = PIVOT_R, py = PIVOT_Y - 1.5;
      const bx = p.reach, by = bucketPinHeight(p.y,session.bucket) - slew.position.y;      // 铲斗末端（局部坐标：大臂所在平面内）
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
      const pose = bucketPose(stickAngle,session.bucket);
      bucket.rotation.z = pose.rotation;
      rocker.position.set(STICK_LEN+pose.baseX,0,0);
      rocker.rotation.z = pose.rockerAngle;
      link.position.set(STICK_LEN+pose.x,pose.y,0);
      link.rotation.z = pose.linkAngle;
      // 三根油缸：按各自的两个铰点位置摆放。坐标都在上车的局部平面里（x 沿上车前方、y 向上）。
      // 方向：动臂从根部 P 指向肘部 E（角 a）；斗杆从肘部 E 指向铲斗（角 stickAngle）；斗杆背面是垂直于斗杆朝上的一侧（角 stickAngle + 90°）。
      const boomDirX = Math.cos(a), boomDirY = Math.sin(a);
      const stickDirX = Math.cos(stickAngle), stickDirY = Math.sin(stickAngle);
      const backX = Math.cos(stickAngle + Math.PI / 2), backY = Math.sin(stickAngle + Math.PI / 2);   // 斗杆背面（朝上）的方向
      // 动臂油缸（两根，在动臂两侧）：平台前部 → 动臂折角下方一点
      const kneeX = px + boomDirX * BOOM_LEN * KNEE - boomDirY * kneeY;
      const kneeY2 = py + boomDirY * BOOM_LEN * KNEE + boomDirX * kneeY;
      const boomCylX = kneeX + .26*boomDirY, boomCylY = kneeY2 - .26*boomDirX;
      placeCylinder(boomCylL, 1.78, 0.52, boomCylX, boomCylY, 0.45);
      placeCylinder(boomCylR, 1.78, 0.52, boomCylX, boomCylY, -0.45);
      placeCylinder(stickCyl, kneeX, kneeY2+.34, ex-stickDirX*1.2+backX*.75, ey-stickDirY*1.2+backY*.75, 0);
      const endX=ex+stickDirX*(STICK_LEN+pose.x)+backX*pose.y;
      const endY=ey+stickDirY*(STICK_LEN+pose.x)+backY*pose.y;
      placeCylinder(bucketCyl,ex+stickDirX*.58+backX*.42,ey+stickDirY*.58+backY*.42,endX,endY,0);
      // 斗里的土：装满才显示
      loadMesh.visible = session.load > 0.5;
      const scale = pileScale(session);
      pile.visible = pileShadow.visible = scale > 0;
      pile.scale.setScalar(scale);
      pileShadow.scale.setScalar(scale);
      pileRing.scale.setScalar(scale);
      const aim=excavatorAim(session);
      pileRing.visible=session.phase==='dig';
      pileRing.material.color.setHex(aim.ready?0x83ffd2:0xffd16f);
      // 车斗里的土：高度随装载量
      const fill=session.trucks>=EXC_TRUCKS?1:session.truck;
      bedLoad.visible=fill>0.02;
      bedLoad.scale.y=Math.max(.05,fill);
      bedLoad.position.y=1.7+bedLoad.scale.y*.625;
      dumpRing.visible=session.phase==='haul';
      dumpRing.material.color.setHex(aim.ready?0x82eca9:aim.heightOk?0xffcd68:0xef6a5a);
    },
    get visible() { return root.visible; },
  };
}
