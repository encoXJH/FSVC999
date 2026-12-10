// src/game/picking.js — 代理盒拾取、悬停提示
// 02-TECH §5.6：为每栋楼的每个 part 生成不可见的代理盒，Raycaster 不检查 visible，所以 visible=false 也能命中
import * as THREE from 'three';
import { BUILDINGS } from '../layout.js';
import { PACKAGES } from './data/packages.js';

const bidToPkg = new Map();
for (const [id, def] of Object.entries(PACKAGES)) {
  for (const bid of def.buildings) bidToPkg.set(bid, id);
}

// 为每栋楼的每个 part 生成不可见代理盒
export function createPickBoxes(scene) {
  const boxes = [];
  const group = new THREE.Group();
  group.name = 'pickBoxes';
  for (const b of BUILDINGS) {
    for (const p of b.parts) {
      const geo = new THREE.BoxGeometry(p.w, b.height || 20, p.d);
      const mat = new THREE.MeshBasicMaterial({ visible: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.cx, (b.height || 20) / 2, p.cz);
      // 绕 y 轴转 -rot：和 construction.js 的 buildPart 画楼体用的是同一个约定。
      // 原来写成 +rot，带朝向的楼（西北宿舍区、C 形宿舍、教学楼南翼、各条连廊等 26 个楼体部分）的拾取盒
      // 和画出来的楼是镜像错开的，角点最多差 25 米——鼠标指着楼却点不出来（实测带朝向的楼有 16.6% 的位置点不到）。
      mesh.rotation.y = -(p.rot || 0) * Math.PI / 180;
      mesh.userData = { pkg: bidToPkg.get(b.id) || null, bid: b.id, name: b.name };
      group.add(mesh);
      boxes.push(mesh);
    }
  }
  scene.add(group);
  return boxes;
}

// 悬停检测（节流到 10 Hz）
export function createPicker(camera, boxes, onHover, { target = null } = {}) {
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let lastTime = 0;
  let lastHit = null;

  function onMouseMove(e) {
    if (target && e.target !== target) {
      if (lastHit) { lastHit = null; onHover(null); }
      return;
    }
    const now = performance.now();
    if (now - lastTime < 100) return;  // 10 Hz
    lastTime = now;
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(boxes, false);
    const hit = hits[0]?.object?.userData || null;
    if (hit?.bid !== lastHit?.bid) {
      lastHit = hit;
      onHover(hit);
    }
  }

  window.addEventListener('mousemove', onMouseMove);
  return {
    dispose() { window.removeEventListener('mousemove', onMouseMove); },
    get lastHit() { return lastHit; },
  };
}
