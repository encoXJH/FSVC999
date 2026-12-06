// src/game/echo-site-view.js — 临时配电点：惊蛰动手题的接线现场与雨中回响共用（10-JIEQI §4.4）
// 剧情道具：只在惊蛰题出现和回响镜头里显示，不代替工程模型，不参与结算。
// 判定在规则层（term-tasks.js）；这里只负责把玩家的点选画成线，并按结果亮灯、拉闸。
import * as THREE from 'three';
import { ECHO_SCENE, ECHO_SHOTS } from './data/echo-trial.js';
import { TERM_TASKS } from './data/term-tasks.js';

const INDICATORS = Object.freeze({ risk: 0xffb449, miss: 0xfa6651, ok: 0x82eca9, rescued: 0x82eca9 });
const TOOL_COLORS = Object.freeze({ ground: 0x8fd16a, rcd: 0xf3c873, mat: 0x9cc4e4 });
const FAULT_COLOR = 0xef6a5a, OK_COLOR = 0x82eca9;
const TRIPPED = Math.PI * 0.82;   // 闸刀手柄朝下
// 三个端子在箱体周围的位置和点击范围（相对配电点）
const TERMINAL_SPOTS = Object.freeze({
  earth: { at: [-3.3, 0.95, 0.9], size: [0.9, 1.9, 0.9] },
  case: { at: [0, 1.95, 0.3], size: [2.7, 2.7, 0.5] },
  load: { at: [3.3, 0.95, 0.9], size: [1.2, 1.7, 1.0] },
});

