// src/game/typhoon-prep-view.js — 台风限时抢险的场景层（T24）
// 只负责"哪里能点、点了之后画面怎么变"：给塔吊、工棚、撤人集合点加不可见的点击盒和高亮。
// 判定在规则层（typhoon-prep.js）；这里不读状态、不结算、不碰时钟。
import * as THREE from 'three';

const HIGHLIGHT = 0xf3c873, DONE = 0x82eca9;
const CAMP_BOX = { w: 46, h: 9, d: 30 };
const MUSTER_POLE_HEIGHT = 30;   // 撤人集合点的立杆高度：比塔吊矮、比工棚高，远景里能认出来
const BEACON_EXTRA = 16;         // 标杆比目标顶高出多少米

// 塔吊：construction.js 里名字为 'tower-crane' 的组（带 userData.b / head / mast）。
function findCranes(scene) {
  const list = [];
  scene.traverseVisible((o) => { if (o.name === 'tower-crane' && o.visible) list.push(o); });
  return list;
}

// 工棚：名字为 'worker-camp' 的组。组里的板房是实例网格，按实例的实际位置聚成几片，每片算一个目标。
// 聚类用实例矩阵的平移量：同一片的板房彼此相距几十米以内，不同片相隔上百米。
function findCamps(scene) {
  const camps = [];
  scene.traverseVisible((o) => {
    if (o.name !== 'worker-camp' || !o.visible) return;
    const points = [];
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    // The yard, table and window lights also use instances, including hidden ones.
    o.updateWorldMatrix(true,true);
    o.traverseVisible((child) => {
      if (!child.isInstancedMesh || child.name!=='camp-units') return;
      for (let i = 0; i < child.count; i++) {
        child.getMatrixAt(i, m);
        p.setFromMatrixPosition(m).applyMatrix4(child.matrixWorld);
        points.push({ x: p.x, z: p.z });
      }
    });
    // 单链接聚类：两点相距 60 米以内算同一片
    const clusters = [];
    for (const pt of points) {
      const hit = clusters.find((c) => c.some((q) => Math.hypot(q.x - pt.x, q.z - pt.z) < 60));
      if (hit) hit.push(pt); else clusters.push([pt]);
    }
    for (const cluster of clusters) {
      const xs = cluster.map((q) => q.x), zs = cluster.map((q) => q.z);
      const box = new THREE.Box3(new THREE.Vector3(Math.min(...xs) - 4, 0, Math.min(...zs) - 4), new THREE.Vector3(Math.max(...xs) + 4, 7, Math.max(...zs) + 4));
      camps.push({ center: box.getCenter(new THREE.Vector3()), box });
    }
  });
  return camps;
}

