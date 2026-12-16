// src/game/tower-crane.js — 塔吊吊装的规则层（E27）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
//
// 作业面是一小块：塔吊立在原点，楼在 +x 一侧（楼顶 16 米），料场紧挨着楼的南侧（z = 11）。
// 钢梁沿 z 方向（长 9 米），在料场和楼顶都是这个朝向；吊具和钢梁沿 x 一排排摆放。
// 操作按画面方向：A / D 左右、W / S 前后（都按当前镜头朝向换算成世界方向）、Q / E 升降；
// 大臂的回转和小车的前后由规则层自己分解，玩家不用再管"回转 / 变幅"。
// 吊具和钢梁都不能低于它们正下方的支撑面（料场垫木、料场的钢梁、屋面、已装好的梁）：
// 水平移动撞上更高的支撑面会被挡住（能沿着滑就滑过去），垂直下降会停在支撑面上方 0.1 米 —— 画面上不会穿进任何东西。
// 贴着支撑面时不能水平拖动（吊具搁在钢梁上、钢梁搁在屋面上），要先升起来。
// 吊着的钢梁会摆动：吊钩的速度突然变化，钢梁因为惯性甩出去；越接近支撑面摆幅越小，搁稳时正好在吊钩正下方。
// 结果换算成 E27 的三个选项键，结算完全沿用原事件。
import { advanceWorkClock } from './work-clock.js';
import {
  CRANE_BEAMS, CRANE_BEAM_LEN, CRANE_BEAM_H, CRANE_BEAM_W, CRANE_SLOT_X, CRANE_YARD_Z, CRANE_YARD_SHIFT, CRANE_YARD_HALF, CRANE_YARD_MARGIN,
  CRANE_ROOF, CRANE_BUILDING_HALF, CRANE_BUILDING_MARGIN, CRANE_YARD_FLOOR, CRANE_HOOK_DROP, CRANE_HOOK_HALF, CRANE_HOOK_REACH, CRANE_HOOK_GAP, CRANE_RIG,
  CRANE_START_HEIGHT, CRANE_TIME_LIMIT, CRANE_HOOK_SPEED, CRANE_HOOK_ACCEL, CRANE_APPROACH_RADIUS, CRANE_APPROACH_MIN, CRANE_HOIST_SPEED,
  CRANE_ANGLE_MIN, CRANE_ANGLE_MAX, CRANE_SWAY, CRANE_SWAY_GAIN, CRANE_WIND_GAIN, CRANE_SWAY_MAX, CRANE_SWAY_FADE, CRANE_SWAY_KILL,
  CRANE_PICK_Z, CRANE_PLACE_X, CRANE_PLACE_Z, CRANE_SLOW, CRANE_BUMP, CRANE_TROLLEY_MIN, CRANE_JIB, CRANE_HEIGHT, CRANE_RESULT,
} from './data/config.js';

const EPS = 1e-6;
const HALF_LEN = CRANE_BEAM_LEN / 2, HALF_W = CRANE_BEAM_W / 2;
const RISE = CRANE_RIG + CRANE_BEAM_H / 2;             // 吊钩滑轮组中心到钢梁底的高度
const REACH = CRANE_HOOK_HALF + HALF_W;                // 两个半宽相加：两个东西在 x 方向上刚好贴上
const TOUCH_X = CRANE_BEAM_W + CRANE_BUMP;             // 吊着的钢梁离已装好的梁这么近（沿 x）且没高出它，就算碰到
const ROOF_BEAM_TOP = CRANE_ROOF + CRANE_BEAM_H;
const YARD_BEAM_TOP = CRANE_YARD_FLOOR + CRANE_BEAM_H;

