// src/game/concrete-pour-view.js — 混凝土浇筑的场景层
// 只负责把规则层的状态画出来；判定全在规则层（concrete-pour.js），这里不读状态、不结算、不碰时钟。
//
// 作业面是一栋正在施工的楼房的顶层：下面几层已经建好（带窗的立面），顶层是敞开的框架，
// 楼板架在这一层上，模板是木胶合板、里面铺着钢筋网片。两侧和背面挂着脚手架安全网，正面朝向镜头不遮挡。
// 布料机是真实的移动式混凝土布料机：带轮的底座、立柱、平衡臂、桁架悬臂、卷扬小车、软管和出料口。
// 贴图全部用项目现有的程序化贴图（textures.js），不引入外部图片。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { concreteTexture, plywoodTexture, rebarGridTexture, netTexture } from '../textures.js';
import { POUR_CELLS, POUR_FIELD, POUR_MIN, POUR_MAX, POUR_MAX_FILL } from './data/config.js';
import { cellSpan, cellAt, cellOk } from './concrete-pour.js';

const W = POUR_FIELD.x * 2;            // 楼板宽度（米）
const D = 18;                          // 楼板进深（米）
const FLOOR_H = 4.2;                   // 每层层高（米）
const FLOORS = 5;                      // 已建成的层数
const SLAB_T = 0.5;                    // 楼板厚度（米）
const COL_H = 1.6;                     // 混凝土在模板里的可见高度（米），对应规则层的 POUR_MAX_FILL
const RAIL_Y = 7.5;                    // 布料机悬臂离楼板面的高度（米）

const C = Object.freeze({
  steel: 0xb9c2c8, steelDark: 0x596068, machine: 0xe39a1c, machineDark: 0xb97a12,
  hose: 0x1f2428, wet: 0xa8a196, wetDark: 0x857f75, good: 0x58b87c, over: 0xe0584c, warn: 0xf3c873,
  form: 0x8a6238, beam: 0xc9c6bd, column: 0xd2cfc6,
});

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
  return g;
}
// 两点之间的一根杆（圆管或方钢）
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
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...extra });

