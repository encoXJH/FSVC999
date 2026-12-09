// src/game/tower-crane.js — 塔吊吊装的规则层（E27）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
//
// 塔吊有三个动作同时由玩家控制：回转（角度 θ）、变幅（小车在大臂上的距离 r）、起升（吊钩高度 h）。
// 吊钩的位置 = (r·cosθ, h, r·sinθ)。钢梁挂在吊钩下面，会摆动：回转和变幅停得太急，钢梁会甩出去，
// 要等它稳住才能放。空钩回到料场降下去就吊起下一根；吊着送到楼顶的目标、对准、停稳、降到位就算放稳。
// 结果换算成 E27 的三个选项键，结算完全沿用原事件。
import {
  CRANE_BEAMS, CRANE_TIME_LIMIT, CRANE_SLEW_SPEED, CRANE_TROLLEY_SPEED, CRANE_HOIST_SPEED,
  CRANE_SLEW_ACCEL, CRANE_TROLLEY_ACCEL, CRANE_SWAY, CRANE_SWAY_GAIN, CRANE_SNAP, CRANE_SLOW,
  CRANE_CLEAR, CRANE_BUMP, CRANE_PICKUP_R, CRANE_PICKUP_ANGLE, CRANE_JIB, CRANE_HEIGHT, CRANE_RESULT, CRANE_BEAM_LEN,
} from './data/config.js';

// 楼的平面范围：5 个落点的包围范围外扩 5 米（外扩 3 米时最边上那根梁的一端会伸出屋面）；楼顶 = 落点的高度。
// 画面层的楼骨架按同一个范围搭（见 tower-crane-view.js）。
export function buildingFootprint() {
  const xs = BEAM_TARGETS.map((t) => polar(t.angle, t.r).x), zs = BEAM_TARGETS.map((t) => polar(t.angle, t.r).z);
  return {
    x0: Math.min(...xs) - 5, x1: Math.max(...xs) + 5,
    z0: Math.min(...zs) - 5, z1: Math.max(...zs) + 5,
    roof: BEAM_TARGETS[0].h,
  };
}

// 吊钩（连同钢梁的半长）是否在楼的平面范围内
function overBuilding(angle, r) {
  const f = buildingFootprint(), m = CRANE_BEAM_LEN / 2;
  const p = polar(angle, r);
  return p.x > f.x0 - m && p.x < f.x1 + m && p.z > f.z0 - m && p.z < f.z1 + m;
}

// 5 根钢梁在楼顶的目标位置（极坐标：角度、距离、离地高度）。高度都等于楼顶的高度。
// 原来分散在 30–42 米不同的层：但规则层"钢梁不能低于楼顶进楼"以最低的落点为楼顶，高于楼顶的落点下面没有楼板，
// 梁放上去是悬在半空的。统一到楼顶后，每根梁都放在屋面板上，钢梁也永远不会进到楼里。
// 方位和距离各不相同：先吊近的。
export const ROOF_HEIGHT = 30;
export const BEAM_TARGETS = Object.freeze([
  Object.freeze({ angle: 0.25, r: 20, h: ROOF_HEIGHT }),
  Object.freeze({ angle: 0.75, r: 26, h: ROOF_HEIGHT }),
  Object.freeze({ angle: 1.2, r: 22, h: ROOF_HEIGHT }),
  Object.freeze({ angle: 0.5, r: 34, h: ROOF_HEIGHT }),
  Object.freeze({ angle: 0.95, r: 38, h: ROOF_HEIGHT }),
]);

// 极坐标 → 平面坐标（规则层自己的坐标系：x 向右、z 向前）
export const polar = (angle, r) => ({ x: Math.cos(angle) * r, z: Math.sin(angle) * r });

