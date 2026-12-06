// src/game/truss-lift-view.js — 网架吊装的场景层（T24）
// 只负责把规则层的状态画出来：吊钩、吊着的构件、已放稳的段、落点标记、料场。
// 判定全在规则层（truss-lift.js）；这里不读状态、不结算、不碰时钟。
// 场景是游戏层自建的临时摆件：只在吊装进行时显示，不改 construction.js 的网架和履带吊。
import * as THREE from 'three';
import { TRUSS_SEGMENTS, TRUSS_FIELD, TRUSS_YARD, TRUSS_CLEAR_HEIGHT } from './data/config.js';
import { slotOf } from './truss-lift.js';

const DECK_Y = 14;          // 屋顶高度（米），和体育馆的 height 一致
const SEG = { w: 40, h: 2.2, d: 2.4 };
const COLORS = { steel: 0xd8dde2, hook: 0xf3c873, slot: 0xf3c873, placed: 0x82eca9, yard: 0x8a6a48, rope: 0x233139, boom: 0xff3b2b };

export function createTrussLiftView(scene, center = { x: 351, z: -133 }) {
  const root = new THREE.Group();
  root.name = 'truss-lift';
  root.position.set(center.x, DECK_Y, center.z);
  root.visible = false;
  scene.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

  // 屋顶平台：让玩家看清落点的范围
  const deck = new THREE.Mesh(new THREE.BoxGeometry(TRUSS_FIELD.x * 2, 0.4, TRUSS_FIELD.z * 2), mat(0x9aa3a8));
  deck.position.y = -0.2;
  deck.receiveShadow = true;
  root.add(deck);
  // 料场标记
  const yard = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 6), mat(COLORS.yard));
  yard.position.set(TRUSS_YARD.x, 0.1, TRUSS_YARD.z);
  root.add(yard);

  // 落点：空着是金色框，放稳后变成绿色构件
  const slots = [];
  for (let i = 0; i < TRUSS_SEGMENTS; i++) {
    const p = slotOf(i);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(SEG.w + 1, 0.3, SEG.d + 1), new THREE.MeshBasicMaterial({ color: COLORS.slot, transparent: true, opacity: 0.55, toneMapped: false }));
    frame.position.set(p.x, 0.15, p.z);
    root.add(frame);
    const piece = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h, SEG.d), mat(COLORS.steel));
    piece.position.set(p.x, SEG.h / 2, p.z);
    piece.visible = false;
    piece.castShadow = true;
    root.add(piece);
    slots.push({ frame, piece });
  }

  // 吊钩：钢缆 + 吊钩 + 吊着的构件
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1, 0.25), mat(COLORS.rope));
  root.add(rope);
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.6), mat(COLORS.hook, { emissive: 0x3a2c0a }));
  root.add(hookBlock);
  const carried = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h, SEG.d), mat(COLORS.steel));
  carried.castShadow = true;
  carried.visible = false;
  root.add(carried);
  // 吊车臂：只是背景，固定在料场外侧
  const boom = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 34), mat(COLORS.boom));
  boom.position.set(TRUSS_YARD.x, 17, TRUSS_YARD.z + 17);
  boom.rotation.x = -0.5;
  root.add(boom);

  return {
    root,
    center: new THREE.Vector3(center.x, DECK_Y + 4, center.z),
    show() { root.visible = true; },
    hide() { root.visible = false; },
    // 按规则层的状态刷新画面
    sync(session) {
      const h = session.hook;
      const top = 22;   // 吊臂顶端高度
      rope.scale.y = Math.max(0.1, top - h.y);
      rope.position.set(h.x, h.y + (top - h.y) / 2, h.z);
      hookBlock.position.set(h.x, h.y + 0.4, h.z);
      carried.visible = session.carrying >= 0;
      if (carried.visible) carried.position.set(h.x, h.y - SEG.h / 2, h.z);
      for (let i = 0; i < slots.length; i++) {
        const placed = i < session.placed.length;
        slots[i].piece.visible = placed;
        slots[i].frame.visible = !placed;
      }
    },
    // 目标落点的世界坐标（给调试和截图脚本用）
    slotWorld(index) {
      const p = slotOf(index);
      return new THREE.Vector3(center.x + p.x, DECK_Y, center.z + p.z);
    },
    yardWorld() { return new THREE.Vector3(center.x + TRUSS_YARD.x, DECK_Y, center.z + TRUSS_YARD.z); },
    get visible() { return root.visible; },
  };
}

export const TRUSS_VIEW = Object.freeze({ DECK_Y, SEG, CLEAR: TRUSS_CLEAR_HEIGHT });
