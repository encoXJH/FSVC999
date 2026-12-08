// src/game/concrete-pour-view.js — 混凝土浇筑的场景层
// 只负责把规则层的状态画出来：模板楼板（分格）、每格里的混凝土、标定线、布料杆和出料口。
// 判定全在规则层（concrete-pour.js）；这里不读状态、不结算、不碰时钟。
// 场景是游戏层自建的临时摆件：只在浇筑进行时显示。
//
// 画面上的约定（和规则层的坐标一致）：规则层 x 向右（-POUR_FIELD.x .. POUR_FIELD.x），格子从左到右。
// 镜头从楼板正南侧上方看：画面里 ← → 和规则层一致。
import * as THREE from 'three';
import { concreteTexture } from '../textures.js';
import { POUR_CELLS, POUR_FIELD, POUR_MIN, POUR_MAX, POUR_MAX_FILL } from './data/config.js';
import { cellSpan } from './concrete-pour.js';

const COLOR = Object.freeze({
  slab: 0xb9bdba, form: 0x6b4a2c, steel: 0xd8dde2,
  wet: 0x5d5751, good: 0x82eca9, over: 0xef6a5a, empty: 0xf3c873,   // wet：刚浇下的湿混凝土，比灰白的模板深得多，一眼看得出哪格有料
  cart: 0xe39a1c, cartDark: 0xb97a12, hose: 0x23282c,
});
// 楼板下方"墙体"的高度（米）：让楼板看上去是架在楼板上的一块模板
const BASE_H = 6;
// 混凝土柱的最大可见高度（米）：对应规则层的 POUR_MAX_FILL
const COL_H = 3;

