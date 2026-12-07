// src/game/truss-lift-view.js — 网架吊装的场景层（T24）
// 只负责把规则层的状态画出来：吊钩、吊着的构件、已放稳的段、落点标记、料场、龙门吊。
// 判定全在规则层（truss-lift.js）；这里不读状态、不结算、不碰时钟。
// 场景是游戏层自建的临时摆件：只在吊装进行时显示，不改 construction.js 的网架和履带吊。
//
// 画面上的约定（和规则层的平面坐标一致）：
//   规则层 x 向右、z 向前；镜头固定在屋顶正南侧上方俯视，所以画面里 ↑ = 远离镜头（z 变小）、↓ = 靠近镜头。
//   落点从远到近排成一行，料场在最近处（屋檐边）。
//   龙门吊的立柱在屋顶东西两侧之外，不挡画面；横梁跟着吊钩前后移动，小车跟着吊钩左右移动。
import * as THREE from 'three';
import { latticeTexture } from '../textures.js';
import { BUILDINGS } from '../layout.js';
import { TRUSS_SEGMENTS, TRUSS_YARD } from './data/config.js';
import { slotOf } from './truss-lift.js';

const SEG = { w: 40, h: 2.2, d: 2.4 };
const COLORS = { steel: 0xd8dde2, hook: 0xf3c873, slot: 0xf3c873, yard: 0x8a6a48, rope: 0x233139, beam: 0xe0a21a, pad: 0x8f979c, yardGlow: 0x6a4416 };
// 横梁高度：高于吊钩最高点（10 米），钢缆从横梁上的小车垂下来
const BEAM_Y = 14;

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
  // 钢网架：格构贴图（和场景里的塔吊臂同一张），贴在构件的各个面上
  const lattice = (repeatX = 1, repeatY = 1) => {
    const t = latticeTexture().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.needsUpdate = true;
    return t;
  };
  const steelMat = () => new THREE.MeshStandardMaterial({ map: lattice(Math.max(1, Math.round(SEG.w / 2.2)), 1), color: COLORS.steel, roughness: 0.5, metalness: 0.3 });

  // 作业面：和体育馆屋顶一样大，铺一层深色屋面垫层，看得出这是屋顶而不是一块悬空板
  const deck = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.3, roofD), mat(COLORS.pad, { roughness: 0.85 }));
  deck.position.y = 0.05;
  deck.receiveShadow = true;
  root.add(deck);
  // 屋面分格线：每 6 米一道，让玩家能看出吊钩移动了多少
  const span = Math.max(roofW, roofD);
  const grid = new THREE.GridHelper(span, Math.round(span / 6), 0x6f777c, 0x7b8388);
  grid.scale.set(roofW / span, 1, roofD / span);
  grid.position.y = 0.22;
  grid.material.transparent = true; grid.material.opacity = 0.5;
  root.add(grid);

  // 料场：地面上的一块木垫板。空钩阶段它会发亮，提示"到这里来吊下一段"
  const yardMat = mat(COLORS.yard, { emissive: COLORS.yardGlow, emissiveIntensity: 0 });
  const yard = new THREE.Mesh(new THREE.BoxGeometry(SEG.w + 3, 0.25, SEG.d + 2), yardMat);
  yard.position.set(TRUSS_YARD.x, 0.35, TRUSS_YARD.z);
  yard.receiveShadow = true;
  root.add(yard);

  // 落点：空着是金色空心框，下一个该放的那个最亮；放稳后框消失、换成钢构件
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
    root.add(frame);
    const piece = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h, SEG.d), steelMat());
    piece.position.set(p.x, 0.3 + SEG.h / 2, p.z);
    piece.visible = false;
    piece.castShadow = true;
    root.add(piece);
    slots.push({ frame, frameMat, piece });
  }

  // 吊钩：钢缆 + 吊钩滑轮 + 吊着的构件
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1, 0.3), mat(COLORS.rope));
  root.add(rope);
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 2.2), new THREE.MeshStandardMaterial({ color: COLORS.hook, roughness: 0.5, emissive: 0x3a2c0a }));
  root.add(hookBlock);
  const carried = new THREE.Mesh(new THREE.BoxGeometry(SEG.w, SEG.h, SEG.d), steelMat());
  carried.castShadow = true;
  carried.visible = false;
  root.add(carried);

  // 龙门吊：东西两侧各两根立柱（屋顶外侧落地）+ 纵向轨道梁；横梁跨过屋顶，跟随吊钩前后移动；小车跟随吊钩左右移动。
  const railX = roofW / 2 + 1.8;
  const legMat = new THREE.MeshStandardMaterial({ map: lattice(1, Math.round((BEAM_Y + deckY) / 2.2)), color: COLORS.beam, roughness: 0.5, metalness: 0.3 });
  for (const side of [-1, 1]) {
    for (const z of [-roofD / 2 + 1, roofD / 2 - 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, BEAM_Y + deckY, 1.6), legMat);
      leg.position.set(side * railX, (BEAM_Y - deckY) / 2, z);
      leg.castShadow = true;
      root.add(leg);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, roofD), new THREE.MeshStandardMaterial({ map: lattice(1, Math.round(roofD / 2.2)), color: COLORS.beam, roughness: 0.5, metalness: 0.3 }));
    rail.position.set(side * railX, BEAM_Y + 0.6, 0);
    root.add(rail);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(railX * 2 + 1.4, 1.6, 1.8), new THREE.MeshStandardMaterial({ map: lattice(Math.round((railX * 2) / 2.2), 1), color: COLORS.beam, roughness: 0.5, metalness: 0.3 }));
  bridge.position.set(0, BEAM_Y + 1.6, TRUSS_YARD.z);
  bridge.castShadow = true;
  root.add(bridge);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 3), mat(0x596068));
  root.add(trolley);
  const ROPE_TOP = BEAM_Y - 0.5;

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
      trolley.position.set(h.x, BEAM_Y + 0.2, h.z);
      rope.scale.y = Math.max(0.1, ROPE_TOP - h.y);
      rope.position.set(h.x, h.y + (ROPE_TOP - h.y) / 2, h.z);
      hookBlock.position.set(h.x, h.y + 0.6, h.z);
      carried.visible = session.carrying >= 0;
      // 构件挂在吊钩下面：吊钩落地（h.y = 0）时构件底部正好落在垫板上，不能沉到屋面以下被挡住
      if (carried.visible) carried.position.set(h.x, Math.max(0.35 + SEG.h / 2, h.y + 0.3 - SEG.h / 2), h.z);
      yardMat.emissiveIntensity = session.phase === 'pickup' ? 1 : 0;
      const next = session.placed.length;   // 下一个要放的落点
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
