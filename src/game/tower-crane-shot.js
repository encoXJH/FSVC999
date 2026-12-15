// src/game/tower-crane-shot.js — 塔吊玩法的默认机位
// 方向是固定的（从料场这一侧斜着看楼顶），不绕圈；距离和注视点按视口自动求，
// 让整个作业面落在面板、顶栏和对讲栏之外。玩家拖动视角后按 R 回到这个机位。
// 只用 Three.js 的相机做投影计算，不碰 DOM；规则层的数值从 config.js 和 tower-crane.js 取，不在这里另写一份。
import { Vector3, PerspectiveCamera } from 'three';
import { CRANE_SLOT_X, CRANE_YARD_Z, CRANE_YARD_FLOOR, CRANE_ROOF, CRANE_BEAM_H, CRANE_BEAM_LEN, CRANE_HEIGHT } from './data/config.js';
import { LANE_X, BUILDING, TRAVEL_HEIGHT } from './tower-crane.js';

// 机位方向：方位角（从 +x 轴转到相机所在方向的角度，90° = 正对料场这一侧）、俯角（从水平面向下看的角度）
export const CRANE_VIEW = Object.freeze({ azimuth: 82 * Math.PI / 180, pitch: 36 * Math.PI / 180 });
const TROLLEY_Y = CRANE_HEIGHT + 3.1;
const HALF_LEN = CRANE_BEAM_LEN / 2;

// 画面里必须看得到的点：料场和楼顶的每根钢梁两端、吊钩在料场和楼顶上方的位置、小车、塔身
export function craneKeyPoints() {
  const pts = [];
  for (const x of LANE_X) {
    for (const s of [-1, 1]) pts.push({ x, y: CRANE_BEAM_H, z: CRANE_YARD_Z + HALF_LEN * s });
    pts.push({ x, y: TRAVEL_HEIGHT, z: CRANE_YARD_Z }, { x, y: TROLLEY_Y, z: CRANE_YARD_Z });
  }
  for (const x of CRANE_SLOT_X) {
    for (const s of [-1, 1]) pts.push({ x, y: CRANE_ROOF + CRANE_BEAM_H, z: HALF_LEN * s });
    pts.push({ x, y: TRAVEL_HEIGHT, z: 0 }, { x, y: TROLLEY_Y, z: 0 });
  }
  for (const x of [BUILDING.x0, BUILDING.x1]) pts.push({ x, y: CRANE_ROOF, z: BUILDING.z1 }, { x, y: CRANE_YARD_FLOOR, z: BUILDING.z1 });
  pts.push({ x: 0, y: 0, z: 0 }, { x: 0, y: CRANE_HEIGHT + 3, z: 0 });
  return pts;
}

const PIVOT = new Vector3(15, 9, 6);
const DEFAULT_INSETS = Object.freeze({ left: 0.012, right: 0.32, top: 0.065, bottom: 0.145 });

// 求默认机位。fov、aspect 是相机的视场角和宽高比；insets 是四边被界面占掉的宽度 / 高度占视口的比例（0..1）。
// 返回 { position, target, distance }。
export function fitCraneShot(fov, aspect, insets = DEFAULT_INSETS) {
  return fitMachineShot(fov, aspect, insets, craneKeyPoints(), PIVOT, CRANE_VIEW);
}

export function fitMachineShot(fov, aspect, insets, points, pivot, view) {
  const cam = new PerspectiveCamera(fov, aspect, 1, 9000);
  const dir = new Vector3(Math.cos(view.azimuth) * Math.cos(view.pitch), Math.sin(view.pitch), Math.sin(view.azimuth) * Math.cos(view.pitch));
  const target = pivot.clone();
  const v = new Vector3(), right = new Vector3(), up = new Vector3();
  // 安全区（界面没占的部分）在屏幕上的范围，换算成 -1..1 的坐标
  const x0 = -1 + 2 * insets.left, x1 = 1 - 2 * insets.right;
  const y0 = -1 + 2 * insets.bottom, y1 = 1 - 2 * insets.top;
  let distance = 46;
  for (let i = 0; i < 40; i++) {
    cam.position.copy(target).addScaledVector(dir, distance);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (const p of points) {
      v.set(p.x, p.y, p.z).project(cam);
      bx0 = Math.min(bx0, v.x); bx1 = Math.max(bx1, v.x); by0 = Math.min(by0, v.y); by1 = Math.max(by1, v.y);
    }
    // 画面右方和上方的世界方向（相机矩阵的前两列）；屏幕 1 个单位（-1..1）对应多少米
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    up.setFromMatrixColumn(cam.matrixWorld, 1);
    const halfH = distance * Math.tan(fov * Math.PI / 360), halfW = halfH * aspect;
    target.addScaledVector(right, ((bx0 + bx1) / 2 - (x0 + x1) / 2) * halfW);
    target.addScaledVector(up, ((by0 + by1) / 2 - (y0 + y1) / 2) * halfH);
    const k = Math.max((bx1 - bx0) / (x1 - x0), (by1 - by0) / (y1 - y0));
    distance *= 1 + (k - 1) * 0.7;
  }
  // 收尾：上面是逐步逼近，这里保证一定有解——还有关键点落在安全区外就把镜头再拉远一点
  const fits = () => {
    cam.position.copy(target).addScaledVector(dir, distance);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    return points.every((p) => { v.set(p.x, p.y, p.z).project(cam); return v.x >= x0 - 1e-4 && v.x <= x1 + 1e-4 && v.y >= y0 - 1e-4 && v.y <= y1 + 1e-4; });
  };
  for (let i = 0; i < 40 && !fits(); i++) distance *= 1.02;
  const position = target.clone().addScaledVector(dir, distance);
  // 转动和缩放的支点：沿视线滑到作业面中间（料场和楼顶之间）。画面不变，但拉近时镜头对着的是作业面，不是楼的墙
  const depth = pivot.clone().sub(position).dot(dir);
  return { position, target: position.clone().addScaledVector(dir, depth), distance };
}