// 料场里 5 根钢梁的位置：比对应的落点靠近塔身 4 米，每趟都要横移
export const LANE_X = Object.freeze(CRANE_SLOT_X.map((x) => x - CRANE_YARD_SHIFT));
export const BUILDING = Object.freeze({
  x0: CRANE_SLOT_X[0] - CRANE_BUILDING_MARGIN, x1: CRANE_SLOT_X[CRANE_SLOT_X.length - 1] + CRANE_BUILDING_MARGIN,
  z0: -CRANE_BUILDING_HALF, z1: CRANE_BUILDING_HALF, roof: CRANE_ROOF,
});
export const YARD = Object.freeze({
  x0: LANE_X[0] - CRANE_YARD_MARGIN, x1: LANE_X[LANE_X.length - 1] + CRANE_YARD_MARGIN,
  z0: CRANE_YARD_Z - CRANE_YARD_HALF, z1: CRANE_YARD_Z + CRANE_YARD_HALF,
});
// 作业范围：料场和楼顶所在的那块平台（吊钩出不去）
export const AREA = Object.freeze({
  x0: Math.min(BUILDING.x0, YARD.x0) - 0.5, x1: Math.max(BUILDING.x1, YARD.x1) + 0.5,
  z0: BUILDING.z0 - 1, z1: YARD.z1 + 0.5,
});
// 三个关键高度（吊钩滑轮组中心的高度）
export const YARD_SEAT = YARD_BEAM_TOP + CRANE_HOOK_GAP + CRANE_HOOK_DROP;   // 空钩的吊具压在料场的钢梁上
export const ROOF_SEAT = CRANE_ROOF + CRANE_HOOK_GAP + RISE;                 // 吊着钢梁落在屋面上
export const TRAVEL_HEIGHT = ROOF_BEAM_TOP + CRANE_BUMP + RISE;              // 吊着钢梁从已装好的梁上方经过

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const axis = (keys, positive, negative) => (keys?.[positive] ? 1 : 0) - (keys?.[negative] ? 1 : 0);
const still = () => ({ x: 0, z: 0, vx: 0, vz: 0 });

export function startTowerCrane(wind = 0.3) {
  const x = LANE_X[0], z = CRANE_YARD_Z;
  return {
    x, z,                       // 吊钩的平面位置（米）：规则层的 x 向右、z 朝向默认机位
    vx: 0, vz: 0,               // 吊钩的水平速度（米/秒）
    h: CRANE_START_HEIGHT,      // 吊钩滑轮组中心离地高度（米）：开局悬在 1 号钢梁上方
    angle: Math.atan2(z, x),    // 大臂的回转角（弧度）：0 = 指向 +x；画面层用
    r: Math.hypot(x, z),        // 小车在大臂上的距离（米）：画面层用
    sway: still(),              // 钢梁相对吊钩的摆动偏移（米）和速度
    carrying: -1,               // 吊着第几根（-1 空钩）
    pickedFrom: null,           // 吊起时钢梁在料场的位置（画面层用来把钢梁平滑地收到吊钩正下方）
    used: [],                   // 已经离开料场的钢梁（吊着的、已放稳的）
    placed: [],                 // 已放稳的落点序号
    brakeX: 0, brakeZ: 0,
    bumps: 0,                   // 碰撞次数
    elapsed: 0,
    wind: clamp(wind, 0, 1),
    phase: 'pickup',            // pickup（空钩去料场）→ place（送到落点）→ done
    result: null,
    blocked: false,             // 这一步水平移动是否被支撑面挡住
    blockedBy: null,            // 被什么挡住：'building' 楼 / 'placed' 楼顶上已装好的梁 / 'yard' 料场的钢梁
    touching: false,            // 正贴着已装好的梁（一次接触只记一次）
  };
}

// (x, z) 处、半宽 hx、半长 hz 的东西正下方最高的支撑面：料场垫木、料场里还没吊走的钢梁、屋面、楼顶上已装好的梁。
export function supportTop(session, x, z, hx, hz) {
  let top = CRANE_YARD_FLOOR;
  if (x + hx > BUILDING.x0 && x - hx < BUILDING.x1 && z + hz > BUILDING.z0 && z - hz < BUILDING.z1) top = CRANE_ROOF;
  if (Math.abs(z - CRANE_YARD_Z) < HALF_LEN + hz) {
    for (let j = 0; j < CRANE_BEAMS; j++) if (!session.used.includes(j) && Math.abs(x - LANE_X[j]) < hx + HALF_W) top = Math.max(top, YARD_BEAM_TOP);
  }
  if (Math.abs(z) < HALF_LEN + hz) {
    for (const i of session.placed) if (Math.abs(x - CRANE_SLOT_X[i]) < hx + HALF_W) top = Math.max(top, ROOF_BEAM_TOP);
  }
  return top;
}

// 吊钩正下方的平面位置
export const hookPos = (session) => ({ x: session.x, z: session.z });
// 钢梁的位置：吊钩下方 + 摆动偏移
export const loadPos = (session) => ({ x: session.x + session.sway.x, z: session.z + session.sway.z });

