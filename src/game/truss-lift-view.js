// src/game/truss-lift-view.js — 网架吊装的场景层（T24）
// 只负责把规则层的状态画出来：吊钩、吊着的构件、已放稳的段、落点标记、料场、龙门吊。
// 判定全在规则层（truss-lift.js）；这里不读状态、不结算、不碰时钟。
// 场景是游戏层自建的临时摆件：只在吊装进行时显示，不改 construction.js 的网架和履带吊。
//
// 画面上的约定（和规则层的平面坐标一致）：
//   规则层 x 向右、z 向前；镜头开局在屋顶正南侧上方俯视，所以画面里 ↑ = 远离镜头（z 变小）、↓ = 靠近镜头。
//   落点从远到近排成一行，料场在最近处（屋檐边）。
//   龙门吊的立柱在屋顶东西两侧之外，不挡画面；横梁跟着吊钩前后移动，小车跟着吊钩左右移动。
//
// 造型按真实双梁门式起重机：四根由杆件拼成的桁架立柱、两条纵向轨道梁、两根箱形主梁、
// 主梁上的卷扬小车（带卷筒、电机、司机室）、四根钢丝绳、吊钩滑轮组、吊具扁担梁。
// 贴图全部程序生成，不使用外部图片（07-ASSETS 第 7 节要求下载的素材逐项登记授权）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { concreteTexture, bannerTexture } from '../textures.js';
import { BUILDINGS } from '../layout.js';
import { TRUSS_SEGMENTS, TRUSS_YARD, TRUSS_LAND_HEIGHT } from './data/config.js';
import { slotOf } from './truss-lift.js';

const SEG = { w: 40, h: 2.2, d: 1.5 };   // 深 1.5 米：两条边贴上时中心线相距 1.5 米，和规则层的碰撞距离一致
// 吊具的竖向尺寸（相对吊钩组原点，即滑轮组中心）：
//   滑轮组 +0.73 ~ -0.93；吊钩 -0.9 ~ -2.65；扁担梁 -2.65 ~ -3.15（底面 -3.15）。
// 规则层的 h.y 是"构件底面离屋面多高"（0 = 构件落地），所以：
//   空钩时吊钩组原点 = h.y + 3.45，扁担梁底正好落在屋面上（屋面 0.3 米）；
//   吊着构件时原点 = h.y + 3.45 + SEG.h，扁担梁底贴着构件顶面，构件底贴着屋面。
// 上一版把吊钩放在 h.y、构件放在吊钩下方 3.35 米，结果按 Q 只有吊钩在升、构件贴地不动，
// 而且规则认为"升到 3 米就安全"时画面上构件还在屋面高度穿过已装好的段。
const HOOK_ABOVE_ROOF = 3.45;
const COLORS = {
  steel: 0xd8dde2, hook: 0xf3c873, slot: 0xf3c873, yard: 0x8a6a48, rope: 0x1c2226, pad: 0x9aa1a4, yardGlow: 0x6a4416,
  crane: 0xe39a1c, craneDark: 0xb97a12, rail: 0x4a5157, cab: 0xf1f3f0, glass: 0x2b3d47, wheel: 0x2b2f33, stripe: 0x23282c, warn: 0xd8352b,
};
// 主梁高度：高于吊钩最高点（10 米），钢丝绳从主梁上的小车垂下来
const BEAM_Y = 14;

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

