import * as THREE from 'three';
import { ECHO_SCENE } from './data/echo-trial.js';

const INDICATORS = Object.freeze({ risk: 0xffb449, miss: 0xfa6651, ok: 0x82eca9, rescued: 0x82eca9 });

export function createEchoSiteView(scene) {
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
  // 剧情道具只用来定位这处临电；不代替工程模型，不参与结算。
  box(paint(0x536063), [7.5, .34, 5.4], [0, .17, 0]);
  for (const x of [-1.07, 1.07]) box(bars, [.25, .76, .38], [x, .62, .1]);
  box(body, [2.7, 2.75, 1.6], [0, 2.18, 0]);
  box(pale, [2.25, 2.22, .12], [0, 2.16, .86]);
  box(bars, [.16, .57, .19], [0.83, 1.99, 1.01]);
  box(bars, [1.08, .49, .13], [-.32, 2.65, .94]);
  const marker = box(indicatorMat, [.28, .25, .17], [-.33, 2.68, 1.00]);
  marker.name = 'echo-power-indicator';
  box(stripe, [.69, .13, .11], [-.32, 1.48, .94]);
  box(body, [3.23, .22, 2.1], [0, 3.63, .10]);
  for (const x of [-2.9, 2.9]) {
    box(bars, [.18, 1.22, .22], [x, .83, 1.50]);
    box(stripe, [.20, .36, .24], [x, 1.10, 1.50]);
  }
  box(stripe, [5.8, .15, .18], [0, .91, 1.51]);
  for (let i = -4; i <= 4; i++) box(bars, [.25, .16, .20], [i * .58, .91, 1.51]);

  return {
    center: root.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
    show(outcome) {
      if (!Object.hasOwn(INDICATORS, outcome)) return;
      root.visible = true;
      root.userData.outcome = outcome;
      indicatorMat.color.setHex(INDICATORS[outcome]);
    },
    hide() { root.visible = false; },
  };
}
