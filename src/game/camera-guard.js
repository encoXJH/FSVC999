// src/game/camera-guard.js — 镜头不进楼
// 纯函数（不碰 DOM、Three.js、时钟）：镜头离楼太近时（进了楼体，或贴着墙、贴着屋面），
// 把镜头挪到离所有楼都够远的位置，同时尽量保持它原来的方向。
//
// 背景：用户试玩到第 760 天，截图里整个画面被一个米色平面占满。
// 无头浏览器里用真实鼠标复现到的是"贴着屋面"：镜头在教学楼的平面范围内、只高出屋面 2.6 米，
// 整个画面是一大片屋面和墙面。用户当时是否在楼体内部没有复现出来。
// 镜头绕着楼的中心转，没有任何东西拦着它，所以会贴到楼的表面跟前。
//
// 楼是逐层长起来的：只有建到的那几层才挡镜头，没建到的楼层是空的脚手架，镜头可以看进去。
// 各栋楼"此刻建到多高"由调用方给出（见 boot.js 里的 buildingHeightNow），这里只做几何判断。
//
// 旋转约定：楼体盒子绕 y 轴转 -rot（construction.js 的 buildPart），也就是长边在世界里的方向是
// (cos rot, sin rot)。picking.js 的点击盒用的是相反的符号，两边对不上（见 PROGRESS 遗留）；
// 这里以画出来的楼为准，并由浏览器实测逐栋核对过（85 个部分的角点偏差为 0）。
import { BUILDINGS } from '../layout.js';

export const CAMERA_CLEARANCE = 25;   // 镜头离任何楼的外墙、屋面至少这么远（米）：再近就只剩一片墙面或屋面
const ROOF_EXTRA = { crenel: 8.5, atrium: 6, other: 3.5 };   // 屋面上的东西有多高（construction.js 给塔吊大臂留净空用的同一组数）
const SCAFFOLD = 1.8;                                           // 施工中：已浇楼面之上还有这么高的脚手架和防护网

// 每个楼体部分的 cos / sin 只算一次（layout.js 是静态数据）
const PARTS = BUILDINGS.flatMap((b) => b.parts.map((p) => {
  const a = ((p.rot || 0) * Math.PI) / 180;
  return { b, p, c: Math.cos(a), s: Math.sin(a) };
}));