// 钢网架的格构贴图：透明底上的银灰钢管（上弦、下弦、斜腹杆、节点），用 alphaTest 透出背后。
// 不用塔吊那张黄色格构：那是塔吊臂的漆色，贴到网架上会变成一摞黄黑箱子。
// 程序绘制，不引入外部图片（07-ASSETS 第 7 节要求下载的素材逐项登记授权）。
let trussTex = null;
function trussLattice() {
  if (trussTex) return trussTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.lineCap = 'round';
  // 上下弦杆
  g.strokeStyle = '#aeb8c0'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(0, 7); g.lineTo(128, 7); g.moveTo(0, 121); g.lineTo(128, 121); g.stroke();
  // 竖杆和斜腹杆
  g.strokeStyle = '#c5ced5'; g.lineWidth = 6;
  g.beginPath();
  g.moveTo(6, 7); g.lineTo(6, 121); g.moveTo(122, 7); g.lineTo(122, 121);
  g.moveTo(6, 7); g.lineTo(64, 121); g.lineTo(122, 7);
  g.stroke();
  // 节点（螺栓球）
  g.fillStyle = '#e3e8ec';
  for (const [x, y] of [[6, 7], [64, 7], [122, 7], [6, 121], [64, 121], [122, 121]]) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
  trussTex = new THREE.CanvasTexture(c);
  trussTex.colorSpace = THREE.SRGBColorSpace;
  trussTex.wrapS = trussTex.wrapT = THREE.RepeatWrapping;
  trussTex.anisotropy = 8;
  return trussTex;
}
function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
  return g;
}
// 两点之间的一根杆件（方钢或圆管）
function strut(ax, ay, az, bx, by, bz, t = 0.3, round = false) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a), len = dir.length();
  const g = round ? new THREE.CylinderGeometry(t / 2, t / 2, len, 8) : new THREE.BoxGeometry(t, len, t);
  g.applyMatrix4(_m4.compose(a.add(b).multiplyScalar(0.5), _q.setFromUnitVectors(UP, dir.normalize()), _one));
  return g;
}
function merged(parts, material, shadow = true) {
  const m = new THREE.Mesh(mergeGeometries(parts, false), material);
  m.castShadow = shadow; m.receiveShadow = shadow;
  return m;
}

