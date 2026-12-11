// src/game/inspection-view.js — 巡检找茬的场景层（T24）
// 只负责"隐患摆在哪、点了哪里"：按当天真正在施工的楼和工棚摆 6 处隐患标记，带不可见的点击盒和红框。
// 判定在规则层（inspection.js）；这里不读状态、不结算、不碰时钟。
import * as THREE from 'three';
import { BUILDINGS } from '../layout.js';
import { INSPECTION_HAZARDS } from './data/config.js';

const KINDS = ['edge', 'box', 'helmet', 'rebar', 'ladder', 'fire'];
const HAZARD_SIZE = { edge: [7, 2.4, 7], box: [3, 3.4, 3], helmet: [2.4, 3, 2.4], rebar: [7, 1.8, 4], ladder: [5, 4.5, 3], fire: [2.6, 2.8, 2.6] };
const ALERT = 0xef6a5a, FOUND = 0x82eca9;
const POLE_HEIGHT = 46;   // 警示立柱高度：比最高的楼顶还高，全景里一眼能看到

// 当天真正在施工的楼：模型日落在开挖到外装之间。位置取该楼第一个 part 的中心。
function activeSites(siteDay, count) {
  const sites = [];
  for (const b of BUILDINGS) {
    if (siteDay < b.sched.ex0 || siteDay > b.sched.fa1) continue;
    const p = b.parts[0];
    sites.push({ x: p.cx, z: p.cz, h: b.height || 12, w: p.w, d: p.d });
  }
  // 按离校园中心的距离排序后均匀取样，保证 6 处分散在工地各处而不是挤在一起
  sites.sort((a, b) => Math.hypot(a.x, a.z - 40) - Math.hypot(b.x, b.z - 40));
  const picked = [];
  for (let i = 0; i < count && sites.length; i++) picked.push(sites[Math.floor((i + 0.5) * sites.length / count)]);
  return picked;
}

export function createInspectionView(scene) {
  const root = new THREE.Group();
  root.name = 'inspection-hazards';
  root.visible = false;
  scene.add(root);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let targets = [];

  function clear() {
    // 每次开始都新建隐患标记；只从组里摘掉不释放的话，显存里的几何体和材质会越积越多。
    // 立柱和旗子共用一份材质，释放一次即可（重复释放无害，但没必要）。
    const done = new Set();
    for (const child of [...root.children]) {
      child.geometry?.dispose();
      if (child.material && !done.has(child.material)) { done.add(child.material); child.material.dispose(); }
    }
    root.clear();
    targets = [];
  }

  function add(id, kind, x, y, z) {
    const size = HAZARD_SIZE[kind];
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 2, size[1] + 2, size[2] + 2), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(x, y + size[1] / 2, z);
    proxy.userData = { id, kind };
    root.add(proxy);
    // 看得见的部分：警示色构件 + 一圈红框 + 一根高出楼顶的警示立柱。
    // 立柱是给全景镜头看的：隐患本身只有两三米高，藏在楼群里根本看不见。
    const body = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color: ALERT, roughness: 0.6, emissive: 0x4a1410 }));
    body.position.copy(proxy.position);
    body.castShadow = true;
    root.add(body);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 1.4, size[1] + 1.4, size[2] + 1.4), new THREE.MeshBasicMaterial({ color: ALERT, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
    ring.position.copy(proxy.position);
    ring.renderOrder = 7;
    root.add(ring);
    const poleMat = new THREE.MeshBasicMaterial({ color: ALERT, toneMapped: false });
    // 巡检镜头拉得很远、又常下雨：立柱太细在画面上只有一两个像素，加粗到 2 米、旗子 9×7 米
    const pole = new THREE.Mesh(new THREE.BoxGeometry(2, POLE_HEIGHT, 2), poleMat);
    pole.position.set(x, POLE_HEIGHT / 2, z);
    root.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(9, 7, 0.8), poleMat);
    flag.position.set(x, POLE_HEIGHT - 4, z);
    root.add(flag);
    // 点击盒跟着立柱一起加高：玩家点立柱或旗子也算找到
    proxy.scale.y = (POLE_HEIGHT + 4) / (size[1] + 2);
    proxy.position.y = (POLE_HEIGHT + 4) / 2;
    proxy.updateMatrixWorld(true);
    targets.push({ id, kind, proxy, body, ring, pole, flag, poleMat });
  }

  return {
    root,
    // 摆 6 处隐患：5 处在施工中的楼脚下，1 处在工棚。返回规则层要的目标清单 [{ id, kind }]。
    start(siteDay, camps = []) {
      clear();
      root.visible = true;
      const sites = activeSites(siteDay, INSPECTION_HAZARDS - (camps.length ? 1 : 0));
      sites.forEach((site, i) => {
        const kind = KINDS[i % KINDS.length];
        // 摆在楼的边角外侧，而不是楼体正中（否则会被楼挡住）
        const ox = (site.w / 2 + 3) * (i % 2 ? 1 : -1);
        const oz = (site.d / 2 + 3) * (i % 3 ? 1 : -1);
        add(`hazard${i}`, kind, site.x + ox, 0.3, site.z + oz);
      });
      if (camps.length) {
        const camp = camps[0];
        add(`hazard${sites.length}`, KINDS[sites.length % KINDS.length], camp.center.x + 6, 0.3, camp.center.z + 4);
      }
      return targets.map((t) => ({ id: t.id, kind: t.kind }));
    },
    // 找到后变成绿色
    markFound(id) {
      const t = targets.find((item) => item.id === String(id));
      if (!t) return;
      t.body.material.color.setHex(FOUND);
      t.body.material.emissive.setHex(0x0f3a1c);
      t.ring.material.color.setHex(FOUND);
      t.poleMat.color.setHex(FOUND);
      t.proxy.userData.done = true;   // 找到了：它的点击盒不再拦截后面的隐患
    },
    center() {
      const box = new THREE.Box3();
      for (const t of targets) box.expandByObject(t.proxy);
      return box.isEmpty() ? new THREE.Vector3(0, 10, 80) : box.getCenter(new THREE.Vector3());
    },
    radius() {
      const box = new THREE.Box3();
      for (const t of targets) box.expandByObject(t.proxy);
      return box.isEmpty() ? 320 : Math.max(240, box.getSize(new THREE.Vector3()).length() * 0.8);
    },
    pick(clientX, clientY, rect, camera) {
      if (!root.visible || !rect.width || !rect.height) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
      root.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      // 第一个还没找到的隐患：已经找到的不拦截点击，否则它后面的隐患会被永远挡住
      const hit = raycaster.intersectObjects(targets.map((t) => t.proxy), false).find((h) => !h.object.userData.done);
      return hit ? { id: hit.object.userData.id, kind: hit.object.userData.kind } : null;
    },
    anchorOf(id) {
      const t = targets.find((item) => item.id === String(id));
      return t ? t.proxy.position.clone() : null;
    },
    get targets() { return targets.map((t) => ({ id: t.id, kind: t.kind })); },
    hide() { clear(); root.visible = false; },
    get visible() { return root.visible; },
  };
}