export function createConcretePourView(scene, center = { x: -120, z: -150 }) {
  const root = new THREE.Group();
  root.name = 'concrete-pour';
  root.visible = false;
  root.position.set(center.x, 0, center.z);
  scene.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
  const box = (w, h, d, color, x, y, z, extra) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extra));
    m.position.set(x, y, z);
    return m;
  };

  // ---- 支撑楼板的墙体和模板底板
  const W = POUR_FIELD.x * 2, D = 16;
  const slabTex = concreteTexture().clone();
  slabTex.wrapS = slabTex.wrapT = THREE.RepeatWrapping;
  slabTex.repeat.set(W / 8, D / 8);
  slabTex.needsUpdate = true;
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 2, BASE_H, D + 2), new THREE.MeshStandardMaterial({ map: slabTex, color: 0xc2c6c3, roughness: 0.9 }));
  base.position.y = BASE_H / 2;
  base.receiveShadow = true;
  root.add(base);
  // 模板底板
  const deck = box(W, 0.3, D, COLOR.slab, 0, BASE_H + 0.15, 0);
  deck.receiveShadow = true;
  root.add(deck);
  const TOP = BASE_H + 0.3;   // 模板面

  // ---- 两侧的模板（木方）和端部封板
  for (const side of [-1, 1]) root.add(box(W + 0.6, 1.2, 0.5, COLOR.form, 0, TOP + 0.6, side * (D / 2 + 0.25)));
  for (const side of [-1, 1]) root.add(box(0.5, 1.2, D, COLOR.form, side * (W / 2 + 0.25), TOP + 0.6, 0));
  // 格子之间的分隔条（钢模板），每格 4 米宽
  const cellW = (POUR_FIELD.x * 2) / POUR_CELLS;
  for (let i = 1; i < POUR_CELLS; i++) {
    const x = -POUR_FIELD.x + cellW * i;
    root.add(box(0.16, 0.5, D, COLOR.steel, x, TOP + 0.25, 0, { metalness: 0.5, roughness: 0.4 }));
  }

  // ---- 标定线：每格前缘的合格带（80%–100%）。绿色细条表示"浇到这里就够了"，红色细条表示"到这里就溢出"
  const markers = [];
  for (let i = 0; i < POUR_CELLS; i++) {
    const x = cellSpan(i).center;
    const lo = new THREE.Mesh(new THREE.BoxGeometry(cellW - 0.4, 0.07, 0.3), new THREE.MeshBasicMaterial({ color: COLOR.good, toneMapped: false }));
    lo.position.set(x, TOP + COL_H * POUR_MIN, D / 2 + 0.5);
    const hi = new THREE.Mesh(new THREE.BoxGeometry(cellW - 0.4, 0.07, 0.3), new THREE.MeshBasicMaterial({ color: COLOR.over, toneMapped: false }));
    hi.position.set(x, TOP + COL_H * POUR_MAX, D / 2 + 0.5);
    root.add(lo, hi);
    markers.push({ lo, hi });
  }

  // ---- 每格里的混凝土：一块从模板面往上长的方块，颜色按合格情况变
  const cells = [];
  for (let i = 0; i < POUR_CELLS; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(cellW - 0.3, 1, D - 0.4), mat(COLOR.wet, { roughness: 0.55 }));
    m.position.set(cellSpan(i).center, TOP, 0);
    m.castShadow = true; m.receiveShadow = true;
    m.scale.y = 0.001;
    m.visible = false;
    root.add(m);
    cells.push(m);
    // 格子编号牌
  }

  // ---- 布料杆：横跨楼板上方的一根梁，跟着规则层的 x 左右移动；下面挂出料口
  const cart = new THREE.Group();
  cart.add(box(3.2, 0.6, 2.4, COLOR.cart, 0, 0, 0));
  cart.add(box(1.4, 0.5, 1.0, COLOR.cartDark, 0, 0.55, 0));
  // 出料口（锥形漏斗）和软管
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.35, 1.2, 12), mat(COLOR.cartDark, { metalness: 0.3 }));
  hopper.position.y = -0.9;
  cart.add(hopper);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1, 8), mat(0x8f8a82, { roughness: 0.5 }));
  stream.position.y = -1.9;
  stream.visible = false;
  cart.add(stream);
  cart.position.set(0, TOP + COL_H + 3.4, 0);
  root.add(cart);
  // 布料杆两端的导轨（固定的横梁，表示它在轨道上移动）
  const railY = TOP + COL_H + 3.4;
  for (const side of [-1, 1]) root.add(box(W + 2, 0.25, 0.25, COLOR.steel, 0, railY, side * 1.6, { metalness: 0.6, roughness: 0.35 }));

  // ---- 落料时的混凝土流：从出料口到料面的一根细柱（出料时才显示）
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1, 8), mat(0xa39d94, { roughness: 0.5 }));
  fall.visible = false;
  root.add(fall);

  return {
    root,
    // 镜头要看的点：楼板中心
    center: new THREE.Vector3(center.x, TOP + 1, center.z),
    // 镜头机位：楼板正南侧上方俯视（这样画面里 ← → 和规则层一致）
    cameraFrom: new THREE.Vector3(center.x, TOP + 26, center.z + 30),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      cart.position.x = session.x;
      // 出料时：软管伸出、混凝土流显示，长度从出料口到正下方料面
      const pouring = session.pouring && session.phase === 'pour';
      stream.visible = pouring;
      for (let i = 0; i < POUR_CELLS; i++) {
        const fill = session.cells[i];
        const m = cells[i];
        m.visible = fill > 0.001;
        m.scale.y = Math.max(0.001, Math.min(1, fill / POUR_MAX_FILL) * COL_H);
        m.position.y = TOP + m.scale.y / 2;
        // 颜色：没浇够是原色，合格是绿色，溢出是红色
        const ok = fill >= POUR_MIN && fill <= POUR_MAX;
        m.material.color.setHex(ok ? COLOR.good : fill > POUR_MAX ? COLOR.over : COLOR.wet);
        // 正在浇的那一格用黄色描一下，让玩家看清浇的是哪一格
        const active = pouring && Math.abs(session.x - cellSpan(i).center) < cellW / 2;
        markers[i].lo.material.color.setHex(active ? COLOR.empty : COLOR.good);
      }
      if (pouring) {
        const i = Math.max(0, Math.min(POUR_CELLS - 1, Math.floor((session.x + POUR_FIELD.x) / cellW)));
        const topOfCell = TOP + Math.max(0.001, Math.min(1, session.cells[i] / POUR_MAX_FILL) * COL_H);
        const hoseBottom = cart.position.y - 2.4;
        const len = Math.max(0.1, hoseBottom - topOfCell);
        fall.visible = true;
        fall.scale.y = len;
        fall.position.set(session.x, topOfCell + len / 2, 0);
      } else {
        fall.visible = false;
      }
    },
    get visible() { return root.visible; },
  };
}