// 吊钩在 (x, z) 处最低能到的高度：空钩按吊具算，吊着钢梁按钢梁算
function floorAt(session, x, z) {
  const carrying = session.carrying >= 0;
  return supportTop(session, x, z, carrying ? HALF_W : CRANE_HOOK_HALF, carrying ? HALF_LEN : CRANE_HOOK_REACH)
    + (carrying ? RISE : CRANE_HOOK_DROP) + CRANE_HOOK_GAP;
}

// 下一个要去的料位（空钩时）或落点（吊着钢梁时）
export function craneTarget(session) {
  if (session.carrying >= 0) {
    const under = slotUnder(session, session);
    const i = under >= 0 ? under : CRANE_SLOT_X.findIndex((_, k) => !session.placed.includes(k));
    return { kind: 'slot', index: i, x: CRANE_SLOT_X[i], z: 0 };
  }
  const under = laneUnder(session);
  const j = under >= 0 && Math.abs(session.z - CRANE_YARD_Z) <= CRANE_PICK_Z
    ? under : LANE_X.findIndex((_, k) => !session.used.includes(k));
  return { kind: 'lane', index: j, x: LANE_X[j], z: CRANE_YARD_Z };
}

// 钢梁对准了哪个空落点（没有则 -1）
function slotUnder(session, load) {
  return CRANE_SLOT_X.findIndex((x, i) => !session.placed.includes(i) && Math.abs(load.x - x) <= CRANE_PLACE_X && Math.abs(load.z) <= CRANE_PLACE_Z);
}
// 吊具压在料场哪根还没吊走的钢梁上（没有则 -1）
function laneUnder(session) {
  return LANE_X.findIndex((x, k) => !session.used.includes(k) && Math.abs(session.x - x) <= REACH && Math.abs(session.z - CRANE_YARD_Z) < HALF_LEN + CRANE_HOOK_REACH);
}
// 线段 from→to 是否穿过矩形 (x0..x1, z0..z1) 的内部
function segmentHitsRect(from, to, x0, x1, z0, z1) {
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[from.x, to.x - from.x, x0, x1], [from.z, to.z - from.z, z0, z1]]) {
    if (Math.abs(d) < 1e-12) { if (a <= lo || a >= hi) return false; continue; }
    let ta = (lo - a) / d, tb = (hi - a) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 >= t1) return false;
  }
  return true;
}
// 从当前位置直线走到 target，按当前高度会不会被挡住；被什么挡住：
// 'building' 楼 / 'placed' 楼顶上已装好的梁 / 'yard' 料场里还没吊走的钢梁 / null 不挡。
// 吊着的钢梁经过已装好的梁上方要留出 CRANE_BUMP 的余量（否则算碰撞），其余按支撑面算。
function pathBlocker(session, target) {
  const from = hookPos(session);
  const carrying = session.carrying >= 0;
  const hx = carrying ? HALF_W : CRANE_HOOK_HALF, hz = carrying ? HALF_LEN : CRANE_HOOK_REACH;
  const need = (top, margin = CRANE_HOOK_GAP) => top + margin + (carrying ? RISE : CRANE_HOOK_DROP) > session.h + EPS;
  const hits = (bx, bz) => segmentHitsRect(from, target, bx - hx - HALF_W, bx + hx + HALF_W, bz - hz - HALF_LEN, bz + hz + HALF_LEN);
  if (need(CRANE_ROOF) && segmentHitsRect(from, target, BUILDING.x0 - hx, BUILDING.x1 + hx, BUILDING.z0 - hz, BUILDING.z1 + hz)) return 'building';
  for (const i of session.placed) if (need(ROOF_BEAM_TOP, carrying ? CRANE_BUMP : CRANE_HOOK_GAP) && hits(CRANE_SLOT_X[i], 0)) return 'placed';
  for (let j = 0; j < CRANE_BEAMS; j++) if (!session.used.includes(j) && need(YARD_BEAM_TOP) && hits(LANE_X[j], CRANE_YARD_Z)) return 'yard';
  return null;
}