export function createTyphoonPrepView(scene) {
  const group = new THREE.Group();
  group.name = 'typhoon-prep-targets';
  group.visible = false;
  scene.add(group);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let targets = [];

  function clear() {
    // 每次开始都新建点击盒和高亮框；只从组里摘掉不释放的话，显存里的几何体和材质会越积越多。
    for (const child of [...group.children]) {
      child.geometry?.dispose();
      child.material?.dispose();
    }
    group.clear();
    targets = [];
  }

  function addTarget(id, kind, center, size, onHandle) {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.copy(center);
    proxy.userData = { id, kind, onHandle };
    group.add(proxy);
    const glowMat = new THREE.MeshBasicMaterial({ color: HIGHLIGHT, fog:false, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
    const glow = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 1, size[1] + 1, size[2] + 1), glowMat);
    glow.position.copy(center);
    glow.renderOrder = 7;
    group.add(glow);
    targets.push({ id, kind, proxy, glow, glowMat });
  }

  // 每个目标顶上立一根金色标杆。抢险镜头拉得很远（几百米），只靠半透明方框的话，
  // 塔吊和工棚在画面上只有几个像素，面板写着"金框罩着"但玩家找不到。
  // 标杆比目标高出一截，远景里一眼能认出；点标杆或旗子也算点中；点完后一起变绿。
  function addBeacon(t, topY) {
    const poleMat = new THREE.MeshBasicMaterial({ color: HIGHLIGHT, fog:false, toneMapped: false });
    const h = topY + BEACON_EXTRA;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, h, 12), poleMat);
    pole.position.set(t.proxy.position.x, h / 2, t.proxy.position.z);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 0.8), poleMat);
    flag.position.set(t.proxy.position.x + 5.6, h - 3.6, t.proxy.position.z);
    group.add(pole, flag);
    t.flag=flag;
    flag.userData=t.proxy.userData;
    // 点击盒从地面加高到标杆顶
    const size = t.proxy.geometry.parameters;
    t.proxy.scale.y = (h + 2) / size.height;
    t.proxy.position.y = (h + 2) / 2;
    (t.extras ||= []).push(poleMat);
  }

  // 撤人集合点：除了一小圈地面的金色标记，再立一根高杆。空地上一眼看不出这里能点，
  // 面板上写的是"一根金色立柱"，之前只画了地面方框。
  function addMuster(id, x, z) {
    addTarget(id, 'muster', new THREE.Vector3(x, 4, z), [16, 8, 16], null);
    const t = targets[targets.length - 1];
    addBeacon(t, MUSTER_POLE_HEIGHT - BEACON_EXTRA);
    const padMat = new THREE.MeshBasicMaterial({ color: HIGHLIGHT, fog:false, toneMapped: false });
    const pad = new THREE.Mesh(new THREE.RingGeometry(5.2, 6.4, 40), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 0.35, z);
    group.add(pad);
    t.extras.push(padMat);
  }

  return {
    group,
    // 开始：按当前场景里实际有的东西列出目标。返回规则层要的目标清单 [{ id, kind }]。
    // cranes、camps、muster 的位置都由调用方给（它们来自场景或布局），这里只画点击盒。
    start({ cranes = [], camps = [], muster = null }) {
      clear();
      group.visible = true;
      cranes.forEach((crane, i) => {
        const height = Math.max(20, crane.userData.head?.position?.y || 20);
        addTarget(`crane${i}`, 'crane', new THREE.Vector3(crane.position.x, height / 2, crane.position.z), [9, height + 6, 9]);
        addBeacon(targets[targets.length - 1], height + 3);
      });
      camps.forEach((camp, i) => {
        // 点击盒按这一片板房的实际范围给，而不是固定尺寸
        const size = camp.box.getSize(new THREE.Vector3());
        addTarget(`camp${i}`, 'camp', new THREE.Vector3(camp.center.x, CAMP_BOX.h / 2, camp.center.z), [size.x, CAMP_BOX.h, size.z]);
        addBeacon(targets[targets.length - 1], CAMP_BOX.h);
      });
      if (muster) addMuster('muster0', muster.x, muster.z);
      return targets.map((t) => ({ id: t.id, kind: t.kind }));
    },
    // 把处理过的目标改成绿色
    markDone(id) {
      const t = targets.find((item) => item.id === String(id));
      if (!t) return;
      t.glowMat.color.setHex(DONE);
      for (const mat of t.extras || []) mat.color.setHex(DONE);
      t.proxy.userData.done = true;   // 处理过了：它的点击盒不再拦截后面的目标
    },
    // 镜头要看的范围：所有目标的包围盒中心
    center() {
      const box = new THREE.Box3();
      for (const t of targets) box.expandByObject(t.proxy);
      return box.isEmpty() ? new THREE.Vector3(0, 10, 80) : box.getCenter(new THREE.Vector3());
    },
    radius() {
      const box = new THREE.Box3();
      for (const t of targets) box.expandByObject(t.proxy);
      return box.isEmpty() ? 300 : Math.max(180, box.getSize(new THREE.Vector3()).length() * 0.75);
    },
    pick(clientX, clientY, rect, camera) {
      if (!group.visible || !rect.width || !rect.height) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
      group.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      // 第一个还没处理的目标：处理过的目标不拦截点击，否则它后面的目标会被永远挡住
      const hit = raycaster.intersectObjects(targets.flatMap(t=>t.flag?[t.proxy,t.flag]:[t.proxy]), false).find(h=>!h.object.userData.done);
      return hit ? { id: hit.object.userData.id, kind: hit.object.userData.kind } : null;
    },
    // 目标的世界坐标，测试和截图脚本用它换算屏幕位置
    anchorOf(id) {
      const t = targets.find((item) => item.id === String(id));
      return t ? t.proxy.position.clone() : null;
    },
    get targets() { return targets.map((t) => ({ id: t.id, kind: t.kind })); },
    hide() { clear(); group.visible = false; },
    get visible() { return group.visible; },
  };
}

// 供调用方使用：列出当前场景里可见的塔吊和工棚。塔吊按位置排序，保证同一天多次进入顺序一致。
export function scanTyphoonTargets(scene) {
  const cranes = findCranes(scene).sort((a, b) => a.position.x - b.position.x || a.position.z - b.position.z);
  const camps = findCamps(scene).sort((a, b) => a.center.x - b.center.x || a.center.z - b.center.z);
  return { cranes, camps };
}
