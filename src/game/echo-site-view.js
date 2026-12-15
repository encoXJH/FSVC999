// src/game/echo-site-view.js — 临时配电点：惊蛰动手题的接线现场与雨中回响共用（10-JIEQI §4.4）
// 剧情道具：只在惊蛰题出现和回响镜头里显示，不代替工程模型，不参与结算。
// 判定在规则层（term-tasks.js）；这里只负责显示巡查标记，并按结果亮灯、拉闸。
import { inspectionYard } from './inspection-yard.js';
import * as THREE from 'three';
import { ECHO_SCENE, ECHO_SHOTS } from './data/echo-trial.js';
import { TERM_TASKS } from './data/term-tasks.js';

const INDICATORS = Object.freeze({ risk: 0xffb449, miss: 0xfa6651, ok: 0x82eca9, rescued: 0x82eca9 });
const FAULT_COLOR = 0xef6a5a, OK_COLOR = 0x82eca9;
const TRIPPED = Math.PI * 0.82;   // 闸刀手柄朝下
// 三个端子在箱体周围的位置和点击范围（相对配电点）
const TERMINAL_SPOTS = Object.freeze({
  earth: { at: [-3.3, 0.95, 0.9], size: [1.55, 1.9, 2.6] },
  case: { at: [0, 1.95, 0.3], size: [2.7, 2.7, 0.5] },
  load: { at: [3.12, 1.17, 0.6], size: [1.75, 1.7, 1.9] },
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
  box(paint(0x536063), [9.6, .52, 5.6], [0, .08, 0]);
  for (const x of [-1.07, 1.07]) box(bars, [.25, .76, .38], [x, .62, .1]);
  box(body, [2.7, 2.75, 1.6], [0, 2.18, 0]);
  box(pale, [2.25, 2.22, .12], [0, 2.16, .86]);
  box(bars, [.16, .57, .19], [0.83, 1.99, 1.01]);
  box(bars, [1.08, .49, .13], [-.32, 2.65, .94]);
  const marker = box(indicatorMat, [.28, .25, .17], [-.33, 2.68, 1.00]);
  marker.name = 'echo-power-indicator';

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
  // 位置标记与点击区域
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
  inspectionYard(root);
  // 三个巡检点共享面板上的编号，可在场景中直接选中标记。
  const pins = new Map();
  task.terminals.forEach(({ id }, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#092331'; ctx.beginPath(); ctx.arc(64,64,58,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=6;ctx.stroke();ctx.fillStyle='#fff'; ctx.font = 'bold 68px Arial'; ctx.textAlign = 'center';
    ctx.fillText(String(i+1),64,88);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest:false, toneMapped:false }));
    pin.position.copy(anchors.get('terminal:'+id)); pin.position.y = [2.32,4.51,2.96][i];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([pin.position,new THREE.Vector3(...[[-3.36,1,1.98],[0,3.72,1.18],[3.12,2.01,.5]][i])]),new THREE.LineBasicMaterial({color:0xffdc88,depthTest:false,toneMapped:false}));
    line.renderOrder=8;root.add(line);
    pin.scale.setScalar(.63); pin.renderOrder = 9;
    pin.userData = {kind:'terminal',id};
    root.add(pin); pins.set(id,pin); targets.set('pin:'+id,pin);
  });
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function markChecks(wiring, faults) {
    for (const [id,pin] of pins) {
      const tool = Object.keys(wiring).find(k => wiring[k] === id);
      pin.material.color.setHex(!tool ? 0xffffff : !faults ? 0xf3c873 : faults.includes(tool) ? FAULT_COLOR : OK_COLOR);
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
    setWiring(wiring, faults = null) { markChecks(wiring || {}, faults); },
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