// 世界坐标 → 楼体盒子的局部坐标（lx 沿长边，lz 沿短边）
function toLocal(p, x, z) {
  const a = ((p.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const dx = x - p.cx, dz = z - p.cz;
  return { lx: dx * c + dz * s, lz: -dx * s + dz * c };
}

// 楼体盒子在世界里的四个角（x, z）：角 0→1 沿长边。测试用它核对尺寸和朝向。
export function partCorners(p) {
  const a = ((p.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => ({
    x: p.cx + sx * p.w / 2 * c - sz * p.d / 2 * s,
    z: p.cz + sx * p.w / 2 * s + sz * p.d / 2 * c,
  }));
}

// (x, z) 是否在楼体部分的平面范围内（margin 把范围外扩多少米）
export function pointInPart(p, x, z, margin = 0) {
  const { lx, lz } = toLocal(p, x, z);
  return Math.abs(lx) < p.w / 2 + margin && Math.abs(lz) < p.d / 2 + margin;
}

// 一栋楼此刻已经建到的高度（米）。0 = 还没出地面。
export function builtTop(b, heightNow) {
  return Math.max(0, Math.min(b.height, Number(heightNow(b)) || 0));
}

// 镜头在这一栋楼周围要避开的高度（米）：已建高度 + 屋面上的东西（或脚手架）+ 留的余量。0 = 不挡镜头。
export function guardTop(b, heightNow) {
  const built = builtTop(b, heightNow);
  if (built <= 0.5) return 0;
  const extra = built >= b.height ? (b.crenel ? ROOF_EXTRA.crenel : b.style === 'atrium' ? ROOF_EXTRA.atrium : ROOF_EXTRA.other) : SCAFFOLD;
  return built + extra + CAMERA_CLEARANCE;
}

// 这一栋楼是否把 (x, y, z) 包在楼体里面（平面在楼内、且低于已建到的屋面）
export function insideBuilding(b, x, y, z, heightNow) {
  const top = builtTop(b, heightNow);
  if (top <= 0.5 || y >= top) return false;
  return b.parts.some((p) => pointInPart(p, x, z));
}

// 镜头此刻是否在某栋楼的楼体里面（已经穿模）。不带余量，是严格判断；测试和浏览器实测用它。
export function cameraInside(x, y, z, heightNow) {
  return BUILDINGS.some((b) => insideBuilding(b, x, y, z, heightNow));
}

// 镜头在 (x, y, z) 处是否被任何一栋楼挡住（在它的"外墙外扩余量、上到 guardTop"的盒子里）
export function cameraBlocked(x, y, z, heightNow) {
  for (const { b, p } of PARTS) {
    const top = guardTop(b, heightNow);
    if (top <= 0 || y >= top) continue;
    if (pointInPart(p, x, z, CAMERA_CLEARANCE)) return true;
  }
  return false;
}

// 镜头在 (x, y, z) 处离所有楼是否都够远
export function cameraClear(x, y, z, heightNow) {
  return !cameraBlocked(x, y, z, heightNow);
}

// 把镜头从 pos 挪到离所有楼都够远的位置。target 是注视点（不动）。
// 返回 { x, y, z, moved }：moved 为假表示镜头本来就在楼外，位置原样返回。
//
// 做法：先后退，再抬高，两者取"画面变化最小"的那个。
//   后退：沿视线（注视点 → 镜头）往后退，方向不变，但低角度时要退很远（实测 40 米 → 430 米）；
//   抬高：水平位置不动，把镜头竖直抬到所有楼的保留范围之上，再看东西的角度会变陡。
// "画面变化最小"按镜头实际挪动的距离算；两个都不可行时退到不管用为止。
export function pushCameraOut(target, pos, heightNow) {
  let dx = pos.x - target.x, dy = pos.y - target.y, dz = pos.z - target.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 1e-6) || cameraClear(pos.x, pos.y, pos.z, heightNow)) return { x: pos.x, y: pos.y, z: pos.z, moved: false };
  dx /= dist; dy /= dist; dz /= dist;

  // 1) 后退：沿视线找最近的、离所有楼都够远的点（方向不变，低角度时要退很远）
  const back = retreatAlongSight(target, { x: dx, y: dy, z: dz }, dist, heightNow);
  // 2) 升高：镜头沿"以注视点为球心、半径不变"的球面往上走——方位角和距离都不变，只是俯角变陡。
  //    不能竖直抬：那样镜头相对注视点的水平方向会变，画面就转向了（实测方位角偏 21°）。
  const rise = riseOnSphere(target, { x: dx, y: dy, z: dz }, dist, heightNow);
  const backMove = back ? Math.hypot(back.x - pos.x, back.y - pos.y, back.z - pos.z) : Infinity;
  const riseMove = rise ? Math.hypot(rise.x - pos.x, rise.y - pos.y, rise.z - pos.z) : Infinity;
  const out = riseMove <= backMove ? rise : back;
  if (!out) return { x: pos.x, y: pos.y, z: pos.z, moved: false };
  return { x: out.x, y: out.y, z: out.z, moved: true };
}

// 沿球面升高：保持水平方位角和到注视点的距离，俯角一点一点加大，找第一个离所有楼都够远的位置。
// 最大俯角 85°（再大就接近正俯视，玩家分不清方向）。找不到返回 null。
function riseOnSphere(target, dir, dist, heightNow) {
  const az = Math.atan2(dir.x, dir.z);
  for (let deg = 5; deg <= 85; deg += 2.5) {
    const pitch = (deg * Math.PI) / 180;
    const p = {
      x: target.x + Math.cos(pitch) * Math.sin(az) * dist,
      y: target.y + Math.sin(pitch) * dist,
      z: target.z + Math.cos(pitch) * Math.cos(az) * dist,
    };
    if (cameraClear(p.x, p.y, p.z, heightNow)) return p;
  }
  return null;
}

// 沿射线（从 target 沿 dir，从 t ≥ from 起往外走）找最近的、离所有楼都够远的距离；找不到返回 null。
function retreatAlongSight(target, dir, from, heightNow) {
  // 最多退到 1500 米（镜头最远 1900 米）；步长先粗后细
  const FAR = 1500;
  // 找出射线上所有"离开某个盒子"的距离，从小到大试
  let t = from;
  for (let pass = 0; pass <= PARTS.length; pass++) {
    const py = target.y + dir.y * t;
    let exit = Infinity;
    for (const part of PARTS) {
      const top = guardTop(part.b, heightNow);
      if (top <= 0 || py >= top) continue;
      const span = boxSpan(target, dir, part, top);
      if (!span || span[0] > t || span[1] <= t) continue;   // 镜头此刻不在这个盒子里
      if (span[1] < exit) exit = span[1];
    }
    if (exit === Infinity) return { x: target.x + dir.x * t, y: target.y + dir.y * t, z: target.z + dir.z * t };
    t = exit + 1e-3;
    if (t > FAR) return null;
  }
  return null;
}

// 射线（从 target 沿 dir，t ≥ 0）落在楼体盒子（外扩了余量、上到 top）里的那一段 [tin, tout]；不相交返回 null。
function boxSpan(target, dir, part, top) {
  const { p, c, s } = part;
  const ox = target.x - p.cx, oz = target.z - p.cz;
  const lox = ox * c + oz * s, loz = -ox * s + oz * c;             // 起点的局部坐标
  const ldx = dir.x * c + dir.z * s, ldz = -dir.x * s + dir.z * c; // 方向的局部坐标
  let tin = 0, tout = Infinity;
  for (const [o, d, h] of [[lox, ldx, p.w / 2 + CAMERA_CLEARANCE], [loz, ldz, p.d / 2 + CAMERA_CLEARANCE]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(o) >= h) return null; continue; }
    let t0 = (-h - o) / d, t1 = (h - o) / d;
    if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
    if (t0 > tin) tin = t0;
    if (t1 < tout) tout = t1;
    if (tin >= tout) return null;
  }
  // 高度：盒子下不封底，上到 top。方向朝上时从顶面离开；起点已在顶面之上又往上走则永远进不去
  if (dir.y > 1e-9) tout = Math.min(tout, (top - target.y) / dir.y);
  else if (target.y >= top) return null;
  return tin < tout ? [tin, tout] : null;
}