export function createTrussLiftView(scene, center = { x: 351, z: -133 }) {
  const root = new THREE.Group();
  root.name = 'truss-lift';
  const gym = BUILDINGS.find((b) => b.id === 'gym');
  const deckY = gym?.height ?? 14;   // 屋顶高度：和 construction.js 的网架、屋面板一致
  const roof = gym?.parts?.[0];
  const roofW = roof?.w ?? 56, roofD = roof?.d ?? 34.8;
  root.position.set(center.x, deckY, center.z);
  root.visible = false;
  scene.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  // 钢网架：银灰钢管格构，贴在构件的各个面上；透明处用 alphaTest 透出背后
  const lattice = (repeatX = 1, repeatY = 1) => {
    const t = trussLattice().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.needsUpdate = true;
    return t;
  };
  const steelMat = () => new THREE.MeshStandardMaterial({
    map: lattice(Math.max(1, Math.round(SEG.w / 2.2)), 1), color: COLORS.steel, roughness: 0.4, metalness: 0.55,
    alphaTest: 0.35, side: THREE.DoubleSide,
  });
  const roofTex = concreteTexture().clone();
  roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
  roofTex.repeat.set(roofW / 12, roofD / 12);
  roofTex.needsUpdate = true;

  // ---- 屋面作业面：和体育馆屋顶一样大，铺一层带分格缝的屋面砂浆，看得出这是屋顶而不是一块悬空板
  const deck = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.3, roofD), new THREE.MeshStandardMaterial({ map: roofTex, color: 0xc9ced0, roughness: 0.9 }));
  deck.position.y = 0.05;
  deck.receiveShadow = true;
  root.add(deck);
  // 屋面分格线：每 6 米一道，让玩家能看出吊钩移动了多少
  const span = Math.max(roofW, roofD);
  const grid = new THREE.GridHelper(span, Math.round(span / 6), 0x6f777c, 0x7b8388);
  grid.scale.set(roofW / span, 1, roofD / span);
  grid.position.y = 0.22;
  grid.material.transparent = true; grid.material.opacity = 0.4;
  root.add(grid);
  // 女儿墙：屋顶四周一圈矮墙
  const parapet = merged([
    box(roofW + 0.6, 0.9, 0.3, 0, 0.65, -roofD / 2 - 0.15), box(roofW + 0.6, 0.9, 0.3, 0, 0.65, roofD / 2 + 0.15),
    box(0.3, 0.9, roofD, -roofW / 2 - 0.15, 0.65, 0), box(0.3, 0.9, roofD, roofW / 2 + 0.15, 0.65, 0),
  ], mat(0xb9bdba, { roughness: 0.85 }));
  root.add(parapet);

  // ---- 料场：木垫板 + 两根枕木，上面叠着还没吊的段（每吊走一段少一段）。空钩阶段垫板会发亮，提示"到这里来吊下一段"
  const yardMat = mat(COLORS.yard, { emissive: COLORS.yardGlow, emissiveIntensity: 0 });
  const yard = new THREE.Mesh(new THREE.BoxGeometry(SEG.w + 3, 0.18, SEG.d + 2), yardMat);
  yard.position.set(TRUSS_YARD.x, 0.3, TRUSS_YARD.z);
  yard.receiveShadow = true;
  root.add(yard);
  root.add(merged([
    box(SEG.w + 4, 0.3, 0.5, TRUSS_YARD.x, 0.2, TRUSS_YARD.z - 1.6), box(SEG.w + 4, 0.3, 0.5, TRUSS_YARD.x, 0.2, TRUSS_YARD.z + 1.6),
  ], mat(0x6b4a2c, { roughness: 0.9 })));
  // 待吊的段：层叠堆放，最上面那层是下一段要吊的
  const stackMat = steelMat();
  const stack = [];
  for (let i = 0; i < TRUSS_SEGMENTS; i++) {
    const layer = Math.floor(i / 2), side = i % 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h * 0.55, SEG.d / 2 - 0.2), stackMat);
    m.position.set(TRUSS_YARD.x, 0.5 + layer * (SEG.h * 0.55 + 0.15) + SEG.h * 0.275, TRUSS_YARD.z + (side ? 0.6 : -0.6));
    m.castShadow = true; m.receiveShadow = true;
    m.name = 'yard-stack';   // 调试和截图脚本按名字数料场上还剩几段
    root.add(m);
    stack.push(m);
  }

  // ---- 落点：空着是金色空心框，下一个该放的那个最亮；放稳后框消失、换成钢构件
  const slots = [];
  const EDGE = 0.35, FW = SEG.w + 0.8, FD = SEG.d + 0.3;
  for (let i = 0; i < TRUSS_SEGMENTS; i++) {
    const p = slotOf(i);
    const frameMat = new THREE.MeshBasicMaterial({ color: COLORS.slot, transparent: true, opacity: 0.35, toneMapped: false });
    const frame = new THREE.Group();
    const edge = (w, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), frameMat);
      m.position.set(x, 0, z);
      frame.add(m);
    };
    edge(FW, EDGE, 0, -FD / 2 + EDGE / 2); edge(FW, EDGE, 0, FD / 2 - EDGE / 2);
    edge(EDGE, FD, -FW / 2 + EDGE / 2, 0); edge(EDGE, FD, FW / 2 - EDGE / 2, 0);
    frame.position.set(p.x, 0.28, p.z);
    // 编号牌：贴在落点左端，俯视时能分清 6 个落点和顺序
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), new THREE.MeshBasicMaterial({ map: bannerTexture(String(i + 1), '#1a1f24', '#f3c873'), toneMapped: false }));
    tag.rotation.x = -Math.PI / 2;
    tag.position.set(-FW / 2 - 1.7, 0.02, 0);
    frame.add(tag);
    root.add(frame);
    const piece = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h, SEG.d), steelMat());
    piece.position.set(p.x, 0.3 + SEG.h / 2, p.z);
    piece.visible = false;
    piece.castShadow = true;
    root.add(piece);
    slots.push({ frame, frameMat, piece });
  }

  // ---- 吊钩：四根钢丝绳 + 吊钩滑轮组 + 吊具扁担梁 + 吊着的构件
  const hookGroup = new THREE.Group();
  hookGroup.name = 'truss-hook';   // 调试和截图脚本按名字找吊钩（旧版是个宽 2.2 的方块，现在是滑轮组）
  const ROPE_GAP = 1.1;   // 四根钢丝绳离中心的距离
  const ropes = [];
  const ropeMat = mat(COLORS.rope, { roughness: 0.4, metalness: 0.6 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6), ropeMat);
    r.userData.offset = [sx * ROPE_GAP, sz * ROPE_GAP];
    hookGroup.add(r);
    ropes.push(r);
  }
  // 滑轮组：上下两块夹板 + 三个滑轮 + 吊钩
  const hookParts = [
    box(3.4, 0.35, 1.2, 0, 0.55, 0), box(3.4, 0.35, 1.2, 0, -0.75, 0),      // 上下夹板
    box(0.3, 1.3, 1.2, -1.5, -0.1, 0), box(0.3, 1.3, 1.2, 1.5, -0.1, 0),    // 侧板
  ];
  for (const x of [-0.9, 0, 0.9]) hookParts.push(new THREE.CylinderGeometry(0.5, 0.5, 0.32, 14).rotateX(Math.PI / 2).translate(x, -0.1, 0));
  const hookYellow = merged(hookParts, mat(COLORS.hook, { roughness: 0.45, metalness: 0.3, emissive: 0x3a2c0a }));
  hookGroup.add(hookYellow);
  const hookSteel = merged([
    new THREE.CylinderGeometry(0.16, 0.16, 1.1, 8).translate(0, -1.45, 0),
    new THREE.TorusGeometry(0.5, 0.13, 8, 16, Math.PI * 1.45).rotateZ(Math.PI * 0.72).translate(0, -2.15, 0),
  ], mat(0x3b4046, { roughness: 0.4, metalness: 0.7 }));
  hookGroup.add(hookSteel);
  // 吊具扁担梁：两根钢梁 + 四个吊点，底面在 -3.15（见文件头的吊具尺寸），构件顶面贴着它
  const spreader = merged([
    box(SEG.w - 1, 0.5, 0.5, 0, -2.9, -SEG.d / 2 + 0.2), box(SEG.w - 1, 0.5, 0.5, 0, -2.9, SEG.d / 2 - 0.2),
    box(0.5, 0.5, SEG.d - 0.4, 0, -2.9, 0), box(0.35, 1.1, 0.35, 0, -2.3, 0),
  ], mat(COLORS.craneDark, { roughness: 0.5, metalness: 0.3 }));
  hookGroup.add(spreader);
  root.add(hookGroup);
  const carried = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h, SEG.d), steelMat());
  carried.castShadow = true;
  carried.visible = false;
  root.add(carried);

  // ---- 龙门吊
  const craneMat = mat(COLORS.crane, { roughness: 0.5, metalness: 0.35 });
  const craneDark = mat(COLORS.craneDark, { roughness: 0.55, metalness: 0.35 });
  const darkMat = mat(COLORS.wheel, { roughness: 0.5, metalness: 0.5 });
  const railX = roofW / 2 + 2.6;          // 轨道梁在屋顶东西两侧外
  const legTop = BEAM_Y + 0.2, legBase = -deckY;   // 立柱从地面立到主梁底
  const legs = [], legBraces = [], legFeet = [], legWheels = [], rails = [];
  for (const side of [-1, 1]) {
    const x = side * railX;
    for (const z of [-roofD / 2 + 1.5, roofD / 2 - 1.5]) {
      const half = 0.9;   // 立柱截面半宽：四根弦杆
      for (const [dx, dz] of [[-half, -half], [half, -half], [-half, half], [half, half]]) legs.push(strut(x + dx, legBase, z + dz, x + dx, legTop, z + dz, 0.32));
      // 四面斜腹杆，每 3 米一层
      const bays = Math.round((legTop - legBase) / 3);
      for (let k = 0; k < bays; k++) {
        const y0 = legBase + ((legTop - legBase) * k) / bays, y1 = legBase + ((legTop - legBase) * (k + 1)) / bays;
        const flip = k % 2 === 0;
        const a = flip ? -half : half, b = -a;
        legBraces.push(strut(x + a, y0, z - half, x + b, y1, z - half, 0.16));
        legBraces.push(strut(x + a, y0, z + half, x + b, y1, z + half, 0.16));
        legBraces.push(strut(x - half, y0, z + a, x - half, y1, z + b, 0.16));
        legBraces.push(strut(x + half, y0, z + a, x + half, y1, z + b, 0.16));
        // 水平横杆
        legBraces.push(strut(x - half, y1, z - half, x + half, y1, z - half, 0.16), strut(x - half, y1, z + half, x + half, y1, z + half, 0.16));
      }
      // 行走台车：底梁 + 两个车轮
      legFeet.push(box(2.6, 1.0, 5.2, x, legBase + 0.9, z));
      legWheels.push(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 16).rotateZ(Math.PI / 2).translate(x, legBase + 0.7, z - 1.6));
      legWheels.push(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 16).rotateZ(Math.PI / 2).translate(x, legBase + 0.7, z + 1.6));
    }
    // 同一侧两根立柱之间的纵向轨道梁（工字钢）和斜撑
    rails.push(box(1.0, 1.3, roofD + 2, x, legTop + 0.65, 0));
    for (let k = 0; k < 6; k++) {
      const y0 = legBase + ((legTop - legBase) * k) / 6, y1 = legBase + ((legTop - legBase) * (k + 1)) / 6;
      const zA = k % 2 === 0 ? -roofD / 2 + 1.5 : roofD / 2 - 1.5, zB = -zA;
      legBraces.push(strut(x, y0, zA, x, y1, zB, 0.22));
    }
  }
  root.add(merged(legs, craneMat), merged(legBraces, craneDark), merged(legFeet, craneDark), merged(legWheels, darkMat), merged(rails, mat(COLORS.rail, { roughness: 0.4, metalness: 0.7 })));
  // 轨道梁顶面的钢轨
  root.add(merged([
    box(0.3, 0.25, roofD + 2, -railX, legTop + 1.4, 0), box(0.3, 0.25, roofD + 2, railX, legTop + 1.4, 0),
  ], darkMat));

  // ---- 主梁（两根箱形梁 + 端梁 + 走台栏杆），整体跟随吊钩前后移动
  const bridge = new THREE.Group();
  const beamZ = 2.6;   // 两根主梁离中心的距离
  const beamParts = [];
  for (const dz of [-beamZ, beamZ]) {
    beamParts.push(box(railX * 2 + 1.6, 1.9, 1.3, 0, BEAM_Y + 1.6, dz));       // 箱形主梁
    beamParts.push(box(railX * 2 + 1.6, 0.2, 0.5, 0, BEAM_Y + 2.65, dz));      // 上翼缘
    beamParts.push(box(railX * 2 + 1.6, 0.2, 0.5, 0, BEAM_Y + 0.55, dz));      // 下翼缘
    // 主梁侧面的加劲肋
    for (let x = -railX + 3; x < railX; x += 4.5) beamParts.push(box(0.18, 1.9, 1.5, x, BEAM_Y + 1.6, dz));
  }
  for (const side of [-1, 1]) beamParts.push(box(1.3, 1.5, beamZ * 2 + 2.4, side * (railX + 0.2), BEAM_Y + 1.5, 0));   // 端梁
  bridge.add(merged(beamParts, craneMat));
  // 走台和栏杆（靠北侧）
  const rail = [];
  for (let x = -railX + 1; x <= railX - 1; x += 2.2) rail.push(strut(x, BEAM_Y + 2.7, -beamZ - 0.9, x, BEAM_Y + 3.9, -beamZ - 0.9, 0.1));
  rail.push(strut(-railX + 1, BEAM_Y + 3.9, -beamZ - 0.9, railX - 1, BEAM_Y + 3.9, -beamZ - 0.9, 0.12));
  rail.push(strut(-railX + 1, BEAM_Y + 3.3, -beamZ - 0.9, railX - 1, BEAM_Y + 3.3, -beamZ - 0.9, 0.08));
  bridge.add(merged(rail, mat(COLORS.stripe, { roughness: 0.6 })));
  bridge.add(merged([box(railX * 2 - 1, 0.12, 0.9, 0, BEAM_Y + 2.7, -beamZ - 0.45)], mat(0x5c646b, { roughness: 0.7, metalness: 0.4 })));
  bridge.add(merged([
    box(0.5, 0.5, 0.12, -railX + 1.6, BEAM_Y + 1.6, beamZ + 0.72), box(0.5, 0.5, 0.12, railX - 1.6, BEAM_Y + 1.6, beamZ + 0.72),
  ], mat(COLORS.warn, { roughness: 0.6 })));
  bridge.position.z = TRUSS_YARD.z;
  root.add(bridge);

  // ---- 小车：车架 + 卷筒 + 电机 + 司机室，跟随吊钩左右移动
  const trolley = new THREE.Group();
  trolley.add(merged([
    box(5.4, 0.7, beamZ * 2 + 1.2, 0, BEAM_Y + 2.95, 0),                       // 车架
    box(0.5, 0.5, beamZ * 2 + 0.6, -2.2, BEAM_Y + 2.6, 0), box(0.5, 0.5, beamZ * 2 + 0.6, 2.2, BEAM_Y + 2.6, 0),
  ], craneDark));
  trolley.add(merged([
    new THREE.CylinderGeometry(0.85, 0.85, 3.2, 18).rotateZ(Math.PI / 2).translate(0, BEAM_Y + 4.1, 0),      // 卷筒
    box(1.4, 1.2, 1.6, -2.6, BEAM_Y + 4.0, 0),                                                               // 减速箱
    box(1.1, 1.0, 1.2, 2.6, BEAM_Y + 4.0, 0),                                                               // 电机
  ], mat(0x596068, { roughness: 0.45, metalness: 0.6 })));
  // 司机室：挂在小车南侧（镜头一侧）下方
  trolley.add(merged([
    box(3.0, 2.4, 2.4, 3.6, BEAM_Y - 0.4, beamZ + 1.9),
    box(3.2, 0.2, 2.6, 3.6, BEAM_Y + 0.9, beamZ + 1.9),
  ], mat(COLORS.cab, { roughness: 0.6 })));
  trolley.add(merged([
    box(2.4, 1.2, 0.1, 3.6, BEAM_Y - 0.1, beamZ + 3.12), box(0.1, 1.2, 1.8, 2.08, BEAM_Y - 0.1, beamZ + 1.9),
  ], mat(COLORS.glass, { roughness: 0.15, metalness: 0.5 })));
  trolley.add(merged([box(0.3, 1.6, 0.3, 3.6, BEAM_Y + 1.6, beamZ + 1.9)], darkMat));
  root.add(trolley);

  const ROPE_TOP = BEAM_Y + 2.6;

  return {
    root,
    // 镜头注视点：略偏西北，让屋顶落在画面中下部，不被左上角的面板挡住
    center: new THREE.Vector3(center.x - 8, deckY + 1, center.z - 6),
    // 镜头机位：屋顶正南侧上方俯视。这样画面里 ↑ 对应规则层的 up（z 变小）。
    cameraFrom: new THREE.Vector3(center.x - 8, deckY + 76, center.z + 36),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      const h = session.hook;
      bridge.position.z = h.z;
      trolley.position.set(h.x, 0, h.z);
      // 吊钩组原点：空钩时扁担梁底落在屋面上；吊着构件时扁担梁底贴着构件顶面（见文件头的吊具尺寸）
      const carrying = session.carrying >= 0;
      // 构件底面离屋面的高度：规则层把"吊钩离地低于 TRUSS_LAND_HEIGHT"算作落地，
      // 所以这个范围内构件贴在屋面上（和已放稳的段一样高），升出这个范围后才跟着吊钩升高。
      // 直接用 h.y 的话，吊起的那一刻吊钩可能停在 0~0.5 米之间，构件会悬在垫板上方。
      const segBottom = 0.3 + Math.max(0, h.y - TRUSS_LAND_HEIGHT);
      const hookY = carrying ? segBottom + SEG.h + (HOOK_ABOVE_ROOF - 0.3) : h.y + HOOK_ABOVE_ROOF;
      hookGroup.position.set(h.x, hookY, h.z);
      // 四根钢丝绳：从滑轮组顶到小车车架
      const len = Math.max(0.2, ROPE_TOP - hookY - 0.73);
      for (const r of ropes) {
        const [ox, oz] = r.userData.offset;
        r.scale.y = len;
        r.position.set(ox, 0.73 + len / 2, oz);
      }
      carried.visible = carrying;
      if (carrying) carried.position.set(h.x, segBottom + SEG.h / 2, h.z);
      yardMat.emissiveIntensity = session.phase === 'pickup' ? 1 : 0;
      const next = session.placed.length;   // 下一个要放的落点
      // 料场堆叠：已放稳的 + 正吊着的都不在料场了；最后一段吊起后料场清空
      const onYard = TRUSS_SEGMENTS - next - (session.carrying >= 0 ? 1 : 0);
      for (let i = 0; i < stack.length; i++) stack[i].visible = i < onYard;
      for (let i = 0; i < slots.length; i++) {
        const placed = i < next;
        slots[i].piece.visible = placed;
        slots[i].frame.visible = !placed;
        slots[i].frameMat.opacity = i === next ? 1 : 0.3;
      }
    },
    // 目标落点的世界坐标（给调试和截图脚本用）
    slotWorld(index) {
      const p = slotOf(index);
      return new THREE.Vector3(center.x + p.x, deckY, center.z + p.z);
    },
    yardWorld() {
      return new THREE.Vector3(center.x + TRUSS_YARD.x, deckY, center.z + TRUSS_YARD.z);
    },
    get visible() { return root.visible; },
  };
}