export function startTowerCrane(wind = 0.3) {
  return {
    angle: CRANE_PICKUP_ANGLE,   // 回转角（弧度）
    r: CRANE_PICKUP_R,           // 小车在大臂上的距离（米）
    h: 20,                       // 吊钩离地高度（米）：开局悬在料场上方，要先降下去
    w: 0,                        // 回转角速度
    v: 0,                        // 小车速度
    sway: { x: 0, z: 0, vx: 0, vz: 0 },   // 钢梁相对吊钩的摆动偏移（米）和速度
    carrying: -1,                // 吊着第几根（-1 空钩）
    placed: [],                  // 已放稳的序号
    bumps: 0,                    // 碰撞次数
    elapsed: 0,
    wind: Math.max(0, Math.min(1, wind)),
    phase: 'pickup',             // pickup（空钩去料场）→ place（送到目标）→ done
    result: null,
  };
}

const axis = (keys, positive, negative) => (keys?.[positive] ? 1 : 0) - (keys?.[negative] ? 1 : 0);

// 吊钩正下方的平面位置
export function hookPos(session) {
  return polar(session.angle, session.r);
}

// 钢梁的位置：吊钩下方 + 摆动偏移
export function loadPos(session) {
  const p = hookPos(session);
  return { x: p.x + session.sway.x, z: p.z + session.sway.z };
}