// 推进一步。keys 是 { left, right, forward, back, hoistUp, hoistDown }，dt 是秒。
// left / right = 沿 x 负 / 正方向，forward / back = 沿 z 负 / 正方向（forward 是"往楼那边"）。
// 返回这一步发生的事：{ picked, placed, bumped, finished }。
export function stepTowerCrane(session, keys, dt) {
  const events = { picked: false, placed: false, bumped: false, finished: false };
  if (session.phase === 'done' || !(dt > 0)) return events;
  dt = advanceWorkClock(session, dt, CRANE_TIME_LIMIT);
  const carrying = session.carrying >= 0;
  const hx = carrying ? HALF_W : CRANE_HOOK_HALF, hz = carrying ? HALF_LEN : CRANE_HOOK_REACH;
  const prevX = session.x, prevZ = session.z, prevVx = session.vx, prevVz = session.vz;
  const h0 = session.h;

  // 想要的水平速度；快到目标时自动放慢，方便对准
  let wx = axis(keys, 'right', 'left'), wz = axis(keys, 'back', 'forward');
  const len = Math.hypot(wx, wz);
  if (len > 1) { wx /= len; wz /= len; }
  const target = craneTarget(session);
  const tx = target.x - session.x, tz = target.z - session.z, dist = Math.hypot(tx, tz);
  let pace = 1;
  if (len > 0 && dist > EPS && dist < CRANE_APPROACH_RADIUS) {
    const toward = Math.max(0, (wx * tx + wz * tz) / (len * dist));
    pace = 1 - (1 - CRANE_APPROACH_MIN) * (1 - dist / CRANE_APPROACH_RADIUS) * toward;
  }
  // 每轴独立制动，斜向移动时一轴先到位也能沿另一轴继续走。
  if (Math.sign(wx) !== session.brakeX) session.brakeX = 0;
  if (Math.sign(wz) !== session.brakeZ) session.brakeZ = 0;
  if (session.brakeX) wx = 0;
  if (session.brakeZ) wz = 0;
  const maxDv = CRANE_HOOK_ACCEL * dt;
  session.vx += clamp(wx * CRANE_HOOK_SPEED * pace - session.vx, -maxDv, maxDv);
  session.vz += clamp(wz * CRANE_HOOK_SPEED * pace - session.vz, -maxDv, maxDv);
  let nx = session.x + session.vx * dt, nz = session.z + session.vz * dt;
  const stopX = tx * wx > 0 && (nx - target.x) * wx >= -1e-6;
  const stopZ = tz * wz > 0 && (nz - target.z) * wz >= -1e-6;
  if (stopX) nx = target.x;
  if (stopZ) nz = target.z;
  // 作业范围：平台的范围、大臂够得着的距离、回转角
  nx = clamp(nx, AREA.x0, AREA.x1); nz = clamp(nz, AREA.z0, AREA.z1);
  const r = clamp(Math.hypot(nx, nz), CRANE_TROLLEY_MIN, CRANE_JIB);
  const a = clamp(Math.atan2(nz, nx), CRANE_ANGLE_MIN, CRANE_ANGLE_MAX);
  nx = Math.cos(a) * r; nz = Math.sin(a) * r;

  // 支撑面：不能低于它。水平移动撞上更高的支撑面 → 挡住（能沿着滑就滑过去）；下降 → 停在支撑面上。
  session.blocked = false;
  session.blockedBy = null;
  // 贴着支撑面（吊具搁在钢梁 / 垫木上，或钢梁搁在屋面 / 已装好的梁上）时不能水平拖动：要先升起来
  const under0 = supportTop(session, session.x, session.z, hx, hz);
  const resting = h0 - (carrying ? RISE : CRANE_HOOK_DROP) <= under0 + CRANE_HOOK_GAP + 1e-4;
  if (resting) {
    nx = session.x; nz = session.z;
    session.blocked = len > 0;
    session.blockedBy = under0 > CRANE_ROOF ? 'placed' : under0 >= CRANE_ROOF ? 'building' : 'yard';
  }
  if (floorAt(session, nx, nz) > h0 + EPS) {
    const support = supportTop(session, nx, nz, hx, hz);
    session.blockedBy = support > CRANE_ROOF ? 'placed' : support >= CRANE_ROOF ? 'building' : 'yard';
    session.blocked = true;
    if (floorAt(session, nx, session.z) <= h0 + EPS) nz = session.z;
    else if (floorAt(session, session.x, nz) <= h0 + EPS) nx = session.x;
    else { nx = session.x; nz = session.z; }
  }
  // 速度取实际位移：被挡住或沿着滑时，速度自然只剩没被挡住的那一部分
  session.vx = (nx - prevX) / dt; session.vz = (nz - prevZ) / dt;
  if (stopX && Math.abs(nx - target.x) < EPS) { session.vx = 0; session.brakeX = Math.sign(wx); }
  if (stopZ && Math.abs(nz - target.z) < EPS) { session.vz = 0; session.brakeZ = Math.sign(wz); }
  session.x = nx; session.z = nz;
  session.angle = Math.atan2(nz, nx); session.r = Math.hypot(nx, nz);
  session.h = clamp(h0 + axis(keys, 'hoistUp', 'hoistDown') * CRANE_HOIST_SPEED * dt, 0, CRANE_HEIGHT);
  const floor = floorAt(session, nx, nz);
  if (session.h < floor) session.h = floor;

  if (carrying) {
    // 钢梁的摆动：吊钩的速度突然变化，钢梁因为惯性甩出去；它自己往吊钩正下方回（带阻尼的弹簧）。
    // 冲量 = 这一步吊钩速度的变化量 × 增益（不乘 dt：速度的变化量本身就是"这一步变了多少"）。
    const s = session.sway;
    const gain = CRANE_SWAY_GAIN * (1 + CRANE_WIND_GAIN * session.wind);
    s.vx -= (session.vx - prevVx) * gain;
    s.vz -= (session.vz - prevVz) * gain;
    s.vx += (-s.x * CRANE_SWAY - s.vx * CRANE_SWAY * 0.9) * dt;
    s.vz += (-s.z * CRANE_SWAY - s.vz * CRANE_SWAY * 0.9) * dt;
    // 越接近支撑面摆动越小：摆幅收到"离支撑面的高度"以内，搁稳时钢梁正好在吊钩正下方，不会插进旁边的梁里
    const clear = session.h - RISE - supportTop(session, nx, nz, HALF_W, HALF_LEN) - CRANE_HOOK_GAP;
    if (clear < CRANE_SWAY_FADE) {
      // 速度和偏移一起收：只收速度的话摆动变成慢慢爬回吊钩正下方，钢梁看着像被拖在地上
      const k = Math.min(1, CRANE_SWAY_KILL * (1 - Math.max(0, clear) / CRANE_SWAY_FADE) * dt);
      s.vx -= s.vx * k; s.vz -= s.vz * k;
      s.x -= s.x * k; s.z -= s.z * k;
    }
    s.x += s.vx * dt; s.z += s.vz * dt;
    const off = Math.hypot(s.x, s.z), limit = Math.min(CRANE_SWAY_MAX, Math.max(0, clear) * 1.5);
    if (off > limit) { s.x *= limit / off; s.z *= limit / off; }
    // 摆出去的钢梁也不能低于它正下方的支撑面：摆到障碍上就被挡回来
    const sunk = () => session.h - RISE < supportTop(session, nx + s.x, nz + s.z, HALF_W, HALF_LEN) + CRANE_HOOK_GAP - EPS;
    for (let k = 0; k < 6 && sunk(); k++) { s.x *= 0.5; s.z *= 0.5; s.vx = 0; s.vz = 0; }
    if (sunk()) { s.x = 0; s.z = 0; }   // 收到底还在障碍里：钢梁回到吊钩正下方（那里的支撑面一定够低）
  }
  const swaySpeed = Math.hypot(session.sway.vx, session.sway.vz);

  if (carrying) {
    const load = loadPos(session);
    const bottom = session.h - RISE;
    // 碰撞：钢梁贴着已装好的梁（水平距离够近、底面又没高出它）。同一次接触只记一次，等离开再回来才算下一次。
    const touching = session.placed.some((i) => Math.abs(load.x - CRANE_SLOT_X[i]) <= TOUCH_X + EPS
      && Math.abs(load.z) < CRANE_BEAM_LEN && bottom < ROOF_BEAM_TOP + CRANE_BUMP - EPS);
    if (touching && !session.touching) { session.bumps++; events.bumped = true; }
    session.touching = touching;
    // 放稳：钢梁对准某个空落点、落在屋面上、摆动够小
    const seat = slotUnder(session, hookPos(session));
    if (seat >= 0 && bottom <= CRANE_ROOF + CRANE_HOOK_GAP + EPS && swaySpeed < CRANE_SLOW) {
      session.placed.push(seat);
      session.carrying = -1;
      session.pickedFrom = null;
      session.sway = still();
      session.touching = false;
      session.phase = 'pickup';
      events.placed = true;
      if (session.placed.length >= CRANE_BEAMS) finish(session, events);
    }
  } else if (session.phase === 'pickup') {
    // 吊起：空钩的吊具落在料场里还没吊走的某根钢梁上、并且在钢梁中间一段
    const j = laneUnder(session);
    if (j >= 0 && Math.abs(session.z - CRANE_YARD_Z) <= CRANE_PICK_Z && session.h <= YARD_SEAT + EPS) {
      session.carrying = j;
      session.used.push(j);
      session.pickedFrom = { x: LANE_X[j], z: CRANE_YARD_Z };
      session.sway = still();
      session.phase = 'place';
      events.picked = true;
    }
  }
  if (session.phase !== 'done' && session.elapsed >= CRANE_TIME_LIMIT) finish(session, events);
  return events;
}

