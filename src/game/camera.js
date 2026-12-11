// src/game/camera.js — flyTo、开场和结局镜头
// 02-TECH §5.6：1.2 秒缓入缓出，飞行时禁用用户输入
import * as THREE from 'three';

const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export function createCameraRig(camera, controls) {
  let flying = null;

  // 一次飞行没飞完就被顶替（又来了一次 flyTo）或被 stop() 取消：它的到位回调照样执行一次。
  // 回调是"收尾"用的（比如恢复镜头的最近距离），丢了会留下改不回去的状态。
  function settle(flight) {
    flight?.onArrive?.();
  }

  // from 省略时沿当前方位角退后 radius；给出 from 时直接飞到那个机位（动手题要正对配电箱）。
  function flyTo(center, radius = 200, duration = 1.2, from = null) {
    const startPos = camera.position.clone();
    const startTgt = controls.target.clone();
    const endTgt = new THREE.Vector3(center.x, center.y, center.z);
    // 相机位置：从目标点向外退 radius，保持当前方位角
    const dir = startPos.clone().sub(startTgt).normalize();
    const endPos = from ? new THREE.Vector3(from.x, from.y, from.z) : endTgt.clone().addScaledVector(dir, radius);
    settle(flying);
    flying = { startPos, startTgt, endPos, endTgt, t: 0, duration };
    if (controls) controls.enabled = false;
  }

  // 回到一个已知的机位（位置和注视点都是玩家之前看过的）：动手玩法结束后把镜头带回玩法开始前的地方。
  // 飞行途中不经过 OrbitControls 的约束（最近距离、俯仰上限）：从近景飞回全景时，
  // 约束会把镜头沿视线一把推出去，画面跳一下。到位后同步一次，并回调 onArrive。
  function flyToView(view, duration = 0.9, onArrive = null) {
    settle(flying);
    flying = {
      startPos: camera.position.clone(), startTgt: controls.target.clone(),
      endPos: view.position.clone(), endTgt: view.target.clone(),
      t: 0, duration, onArrive, exact: true,
    };
    if (controls) controls.enabled = false;
  }

  function update(dt) {
    if (!flying) return false;
    flying.t += dt;
    const k = Math.min(1, flying.t / flying.duration);
    const e = easeIO(k);
    camera.position.lerpVectors(flying.startPos, flying.endPos, e);
    controls.target.lerpVectors(flying.startTgt, flying.endTgt, e);
    if (flying.exact) camera.lookAt(controls.target); else controls.update();
    if (k >= 1) {
      const arrived = flying;
      flying = null;
      if (controls) { controls.update(); controls.enabled = true; }
      arrived.onArrive?.();
    }
    return true;
  }

  // 取消正在进行的飞行，镜头停在半路（竣工演出等要接管镜头时用，免得两边抢着写相机）
  function stop() {
    if (!flying) return false;
    const cancelled = flying;
    flying = null;
    if (controls) controls.enabled = true;
    settle(cancelled);
    return true;
  }

  return {
    flyTo, flyToView, update, stop,
    get flying() { return !!flying; },
    // 正在飞向的机位（没在飞时为 null）：记"玩法开始前的视角"时，镜头正在飞就记它要去的位置
    get destination() { return flying ? { position: flying.endPos, target: flying.endTgt } : null; },
  };
}