// 推进一步。keys 是 { slewLeft, slewRight, trolleyOut, trolleyIn, hoistUp, hoistDown }，dt 是秒。
// 返回这一步发生的事：{ picked, placed, bumped, finished }。
export function stepTowerCrane(session, keys, dt) {
  const events = { picked: false, placed: false, bumped: false, finished: false };
  if (session.phase === 'done' || !(dt > 0)) return events;
  session.elapsed += dt;

  // 回转：按住逐渐加速到额定角速度，松开逐渐停下（塔吊的回转有惯性）
  // slewRight = 角度增大（俯视时顺时针转）；slewLeft = 角度减小
  const wantW = axis(keys, 'slewRight', 'slewLeft') * CRANE_SLEW_SPEED;
  const maxDw = CRANE_SLEW_ACCEL * dt;
  const prevW = session.w, prevV = session.v;
  const prevAngle = session.angle, prevR = session.r;
  session.w += Math.max(-maxDw, Math.min(maxDw, wantW - session.w));
  session.angle += session.w * dt;
  // 变幅：小车沿大臂前后
  const wantV = axis(keys, 'trolleyOut', 'trolleyIn') * CRANE_TROLLEY_SPEED;
  const maxDv = CRANE_TROLLEY_ACCEL * dt;
  session.v += Math.max(-maxDv, Math.min(maxDv, wantV - session.v));
  session.r = Math.max(6, Math.min(CRANE_JIB, session.r + session.v * dt));
  // 起升：吊钩升降
  session.h = Math.max(2, Math.min(CRANE_HEIGHT, session.h + axis(keys, 'hoistUp', 'hoistDown') * CRANE_HOIST_SPEED * dt));

  // 楼：吊着钢梁时不能低于楼顶进入楼的范围，否则钢梁会穿过楼板和柱子。
  // 从外面低空闯进来：退回上一步的位置并停住（要先把吊钩升到楼顶以上）；已经在楼上方：不能降到楼顶以下。
  // 挡住时速度也要清零：只恢复位置的话，角速度还在，下一帧又会往前挪一点，挡住的位置会随帧率漂移。
  session.blocked = false;
  if (session.carrying >= 0 && session.h < buildingFootprint().roof && overBuilding(session.angle, session.r)) {
    session.blocked = true;
    if (overBuilding(prevAngle, prevR)) {
      session.h = buildingFootprint().roof;
    } else {
      session.angle = prevAngle; session.r = prevR;
    }
    session.w = 0; session.v = 0;
  }

  // 钢梁的摆动：吊钩的速度突然变化，钢梁因为惯性甩出去；它自己往吊钩正下方回（带阻尼的弹簧）。
  // 冲量 = 这一步吊钩速度的变化量 × 增益（不乘 dt：速度的变化量本身就是"这一步变了多少"，乘上 dt 会被摊薄到几乎为零）。
  if (session.carrying >= 0) {
    const s = session.sway;
    const kickX = ((session.w - prevW) * session.r + (session.v - prevV) * Math.cos(session.angle)) * CRANE_SWAY_GAIN;
    const kickZ = ((session.v - prevV) * Math.sin(session.angle)) * CRANE_SWAY_GAIN;
    s.vx += kickX;
    s.vz += kickZ;
    // 回复力和阻尼按时间积分
    s.vx += (-s.x * CRANE_SWAY - s.vx * CRANE_SWAY * 0.9) * dt;
    s.vz += (-s.z * CRANE_SWAY - s.vz * CRANE_SWAY * 0.9) * dt;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    const off = Math.hypot(s.x, s.z);
    if (off > 4) { s.x *= 4 / off; s.z *= 4 / off; }   // 摆幅封顶：不会甩得没边
  }

  const swaySpeed = Math.hypot(session.sway.vx, session.sway.vz);
  const hook = hookPos(session);

  if (session.phase === 'pickup') {
    // 空钩回到料场并降下去：吊起下一根
    const yard = polar(CRANE_PICKUP_ANGLE, CRANE_PICKUP_R);
    const near = Math.hypot(hook.x - yard.x, hook.z - yard.z) < CRANE_SNAP;
    if (near && session.h <= 6) {
      session.carrying = session.placed.length;
      session.phase = 'place';
      session.sway = { x: 0, z: 0, vx: 0, vz: 0 };
      events.picked = true;
    }
  } else if (session.phase === 'place') {
    const load = loadPos(session);
    // 碰撞：吊着钢梁、吊得低、又贴着已装好的梁。同一次接触只记一次，等离开再回来才算下一次。
    const touching = session.placed.some((i) => {
      const t = BEAM_TARGETS[i];
      const tp = polar(t.angle, t.r);
      return Math.abs(session.h - t.h) < CRANE_CLEAR && Math.hypot(load.x - tp.x, load.z - tp.z) < CRANE_BUMP + 3;
    });
    if (touching && !session._touching) {
      session.bumps++;
      session._touching = true;
      events.bumped = true;
    } else if (!touching) {
      session._touching = false;
    }

    // 放到下一个目标：钢梁对准目标、高度到位、摆动够小
    const t = BEAM_TARGETS[session.placed.length];
    const tp = polar(t.angle, t.r);
    const aligned = Math.hypot(load.x - tp.x, load.z - tp.z) < CRANE_SNAP;
    if (aligned && Math.abs(session.h - t.h) < 0.8 && swaySpeed < CRANE_SLOW) {
      session.placed.push(session.placed.length);
      session.carrying = -1;
      session.phase = 'pickup';
      session._touching = false;
      events.placed = true;
      if (session.placed.length >= CRANE_BEAMS) finish(session, events);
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

// 现在该做什么（给界面显示当前步骤用）：只读状态。
export function craneHint(session) {
  if (session.phase === 'done') return null;
  if (session.phase === 'pickup') {
    const yard = polar(CRANE_PICKUP_ANGLE, CRANE_PICKUP_R);
    const hook = hookPos(session);
    if (Math.hypot(hook.x - yard.x, hook.z - yard.z) >= CRANE_SNAP) return 'toYard';
    return session.h > 6 ? 'lowerAtYard' : 'waitPickup';
  }
  const t = BEAM_TARGETS[session.placed.length];
  const tp = polar(t.angle, t.r);
  const hook = hookPos(session);
  const load = loadPos(session);
  const dist = Math.hypot(load.x - tp.x, load.z - tp.z);
  const hookDist = Math.hypot(hook.x - tp.x, hook.z - tp.z);
  const swaySpeed = Math.hypot(session.sway.vx, session.sway.vz);
  // 还没对准：直接告诉玩家往哪边转、小车往里还是往外。
  // 只有当吊钩比目标低很多时（从地面吊上来），才提示先升高——原来只要低于"目标 + 2.5 米"就提示升高，
  // 玩家照着升到够高，实际早就可以降下去放了，提示却还在让他升，看起来像操作没反应。
  if (session.blocked) return 'blockedByBuilding';
  if (dist >= CRANE_SNAP) {
    // 吊钩已经到位、是钢梁还在晃：不用再转，升降照常；高度也到位了才提示等稳住。
    // 原来照旧提示"送到落点上方"，而读数写着"回转已对准、小车已对准"，两句互相矛盾。
    const dir = craneDirection(session);
    if (hookDist < CRANE_SNAP && !dir.slew && !dir.trolley) {
      if (Math.abs(session.h - t.h) >= 0.8) return session.h > t.h ? 'lowerWhileSwaying' : 'raiseAtTarget';
      return 'waitSteady';
    }
    if (session.h < t.h) return 'raiseFirst';
    return 'toTarget';
  }
  if (Math.abs(session.h - t.h) >= 0.8) return session.h > t.h ? 'lowerAtTarget' : 'raiseAtTarget';
  return swaySpeed >= CRANE_SLOW ? 'waitSteady' : 'waitPickup';
}

// 该往哪边操作才能靠近目标（给界面的读数用）：只读状态。
// 返回 { slew: 'left' | 'right' | null, trolley: 'in' | 'out' | null, dAngle, dR }：
// dAngle 是还差多少弧度（带符号，负数表示要往左转），dR 是小车还差多少米（正数表示要伸出）。
// slewLeft（A）让角度减小，slewRight（D）让角度增大；trolleyIn（S）让小车收回，trolleyOut（W）让小车伸出。
export function craneDirection(session) {
  // 全部放稳之后没有"下一个落点"了：面板在结束的那一帧还会刷新一次读数，
  // 不判断的话会去取第 6 个落点（不存在）并抛错，整局被错误面板冻住。
  if (session.phase === 'done') return { slew: null, trolley: null, dAngle: 0, dR: 0 };
  const target = session.phase === 'pickup'
    ? { angle: CRANE_PICKUP_ANGLE, r: CRANE_PICKUP_R }
    : { angle: BEAM_TARGETS[session.placed.length].angle, r: BEAM_TARGETS[session.placed.length].r };
  const dAngle = wrap(target.angle - session.angle);
  const dR = target.r - session.r;
  return {
    slew: dAngle < -0.03 ? 'left' : dAngle > 0.03 ? 'right' : null,
    trolley: dR < -0.6 ? 'in' : dR > 0.6 ? 'out' : null,
    dAngle,
    dR,
  };
}

function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// 给界面看的读数。
export function craneStatus(session) {
  const hook = hookPos(session);
  const load = loadPos(session);
  const t = session.phase === 'place' ? BEAM_TARGETS[session.placed.length] : null;
  return {
    placed: session.placed.length, total: CRANE_BEAMS, bumps: session.bumps,
    left: Math.max(0, CRANE_TIME_LIMIT - session.elapsed),
    phase: session.phase, carrying: session.carrying, result: session.result, blocked: !!session.blocked,
    angle: session.angle, r: session.r, h: session.h,
    sway: Math.hypot(session.sway.x, session.sway.z),
    swaySpeed: Math.hypot(session.sway.vx, session.sway.vz),
    // 当前目标：料场或下一个落点（平面坐标）
    target: t ? { ...polar(t.angle, t.r), h: t.h } : { ...polar(CRANE_PICKUP_ANGLE, CRANE_PICKUP_R), h: 6 },
    hook, load,
  };
}

// 结果换算成 E27 的选项键：全部放稳且没有碰撞 → A；有碰撞 → B；没放满 → C
export function craneResult(session) {
  if (session.placed.length < CRANE_BEAMS) return CRANE_RESULT.incomplete;
  return session.bumps > 0 ? CRANE_RESULT.bumped : CRANE_RESULT.clean;
}