export function createEchoSiteView(scene, task = TERM_TASKS.jingzhe) {
  const root = new THREE.Group();
  root.name = 'echo-power-site';
  root.position.set(ECHO_SCENE.x, ECHO_SCENE.y, ECHO_SCENE.z);
  root.visible = false;
  scene.add(root);
  const paint = (color, roughness = 0.72) => new THREE.MeshStandardMaterial({ color, roughness });
  const body = paint(0x245d66), pale = paint(0xc6d0c7), bars = paint(0x233139), stripe = paint(0xf0bd64);
  const indicatorMat = new THREE.MeshBasicMaterial({ color: INDICATORS.risk, toneMapped: false });
  function box(material, dimensions, position) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
    mesh.position.set(...position);
    root.add(mesh);
    return mesh;
  }
  // 箱体、围栏和指示灯；指示灯颜色由回响结果决定。
  box(paint(0x536063), [7.5, .34, 5.4], [0, .17, 0]);
  for (const x of [-1.07, 1.07]) box(bars, [.25, .76, .38], [x, .62, .1]);
  box(body, [2.7, 2.75, 1.6], [0, 2.18, 0]);
  box(pale, [2.25, 2.22, .12], [0, 2.16, .86]);
  box(bars, [.16, .57, .19], [0.83, 1.99, 1.01]);
  box(bars, [1.08, .49, .13], [-.32, 2.65, .94]);
  const marker = box(indicatorMat, [.28, .25, .17], [-.33, 2.68, 1.00]);
  marker.name = 'echo-power-indicator';
  box(stripe, [.69, .13, .11], [-.32, 1.48, .94]);
  // 闸刀开关：合闸时手柄朝上，跳闸后朝下。手柄不对称，转动才看得出来。
  const breaker = new THREE.Group();
  breaker.name = 'echo-power-breaker';
  breaker.position.set(.83, 1.45, 1.02);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.14, .5, .16), bars);
  arm.position.y = .25;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(.3, .16, .22), stripe);
  grip.position.y = .52;
  breaker.add(arm, grip);
  root.add(breaker);
  box(body, [3.23, .22, 2.1], [0, 3.63, .10]);
  for (const x of [-2.9, 2.9]) {
    box(bars, [.18, 1.22, .22], [x, .83, 1.50]);
    box(stripe, [.20, .36, .24], [x, 1.10, 1.50]);
  }
  box(stripe, [5.8, .15, .18], [0, .91, 1.51]);
  for (let i = -4; i <= 4; i++) box(bars, [.25, .16, .20], [i * .58, .91, 1.51]);

  // 端子与器材：每个都有不可见的点击代理盒和一圈高亮
  const targets = new Map(), anchors = new Map(), glows = new Map();
  const addTarget = (kind, id, at, size) => {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(...at);
    proxy.userData = { kind, id };
    root.add(proxy);
    targets.set(`${kind}:${id}`, proxy);
    anchors.set(`${kind}:${id}`, new THREE.Vector3(...at));
    const glow = box(new THREE.MeshBasicMaterial({ color: 0xf3c873, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      [size[0] + 0.14, size[1] + 0.14, size[2] + 0.14], at);
    glow.renderOrder = 6;
    glows.set(`${kind}:${id}`, glow);
  };
  for (const terminal of task.terminals) {
    const spot = TERMINAL_SPOTS[terminal.id];
    if (spot) addTarget('terminal', terminal.id, spot.at, spot.size);
  }
  // 接地极露在地面的一截、用电设备的接线盒
  box(paint(0x8a6a48), [.2, 1.8, .2], [-3.3, 1.1, 0.9]);
  box(paint(0xd8c36a), [.56, .14, .56], [-3.3, 1.95, 0.9]);
  box(paint(0x2f6f8f), [1.0, 1.4, .8], [3.3, 1.0, 0.9]);
  // 器材摆在围栏外的工具架上
  task.tools.forEach((tool, index) => {
    const x = -2.2 + index * 2.2;
    addTarget('tool', tool.id, [x, 0.8, 2.0], [1.3, 1.0, 0.9]);
    box(paint(TOOL_COLORS[tool.id] || 0xcccccc), [1.1, .5, .6], [x, 0.6, 2.0]);
  });

  const wires = new THREE.Group();
  wires.name = 'echo-power-wires';
  root.add(wires);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function drawWires(wiring, faults) {
    // 每接一根线、每拆一根线都会重画：先释放上一批的几何体和材质，否则显存里会越积越多。
    for (const wire of [...wires.children]) {
      wire.geometry?.dispose();
      wire.material?.dispose();
    }
    wires.clear();
    for (const [toolId, terminalId] of Object.entries(wiring)) {
      const from = anchors.get(`tool:${toolId}`), to = anchors.get(`terminal:${terminalId}`);
      if (!from || !to) continue;
      const color = !faults ? TOOL_COLORS[toolId] || 0xffffff : faults.includes(toolId) ? FAULT_COLOR : OK_COLOR;
      const a = from.clone(), b = to.clone();
      a.y += toolId === 'mat' ? -0.1 : 0.3;
      a.z += 0.3; b.z += 0.35;
      const dir = b.clone().sub(a), len = dir.length();
      const wire = new THREE.Mesh(new THREE.BoxGeometry(0.18, len, 0.18), paint(color, 0.5));
      wire.position.copy(a).add(b).multiplyScalar(0.5);
      wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      wires.add(wire);
    }
  }

  return {
    center: root.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
    // 镜头取景的数值在 data/echo-trial.js（ECHO_SHOTS）；这里只把相对坐标换成世界坐标
    framing(shot) {
      const p = root.position;
      return {
        frame: new THREE.Vector3(p.x + shot.frame[0], p.y + shot.frame[1], p.z + shot.frame[2]),
        from: new THREE.Vector3(p.x + shot.from[0], p.y + shot.from[1], p.z + shot.from[2]),
      };
    },
    show(outcome) {
      if (!Object.hasOwn(INDICATORS, outcome)) return;
      root.visible = true;
      root.userData.outcome = outcome;
      indicatorMat.color.setHex(INDICATORS[outcome]);
      breaker.rotation.z = outcome === 'risk' || outcome === 'miss' ? TRIPPED : 0;
    },
    // 动手题进行中：亮灯但不表态对错
    showTask() {
      root.visible = true;
      root.userData.outcome = null;
      breaker.rotation.z = 0;
    },
    hide() { root.visible = false; },
    // 当前现场状态：没显示时返回 undefined；接线题进行中返回 null；回响结果返回 'ok' / 'risk' / 'rescued' / 'miss'
    outcome() { return root.visible ? root.userData.outcome : undefined; },
    // faults 省略时用器材本色（还没通电）；传进来就按对错上色
    setWiring(wiring, faults = null) { drawWires(wiring || {}, faults); },
    setHighlight(keys) {
      for (const [key, glow] of glows) glow.material.opacity = keys?.has(key) ? 0.3 : 0;
    },
    // 返回点中的 { kind: 'tool' | 'terminal', id }；没点中返回 null
    pick(clientX, clientY, rect, camera) {
      if (!root.visible || !rect.width || !rect.height) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
      root.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects([...targets.values()], false)[0];
      return hit ? { kind: hit.object.userData.kind, id: hit.object.userData.id } : null;
    },
    // 端子或器材的世界坐标，测试和截图脚本用它换算屏幕位置
    anchorOf(kind, id) { return anchors.get(`${kind}:${id}`)?.clone().add(root.position) || null; },
  };
}