function finish(session, events) {
  session.phase = 'done';
  session.result = craneResult(session);
  events.finished = true;
}

// 规定时间内做完了没有：5 根钢梁全部放稳（有没有碰撞不影响）
export function craneCompleted(session) {
  return !!session && session.placed.length >= CRANE_BEAMS;
}

// 现在该做什么（给界面显示当前步骤用）：只读状态。
export function craneHint(session) {
  if (session.phase === 'done') return null;
  if (session.carrying < 0) {
    const resting = session.h - CRANE_HOOK_DROP <= supportTop(session, session.x, session.z, CRANE_HOOK_HALF, CRANE_HOOK_REACH) + CRANE_HOOK_GAP + 1e-4;
    if (laneUnder(session) >= 0) {
      if (Math.abs(session.z - CRANE_YARD_Z) > CRANE_PICK_Z) return resting ? 'hookResting' : 'toBeamMiddle';
      return session.h > YARD_SEAT + EPS ? 'lowerAtYard' : 'waitPickup';
    }
    if (resting) return 'hookResting';
    return session.blocked || pathBlocker(session, craneTarget(session)) ? 'hookBlocked' : 'toYard';
  }
  const hook = hookPos(session);
  if (session.touching) return 'onPlacedBeam';
  const support = supportTop(session, session.x, session.z, HALF_W, HALF_LEN);
  const resting = session.h - RISE <= support + CRANE_HOOK_GAP + 1e-4;   // 钢梁底贴着支撑面
  if (resting) {
    if (support > CRANE_ROOF) return 'onPlacedBeam';
    if (support < CRANE_ROOF) return support > CRANE_YARD_FLOOR ? 'blockedByYard' : 'raiseFromYard';
    if (slotUnder(session, hook) < 0) return 'raiseFirst';
    return Math.hypot(session.sway.vx, session.sway.vz) >= CRANE_SLOW ? 'waitSteady' : 'waitPickup';
  }
  if (slotUnder(session, hook) < 0) {
    if (session.blocked) return session.blockedBy === 'building' ? 'blockedByBuilding' : session.blockedBy === 'yard' ? 'blockedByYard' : 'blockedByBeam';
    const blocker = pathBlocker(session, craneTarget(session));
    if (!blocker) return 'toTarget';
    return blocker === 'building' ? 'blockedByBuilding' : blocker === 'yard' ? 'blockedByYard' : 'raiseOverBeam';
  }
  return 'lowerAtTarget';
}

