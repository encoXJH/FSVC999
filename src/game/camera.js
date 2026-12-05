// src/game/camera.js — flyTo、开场和结局镜头
// 02-TECH §5.6：1.2 秒缓入缓出，飞行时禁用用户输入
import * as THREE from 'three';

const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export function createCameraRig(camera, controls) {
  let flying = null;

  // from 省略时沿当前方位角退后 radius；给出 from 时直接飞到那个机位（动手题要正对配电箱）。
  function flyTo(center, radius = 200, duration = 1.2, from = null) {
    const startPos = camera.position.clone();
    const startTgt = controls.target.clone();
    const endTgt = new THREE.Vector3(center.x, center.y, center.z);
    // 相机位置：从目标点向外退 radius，保持当前方位角
    const dir = startPos.clone().sub(startTgt).normalize();
    const endPos = from ? new THREE.Vector3(from.x, from.y, from.z) : endTgt.clone().addScaledVector(dir, radius);
    flying = { startPos, startTgt, endPos, endTgt, t: 0, duration };
    if (controls) controls.enabled = false;
  }

  function update(dt) {
    if (!flying) return false;
    flying.t += dt;
    const k = Math.min(1, flying.t / flying.duration);
    const e = easeIO(k);
    camera.position.lerpVectors(flying.startPos, flying.endPos, e);
    controls.target.lerpVectors(flying.startTgt, flying.endTgt, e);
    controls.update();
    if (k >= 1) {
      flying = null;
      if (controls) controls.enabled = true;
    }
    return true;
  }

  return { flyTo, update, get flying() { return !!flying; } };
}