// 湿混凝土的表面贴图：深浅不匀的灰、带一点冷色，像刚浇下的混凝土
function wetTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let seed = 77;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 128, 128);
  // 斑驳要淡：新浇的混凝土表面整体均匀，只有轻微的深浅变化。对比度太大会像大理石。
  for (let i = 0; i < 220; i++) {
    const light = rnd() > 0.5;
    g.fillStyle = light ? `rgba(248,246,240,${0.04 + rnd() * 0.09})` : `rgba(120,114,105,${0.03 + rnd() * 0.08})`;
    const r = 4 + rnd() * 16;
    g.beginPath(); g.ellipse(rnd() * 128, rnd() * 128, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '250,248,242' : '92,87,80'},${rnd() * 0.25})`; g.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// 标尺牌：竖着的窄牌子，上面画出合格区间（绿）和溢出区（红），底下一截灰色是"还没浇够"
function gaugeTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1b2024'; g.fillRect(0, 0, 32, 128);
  // 从下往上：0 → 底部，POUR_MAX_FILL → 顶部
  const yOf = (v) => 128 - (v / POUR_MAX_FILL) * 128;
  g.fillStyle = '#596068'; g.fillRect(10, yOf(POUR_MIN), 12, 128 - yOf(POUR_MIN));           // 浇不够
  g.fillStyle = '#5fbf82'; g.fillRect(10, yOf(POUR_MAX), 12, yOf(POUR_MIN) - yOf(POUR_MAX)); // 合格
  g.fillStyle = '#e0584c'; g.fillRect(10, 0, 12, yOf(POUR_MAX));                              // 溢出
  g.fillStyle = '#e8e4da';
  g.fillRect(10, yOf(POUR_MIN) - 1, 12, 2);
  g.fillRect(10, yOf(POUR_MAX) - 1, 12, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createConcretePourView(scene, center = { x: -120, z: -260 }) {
  const root = new THREE.Group();
  root.name = 'concrete-pour';
  root.visible = false;
  root.position.set(center.x, 0, center.z);
  scene.add(root);
  const top = FLOOR_H * FLOORS;            // 楼板面所在的高度（模板顶面）
  const slabY = top;                       // 模板底板的上表面

  // ---------- 1. 楼体：下面几层的主体已经完成，顶层在浇楼板 ----------
  // 主体施工阶段的楼还是灰色的混凝土框架：柱子、每层的楼板边梁、中间是还没砌墙的窗洞。外装还没做。
  const concreteTex = concreteTexture().clone();
  concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping;
  concreteTex.repeat.set(6, 4);
  concreteTex.needsUpdate = true;
  const frameMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xd7d5cc, roughness: 0.92 });
  // 每层的楼板边梁（外圈一圈厚带）
  const bands = [];
  for (let f = 0; f < FLOORS; f++) bands.push(box(W + 6, 1.0, D + 6, 0, f * FLOOR_H + 0.5, 0));
  // 柱子：沿四周每隔一段一根，从下往上通到顶
  for (let i = 0; i <= 6; i++) {
    const x = -W / 2 - 3 + (i * (W + 6)) / 6;
    for (const side of [-1, 1]) bands.push(box(0.9, top, 0.9, x, top / 2, side * (D / 2 + 2.55)));
  }
  for (let j = 1; j < 4; j++) {
    const z = -D / 2 - 3 + (j * (D + 6)) / 4;
    for (const side of [-1, 1]) bands.push(box(0.9, top, 0.9, side * (W / 2 + 2.55), top / 2, z));
  }
  root.add(mesh(bands, frameMat));
  // 窗洞里的暗部：楼板和楼板之间是空的，从外面看进去是深色（还没砌墙、没装窗）
  const voids = [];
  for (let f = 0; f < FLOORS - 1; f++) voids.push(box(W + 5.2, FLOOR_H - 1.0, D + 5.2, 0, f * FLOOR_H + FLOOR_H / 2, 0));
  // 里面再放一层浅色的"内墙"，让窗洞不是纯黑的，像隔着一段距离看到对面的墙
  root.add(mesh(voids, std(0x2c3236, { roughness: 1 })));
  const inner = new THREE.Mesh(new THREE.BoxGeometry(W + 1, top - SLAB_T, D + 1), std(0x8f948f, { roughness: 1 }));
  inner.position.y = (top - SLAB_T) / 2;
  root.add(inner);
  // 楼板厚度
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 6, SLAB_T, D + 6), std(0xb9bdb6));
  slab.position.y = top - SLAB_T / 2;
  slab.receiveShadow = true;
  root.add(slab);

  // ---------- 2. 顶层的框架：柱子、四周的梁 ----------
  const frame = [];
  const colT = 0.9;
  for (let i = 0; i <= 4; i++) {
    const x = -W / 2 - 3 + (i * (W + 6)) / 4;
    for (const side of [-1, 1]) frame.push(box(colT, FLOOR_H, colT, x, top + FLOOR_H / 2, side * (D / 2 + 3 - colT / 2)));
  }
  frame.push(box(W + 6, 0.9, 0.8, 0, top + FLOOR_H - 0.45, D / 2 + 2.6));   // 背面和正面的梁
  frame.push(box(W + 6, 0.9, 0.8, 0, top + FLOOR_H - 0.45, -D / 2 - 2.6));
  frame.push(box(0.8, 0.9, D + 6, -W / 2 - 2.6, top + FLOOR_H - 0.45, 0));
  frame.push(box(0.8, 0.9, D + 6, W / 2 + 2.6, top + FLOOR_H - 0.45, 0));
  root.add(mesh(frame, std(C.column, { roughness: 0.9 })));

  // ---------- 3. 脚手架和安全网：两侧和背面（正面朝镜头，不挂） ----------
  const netTex = netTexture().clone();
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  netTex.repeat.set(6, 5);
  netTex.needsUpdate = true;
  const netMat = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, roughness: 1, alphaTest: 0.05 });
  const netH = top + FLOOR_H;
  for (const side of [-1, 1]) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(D + 8, netH), netMat);
    net.rotation.y = Math.PI / 2;
    net.position.set(side * (W / 2 + 5), netH / 2, 0);
    root.add(net);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W + 10, netH), netMat);
  back.position.set(0, netH / 2, -(D / 2 + 5));
  root.add(back);

  // ---------- 4. 模板：木胶合板底模 + 钢筋网片 ----------
  const plyTex = plywoodTexture().clone();
  plyTex.wrapS = plyTex.wrapT = THREE.RepeatWrapping;
  plyTex.repeat.set(W / 2.4, D / 2.4);
  plyTex.needsUpdate = true;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, D), new THREE.MeshStandardMaterial({ map: plyTex, roughness: 0.9 }));
  deck.position.y = slabY + 0.08;
  deck.receiveShadow = true;
  root.add(deck);
  const formY = slabY + 0.16;              // 模板上表面，混凝土从这里往上堆
  // 侧模板（木方）：前后左右一圈
  const forms = [];
  for (const side of [-1, 1]) forms.push(box(W + 0.5, 0.5, 0.25, 0, formY + 0.25, side * (D / 2 + 0.12)));
  for (const side of [-1, 1]) forms.push(box(0.25, 0.5, D, side * (W / 2 + 0.12), formY + 0.25, 0));
  root.add(mesh(forms, std(C.form, { roughness: 0.92 })));

  // 钢筋网片：每格一张，没浇的地方透出钢筋；混凝土盖上来后被盖住
  const rebarTex = rebarGridTexture().clone();
  rebarTex.wrapS = rebarTex.wrapT = THREE.RepeatWrapping;
  rebarTex.repeat.set(6, 6);
  rebarTex.needsUpdate = true;
  const rebarMat = new THREE.MeshStandardMaterial({ map: rebarTex, transparent: true, roughness: 0.55, metalness: 0.5, opacity: 0.95 });
  const cellW = W / POUR_CELLS;
  const rebars = [];
  for (let i = 0; i < POUR_CELLS; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(cellW - 0.2, D - 0.3), rebarMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(cellSpan(i).center, formY + 0.03, 0);
    root.add(m);
    rebars.push(m);
  }
  // 格线：格与格之间一条白色的细线，平铺在模板上、从后缘通到前缘。
  // 没有它，8 个格子之间只有钢筋网片的拼缝，几乎分不清哪里是一格；摊料又是按格线算的，玩家必须看得见格线在哪。
  const cellLines = [];
  for (let i = 1; i < POUR_CELLS; i++) cellLines.push(box(0.12, 0.03, D - 0.3, cellSpan(i).left, formY + 0.05, 0));
  // 两端也各画一条，标出楼板的边界
  cellLines.push(box(0.12, 0.03, D - 0.3, -W / 2 + 0.06, formY + 0.05, 0), box(0.12, 0.03, D - 0.3, W / 2 - 0.06, formY + 0.05, 0));
  root.add(mesh(cellLines, new THREE.MeshBasicMaterial({ color: 0xfaf7ef, toneMapped: false }), false));

  // ---------- 5. 每格的混凝土：有厚度的湿混凝土 ----------
  const wetMatBase = { map: wetTexture(), roughness: 0.38, metalness: 0.04 };
  const cells = [];
  for (let i = 0; i < POUR_CELLS; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(cellW - 0.12, 1, D - 0.2), new THREE.MeshStandardMaterial({ color: C.wet, ...wetMatBase }));
    m.position.set(cellSpan(i).center, formY, 0);
    m.scale.y = 0.001; m.visible = false;
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    cells.push(m);
  }

  // ---------- 6. 标尺：跟着布料机移动的一根标尺柱，只标出料口正下方那一格 ----------
  // 楼板前缘有边梁和护栏，立在前缘的牌子从俯视的镜头看会被挡住（试过两版都看不清），
  // 所以精确读数只给当前正在浇的那一格：一根跟着布料机左右移动的标尺柱，立在楼板后部，周围没有遮挡。
  // 其它格的状态靠混凝土的颜色区分（见下面 sync：没浇够是黄色，合格是绿色，溢出是红色）。
  const railZForGauge = -D / 2 - 2.4;   // 和下面轨道的 z 相同（布料机站在后侧的轨道上）
  const gaugeTex = gaugeTexture();
  const gaugeH = (COL_H + 1.1) * 1.5;                       // 牌子比混凝土的最大高度高出一截，指针到顶也不会超出
  const gaugeW = 2.6;
  const gauge = new THREE.Group();
  // 立在楼板后部、布料机轨道的前面：跟着布料机左右移动，所以不会和布料机的底座撞在一起
  gauge.position.set(0, formY, railZForGauge + 1.6);
  // 两根立柱 + 一块朝上倾斜的牌面（镜头从前上方俯视，竖直的牌面会被压扁，所以要往后仰）
  const lean = -0.5;
  gauge.add(mesh([
    strut([-gaugeW / 2, 0, 0], [-gaugeW / 2, gaugeH, 0], 0.1, true),
    strut([gaugeW / 2, 0, 0], [gaugeW / 2, gaugeH, 0], 0.1, true),
  ], std(C.steelDark), false));
  const face = new THREE.Group();
  face.position.set(0, gaugeH / 2, 0.1);
  face.rotation.x = lean;
  const board = new THREE.Mesh(new THREE.BoxGeometry(gaugeW, gaugeH, 0.1), std(0xf4f2ea, { roughness: 0.85 }));
  face.add(board);
  // 左边的色带：下灰（还没浇够）、中绿（合格）、上红（溢出）
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(gaugeW * 0.34, gaugeH - 0.18), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false }));
  strip.position.set(-gaugeW * 0.3, 0, 0.055);
  face.add(strip);
  // 两道刻度线：合格下限（80%）和上限（100%）
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x2c3236, toneMapped: false });
  for (const v of [POUR_MIN, POUR_MAX]) {
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(gaugeW * 0.56, 0.06), tickMat);
    tick.position.set(gaugeW * 0.2, gaugeY(v), 0.056);
    face.add(tick);
  }
  // 指针：一根横杆，跟着当前格混凝土的高度上下移动。白色 = 还没浇够，绿色 = 合格，红色 = 溢出
  const pointerPlain = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const pointerOk = new THREE.MeshBasicMaterial({ color: 0x1f8f56, toneMapped: false });
  const pointerOver = new THREE.MeshBasicMaterial({ color: 0xd8433a, toneMapped: false });
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(gaugeW * 0.7, 0.11, 0.05), pointerPlain);
  pointer.position.set(gaugeW * 0.18, gaugeY(0), 0.09);
  face.add(pointer);
  gauge.add(face);
  root.add(gauge);
  // 规则层的高度（0..POUR_MAX_FILL）换算成牌面上的纵向位置：牌面从下到上对应 0 → POUR_MAX_FILL
  function gaugeY(v) {
    return (v / POUR_MAX_FILL - 0.5) * (gaugeH - 0.18);
  }

  // ---------- 7. 布料机：底座、立柱、平衡臂、桁架悬臂、小车、软管、出料口 ----------
  const machineMat = std(C.machine, { roughness: 0.5, metalness: 0.25 });
  const machineDark = std(C.machineDark, { roughness: 0.55, metalness: 0.3 });
  const steelMat = std(C.steel, { roughness: 0.4, metalness: 0.6 });
  const carriage = new THREE.Group();
  // 整机立在楼板后侧的轨道上，悬臂朝前伸到楼板上方（见下面 sync 里的朝向）
  // 底座：一块方形的钢底板，立柱从中间立起，四角用斜撑撑到立柱中部（爬升式布料机的底座是这样的）。
  // 第一版做成了横跨楼板的门架，两根横梁挡住了楼板上的格子。
  const baseParts = [
    box(4.6, 0.35, 4.6, 0, 0.175, 0),                     // 底板
    box(0.9, 0.9, 0.9, 0, 0.8, 0),                        // 柱脚
  ];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) baseParts.push(box(0.7, 0.5, 0.7, sx * 1.9, 0.6, sz * 1.9));
  carriage.add(mesh(baseParts, machineDark));
  // 立柱
  carriage.add(mesh([new THREE.CylinderGeometry(0.5, 0.6, RAIL_Y - 1.2, 12).translate(0, (RAIL_Y + 1.2) / 2, 0)], machineMat));
  // 四根斜撑：从底板的四角撑到立柱约一半的高度
  const braces = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    braces.push(strut([sx * 1.9, 0.85, sz * 1.9], [sx * 0.45, RAIL_Y * 0.48, sz * 0.45], 0.16));
  }
  carriage.add(mesh(braces, machineMat));
  // 回转台：平衡臂、悬臂、顶部的卷扬和驾驶室都绕立柱转动。整机站在楼板后侧的轨道上，
  // 回转台转 90°，悬臂朝前（+z）伸到楼板上方；小车沿悬臂走，出料口就能到达楼板上的任意一格。
  const turntable = new THREE.Group();
  turntable.rotation.y = -Math.PI / 2;   // 局部的 +x 变成世界的 +z（朝镜头方向）
  carriage.add(turntable);
  // 平衡臂（配重）和配重块：在悬臂的反方向，也就是楼板后侧
  turntable.add(mesh([box(5.5, 0.5, 0.5, -3.2, RAIL_Y - 0.2, 0)], machineMat));
  turntable.add(mesh([box(1.6, 1.5, 1.5, -5.2, RAIL_Y - 0.9, 0)], std(0x3a4046, { roughness: 0.8 })));
  // 悬臂：三角桁架，从立柱伸向出料端
  const boomParts = [];
  const boomLen = 9;
  for (const dy of [0, 1.1]) boomParts.push(strut([0.4, RAIL_Y + dy, 0], [boomLen, RAIL_Y + dy + 0.5, 0], 0.16, true));
  for (let i = 0; i <= 8; i++) {
    const t0 = i / 8, t1 = (i + 1) / 8;
    const p0 = [0.4 + t0 * (boomLen - 0.4), RAIL_Y + t0 * 0.5], p1 = [0.4 + t1 * (boomLen - 0.4), RAIL_Y + t1 * 0.5];
    boomParts.push(strut([p0[0], p0[1], 0], [p1[0], p1[1] + 1.1, 0], 0.08, true));
    boomParts.push(strut([p0[0], p0[1] + 1.1, 0], [p1[0], p1[1], 0], 0.08, true));
  }
  boomParts.push(strut([0.4, RAIL_Y, 0], [0.4, RAIL_Y + 1.1, 0], 0.16, true));
  boomParts.push(strut([boomLen, RAIL_Y + 0.5, 0], [boomLen, RAIL_Y + 1.6, 0], 0.16, true));
  // 立柱顶上的斜拉杆
  boomParts.push(strut([0, RAIL_Y + 4.2, 0], [boomLen * 0.6, RAIL_Y + 1.55, 0], 0.07, true));
  turntable.add(mesh(boomParts, machineMat));
  // 立柱顶部（卷扬和驾驶室）
  turntable.add(mesh([box(1.5, 1.3, 1.5, 0, RAIL_Y + 3.5, 0), new THREE.CylinderGeometry(0.32, 0.32, 1.6, 10).rotateZ(Math.PI / 2).translate(0.8, RAIL_Y + 2.6, 0)], machineDark));
  // 驾驶室的玻璃
  turntable.add(mesh([box(1.2, 0.7, 1.52, 0, RAIL_Y + 3.6, 0.01)], std(0x2b3d47, { roughness: 0.15, metalness: 0.5 })));
  root.add(carriage);

  // 小车、软管和出料口：挂在回转台上，沿悬臂走（局部坐标：x = 沿悬臂离立柱的距离）
  const trolley = new THREE.Group();
  trolley.add(mesh([box(1.1, 0.4, 1.2, 0, 0, 0)], machineDark));
  const hoseMat = std(C.hose, { roughness: 0.85 });
  // 软管：一节一节的波纹管，出料时伸长、末端轻微摆动
  const hose = mesh([new THREE.CylinderGeometry(0.17, 0.17, 1, 10).translate(0, -0.5, 0)], hoseMat);
  // 出料口（喇叭口）
  const nozzle = mesh([new THREE.CylinderGeometry(0.2, 0.4, 0.7, 14).translate(0, -0.35, 0)], steelMat);
  trolley.add(hose, nozzle);
  turntable.add(trolley);
  // 轨道（固定）：铺在模板后方的楼板上，布料机整机在它上面左右行走（移动式布料机的真实工作方式）。
  // 放在后侧，不挡楼板上的格子。
  const railZ = -D / 2 - 2.4;
  for (const dz of [-0.9, 0.9]) root.add(mesh([box(W + 5, 0.22, 0.3, 0, slabY + 0.11, railZ + dz)], steelMat));
  root.add(mesh([box(W + 5, 0.08, 2.2, 0, slabY + 0.04, railZ)], std(0x6b7075, { roughness: 0.9 })));

  // 出料时的混凝土流：从出料口垂到料面的一根料柱，落点一圈飞溅
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1, 8), std(0x8a857c, { roughness: 0.45 }));
  stream.visible = false;
  root.add(stream);
  const splash = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.9, 20), new THREE.MeshBasicMaterial({ color: 0xa8a29a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  splash.rotation.x = -Math.PI / 2;
  splash.visible = false;
  root.add(splash);

  // ---------- 8. 工地细节：料堆、护栏、标语牌 ----------
  const groundMat = std(0xb4ab9a, { roughness: 1 });
  const pad = new THREE.Mesh(new THREE.CircleGeometry(46, 40), groundMat);
  pad.rotation.x = -Math.PI / 2; pad.position.y = 0.06; pad.receiveShadow = true;
  root.add(pad);
  // 砂石料堆：三个并排的圆锥
  for (const [x, r, h, color] of [[-W / 2 - 14, 4.2, 2.6, 0x9b8b72], [-W / 2 - 5, 3.6, 2.2, 0xb3a48a], [W / 2 + 10, 4.5, 2.8, 0x8d7f68]]) {
    const pile = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), std(color, { roughness: 1 }));
    pile.position.set(x, h / 2, D / 2 + 12);
    pile.castShadow = true; pile.receiveShadow = true;
    root.add(pile);
  }
  // 楼层四周的临边护栏（顶层）：立杆加两道横杆，警示色
  const rails = [];
  const railH = 1.25;
  for (let x = -W / 2 - 2.6; x <= W / 2 + 2.6; x += 2.1) {
    rails.push(strut([x, top, D / 2 + 2.6], [x, top + railH, D / 2 + 2.6], 0.09, true));
    rails.push(strut([x, top, -D / 2 - 2.6], [x, top + railH, -D / 2 - 2.6], 0.09, true));
  }
  for (const y of [top + railH, top + railH * 0.55]) {
    rails.push(strut([-W / 2 - 2.6, y, D / 2 + 2.6], [W / 2 + 2.6, y, D / 2 + 2.6], 0.07, true));
    rails.push(strut([-W / 2 - 2.6, y, -D / 2 - 2.6], [W / 2 + 2.6, y, -D / 2 - 2.6], 0.07, true));
    rails.push(strut([-W / 2 - 2.6, y, -D / 2 - 2.6], [-W / 2 - 2.6, y, D / 2 + 2.6], 0.07, true));
    rails.push(strut([W / 2 + 2.6, y, -D / 2 - 2.6], [W / 2 + 2.6, y, D / 2 + 2.6], 0.07, true));
  }
  root.add(mesh(rails, std(0xd8b23a, { roughness: 0.6, metalness: 0.2 }), false));

  return {
    root,
    // 镜头要看的点：楼板中段
    center: new THREE.Vector3(center.x, slabY + 4.5, center.z - 2),
    // 镜头机位：从楼板正前上方看，稍微偏一侧，能同时看到楼板面和布料机的悬臂
    cameraFrom: new THREE.Vector3(center.x + 5, slabY + 25, center.z + 34),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      const x = session.x;
      // 整机沿楼板后侧的轨道左右移动，位置和出料口对齐；出料口在悬臂末端，位于楼板中段偏后
      carriage.position.set(x, slabY, railZ);
      // 小车停在悬臂的末端（局部坐标：x = 离立柱的距离）。悬臂从立柱处（RAIL_Y）到末端抬高 0.5，桁架高 1.1，小车在上弦上
      const armT = 1;
      trolley.position.set(boomLen, RAIL_Y + armT * 0.5 + 1.1, 0);
      const pouring = session.pouring && session.phase === 'pour';
      // 软管：按出料状态伸长或收起，出料时轻微摆动
      const hoseLen = pouring ? 2.8 : 1.6;
      hose.scale.y = hoseLen;
      hose.position.y = -0.2;
      nozzle.position.y = -0.2 - hoseLen - 0.35;
      // 出料时的料柱和飞溅
      const index = cellAt(x);
      const cellTop = index >= 0 ? formY + Math.max(0, Math.min(1, session.cells[index] / POUR_MAX_FILL)) * COL_H : formY;
      // 出料口尖端的世界高度：小车高度 + 软管长度 + 喇叭口
      const nozzleTip = slabY + trolley.position.y + nozzle.position.y - 0.35;
      const outZ = railZ + boomLen;           // 出料口在楼板上的前后位置
      stream.visible = pouring && index >= 0 && nozzleTip > cellTop;
      if (stream.visible) {
        const len = nozzleTip - cellTop;
        stream.scale.y = len;
        stream.position.set(x, cellTop + len / 2, outZ);
      }
      splash.visible = pouring && index >= 0;
      if (splash.visible) {
        const pulse = 1 + Math.sin(session.elapsed * 14) * 0.18;
        splash.scale.set(pulse, pulse, pulse);
        splash.position.set(x, cellTop + 0.03, outZ);
      }
      // 标尺柱跟着布料机移动，指针指着当前这一格的混凝土高度（牌面从下到上对应 0 → POUR_MAX_FILL）
      gauge.position.x = x;
      if (index >= 0) {
        const fill = Math.min(POUR_MAX_FILL, session.cells[index]);
        pointer.position.y = gaugeY(fill);
        pointer.material = cellOk(session.cells[index]) ? pointerOk : session.cells[index] > POUR_MAX ? pointerOver : pointerPlain;
      }
      // 出料时悬臂末端有轻微的抖动（机器在受力）
      trolley.rotation.z = pouring ? Math.sin(session.elapsed * 17) * 0.004 : 0;
      // 每格的混凝土：有厚度，浇够了变绿、溢出变红；钢筋网片被混凝土盖住
      for (let i = 0; i < POUR_CELLS; i++) {
        const fill = session.cells[i];
        const m = cells[i];
        m.visible = fill > 0.015;
        m.scale.y = Math.max(0.001, Math.min(1, fill / POUR_MAX_FILL) * COL_H);
        m.position.y = formY + m.scale.y / 2;
        const ok = fill >= POUR_MIN && fill <= POUR_MAX;
        // 颜色一眼区分：没浇够是黄色，合格是绿色，溢出是红色（规则层 cellOk 的判定）
        m.material.color.setHex(ok ? C.good : fill > POUR_MAX ? C.over : C.wet);
        m.material.roughness = ok ? 0.3 : 0.42;
        rebars[i].visible = fill < 0.03;
        // 指针：跟到这一格混凝土的高度；合格是绿、溢出是红、还没浇够是白
        // 指针在牌面上的位置：牌面从下到上对应 0 → POUR_MAX_FILL
      }
    },
    get visible() { return root.visible; },
  };
}