// 画面方向 → 规则层的方向。view = { right: {x, z}, forward: {x, z} }：画面右方和前方在世界平面上的单位向量。
// 各自归到最接近的一条世界轴上：按键始终和屏幕方向一致，吊钩又只沿料场和楼顶的格子走，不会斜着漂。
export function craneViewAxes(view) {
  const f = view?.forward, r = view?.right;
  if (!f || !r || !Number.isFinite(f.x + f.z + r.x + r.z) || Math.hypot(f.x, f.z) < 1e-6 || Math.hypot(r.x, r.z) < 1e-6) {
    return { sideX: 1, sideZ: 0, depthX: 0, depthZ: -1 };   // 镜头正俯视时退回默认方向
  }
  const depth = Math.abs(f.z) >= Math.abs(f.x) ? { x: 0, z: Math.sign(f.z) } : { x: Math.sign(f.x), z: 0 };
  const side = depth.z !== 0 ? { x: Math.sign(r.x), z: 0 } : { x: 0, z: Math.sign(r.z) };
  return { sideX: side.x, sideZ: side.z, depthX: depth.x, depthZ: depth.z };
}

// 屏幕按键（left / right / forward / back）换算成规则层的按键
export function craneKeysForView(keys, view) {
  const a = craneViewAxes(view);
  const side = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), depth = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
  const wx = a.sideX * side + a.depthX * depth, wz = a.sideZ * side + a.depthZ * depth;
  return { left: wx < 0, right: wx > 0, forward: wz < 0, back: wz > 0, hoistUp: !!keys.hoistUp, hoistDown: !!keys.hoistDown };
}

// 读数：离目标还差多少、该按哪个屏幕键。只读状态。
// 返回 { side: 'left' | 'right' | null, sideMeters, sideOk, depth: 'forward' | 'back' | null, depthMeters, depthOk }。
// 按吊钩的位置算，不按钢梁的中心：钢梁会晃，吊钩是玩家直接控制的东西，读数才稳。
// 画面左右 / 前后两个方向各自落在一条世界轴上（见 craneViewAxes）：世界轴上的偏差按该轴的容差判断是否对准，
// 再按画面方向告诉玩家该按哪个键。
export function craneAim(session, view) {
  const none = { side: null, sideMeters: 0, sideOk: true, depth: null, depthMeters: 0, depthOk: true };
  if (session.phase === 'done') return none;
  const carrying = session.carrying >= 0;
  const target = craneTarget(session);
  const dx = target.x - session.x, dz = target.z - session.z;
  const a = craneViewAxes(view);
  const side = dx * a.sideX + dz * a.sideZ, depth = dx * a.depthX + dz * a.depthZ;
  const sideIsX = a.sideX !== 0;
  const tolX = carrying ? CRANE_PLACE_X : REACH, tolZ = carrying ? CRANE_PLACE_Z : CRANE_PICK_Z;
  const sideOk = Math.abs(side) <= (sideIsX ? tolX : tolZ), depthOk = Math.abs(depth) <= (sideIsX ? tolZ : tolX);
  return {
    side: sideOk ? null : side > 0 ? 'right' : 'left', sideMeters: Math.abs(side), sideOk,
    depth: depthOk ? null : depth > 0 ? 'forward' : 'back', depthMeters: Math.abs(depth), depthOk,
  };
}

// 给界面看的读数。
export function craneStatus(session) {
  const hook = hookPos(session), load = loadPos(session);
  const carrying = session.carrying >= 0;
  const hx = carrying ? HALF_W : CRANE_HOOK_HALF, hz = carrying ? HALF_LEN : CRANE_HOOK_REACH;
  const under = supportTop(session, session.x, session.z, hx, hz);
  const target = session.phase === 'done' ? null : craneTarget(session);
  const aligned = carrying ? slotUnder(session, hook) >= 0 : (laneUnder(session) >= 0 && Math.abs(session.z - CRANE_YARD_Z) <= CRANE_PICK_Z);
  return {
    placed: session.placed.length, total: CRANE_BEAMS, bumps: session.bumps,
    left: Math.max(0, CRANE_TIME_LIMIT - session.elapsed),
    phase: session.phase, carrying: session.carrying, result: session.result, blocked: !!session.blocked, blockedBy: session.blockedBy,
    x: session.x, z: session.z, angle: session.angle, r: session.r, h: session.h,
    sway: Math.hypot(session.sway.x, session.sway.z),
    swaySpeed: Math.hypot(session.sway.vx, session.sway.vz),
    hook, load, target, aligned, under,
    // 吊具底（空钩）或钢梁底（吊着）离正下方支撑面的高度
    gap: Math.max(0, carrying ? session.h - RISE - under : session.h - CRANE_HOOK_DROP - under),
    // 吊钩离目标落点 / 料位多远
    miss: target ? Math.hypot(hook.x - target.x, hook.z - target.z) : 0,
  };
}

// 结果换算成 E27 的选项键：全部放稳且没有碰撞 → A；有碰撞 → B；没放满 → C
export function craneResult(session) {
  if (session.placed.length < CRANE_BEAMS) return CRANE_RESULT.incomplete;
  return session.bumps > 0 ? CRANE_RESULT.bumped : CRANE_RESULT.clean;
}
