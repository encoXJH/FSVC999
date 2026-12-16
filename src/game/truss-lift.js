// src/game/truss-lift.js — 网架吊装的规则层（T24）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。界面每帧把按键状态和经过的秒数传进来，这里推进吊钩、
// 判定落位和碰撞，最后把结果换算成原来 E18 的三个选项键，结算完全沿用原事件。
//
// 平面坐标：x 向右、z 向前（都是米），吊钩在屋顶上方移动；y 是吊钩高度（升/降）。
// 6 段网架的落点从远到近排成一行。空钩回到料场、降下来就吊起下一段；吊着送到某个空着的落点、
// 速度够慢且降下来就算放稳。吊着构件经过已装好的段时，升到 TRUSS_CLEAR_HEIGHT 以上就不会碰。
import { advanceWorkClock } from './work-clock.js';
import {
  TRUSS_SEGMENTS, TRUSS_TIME_LIMIT, TRUSS_FIELD, TRUSS_YARD, TRUSS_SLOT_Z0, TRUSS_SLOT_GAP, TRUSS_START_HEIGHT,
  TRUSS_WIND, TRUSS_SWAY, TRUSS_SPEED, TRUSS_LIFT_SPEED, TRUSS_MAX_HEIGHT, TRUSS_CLEAR_HEIGHT,
  TRUSS_SNAP, TRUSS_SLOW, TRUSS_BUMP, TRUSS_RESULT, TRUSS_LAND_HEIGHT, TRUSS_ATTEMPTS,
} from './data/config.js';

export const slotOf = (index) => ({ x: 0, z: TRUSS_SLOT_Z0 + TRUSS_SLOT_GAP * index });

// 开始一次吊装。wind 是风力（0–1），由调用方按当天天气给出，这里不读随机数。
// attempt 是这是第几次机会（从 1 起），只用于界面标注。
export function startTrussLift(wind = 0.5, attempt = 1) {
  return {
    hook: { x: TRUSS_YARD.x, z: TRUSS_YARD.z, y: TRUSS_START_HEIGHT, vx: 0, vz: 0, vy: 0 },
    carrying: -1,         // 吊着第几段（-1 表示空钩）
    placed: [],           // 已放稳的落点序号
    bumps: 0,             // 碰撞次数
    touching: -1,         // 正在碰着第几段（-1 表示没碰）；同一次接触只记一次
    elapsed: 0,
    wind: Math.max(0, Math.min(1, wind)),
    phase: 'pickup',      // pickup（空钩去料场）→ place（送到空落点）→ done
    result: null,
    attempt: Math.max(1, Math.min(TRUSS_ATTEMPTS, Math.trunc(attempt) || 1)),
  };
}

// 规定时间内做完了没有：6 段全部放稳（有没有碰撞不影响）
export function trussCompleted(session) {
  return !!session && session.placed.length >= TRUSS_SEGMENTS;
}

// 机会次数：这一次结束后还能不能重来（纯判定，不改状态）。
// 限时内 6 段都放稳了，或者机会已用完，就不能再来；只有超时没放满才可以再试一次。
export function trussCanRetry(session) {
  if (!session || session.phase !== 'done') return false;
  return !trussCompleted(session) && session.attempt < TRUSS_ATTEMPTS;
}

const axis = (keys, positive, negative) => (keys?.[positive] ? 1 : 0) - (keys?.[negative] ? 1 : 0);

// 推进一步。keys 是按键状态 { left, right, up, down, lift, lower }，dt 是经过的秒数（调用方限制在 0.1 以内）。
// 返回这一步发生的事：{ picked, placed, bumped, finished }。
export function stepTrussLift(session, keys, dt) {
  const events = { picked: false, placed: false, bumped: false, finished: false };
  if (session.phase === 'done' || !(dt > 0)) return events;
  dt = advanceWorkClock(session, dt, TRUSS_TIME_LIMIT);
  const h = session.hook;

  // 加速度 = (目标速度 − 当前速度) × 阻尼：稳态速度正好是设定速度，松手后按指数衰减，
  // 滑行距离 = 速度 / 阻尼（约 3 米），所以要提前松手才能停稳。
  // 吊钩落地时不能主动平移：贴着屋面拖构件会穿过已装好的段。要走先升起来。
  // 已经在滑行的（松手后的惯性）照常减速停下，所以"落地后停稳"仍然算放稳。
  const grounded = h.y <= TRUSS_LAND_HEIGHT;
  const drive = grounded ? 0 : 1;
  const ax = (axis(keys, 'right', 'left') * TRUSS_SPEED * drive - h.vx) * TRUSS_SWAY;
  const az = (axis(keys, 'down', 'up') * TRUSS_SPEED * drive - h.vz) * TRUSS_SWAY;
  // 风：按固定周期左右推（不用随机数，同一局可复现）
  const gust = Math.sin(session.elapsed * 1.3) * TRUSS_WIND * session.wind;
  h.vx += (ax + gust) * dt;
  h.vz += az * dt;
  h.x += h.vx * dt;
  h.z += h.vz * dt;
  h.vy = axis(keys, 'lift', 'lower') * TRUSS_LIFT_SPEED;
  h.y = Math.max(0, Math.min(TRUSS_MAX_HEIGHT, h.y + h.vy * dt));
  // 场地边界：撞墙反弹
  if (Math.abs(h.x) > TRUSS_FIELD.x) { h.x = Math.sign(h.x) * TRUSS_FIELD.x; h.vx = -h.vx * 0.3; }
  if (Math.abs(h.z) > TRUSS_FIELD.z) { h.z = Math.sign(h.z) * TRUSS_FIELD.z; h.vz = -h.vz * 0.3; }

  const speed = Math.hypot(h.vx, h.vz);
  const settled = speed < TRUSS_SLOW && h.y < TRUSS_LAND_HEIGHT;

  if (session.phase === 'pickup') {
    // 空钩回到料场并降下来：吊起下一段
    if (settled && Math.hypot(h.x - TRUSS_YARD.x, h.z - TRUSS_YARD.z) < TRUSS_SNAP) {
      session.carrying = session.placed.length;
      session.phase = 'place';
      events.picked = true;
    }
  } else if (session.phase === 'place') {
    // 碰撞：吊着构件、吊得低、离已装好的段太近。
    // 距离按构件前后中心线算（TRUSS_BUMP = 1.5 米，构件前后各 0.75 米，中心线相距 1.5 米时两条边正好贴上）。
    // 不看左右：构件和已装好的段一样宽（40 米），场地比它窄，吊钩在左右任何位置都会和已装好的段重叠。
    // 碰到时把吊钩推回到正好贴上的位置（而不是只推 0.6 米），画面上不会穿进去；
    // 同一次接触只记 1 次，要等吊钩离开判定范围再回来才算下一次。
    const hit = session.placed.find((i) => Math.abs(h.z - slotOf(i).z) < TRUSS_BUMP);
    if (hit !== undefined && h.y < TRUSS_CLEAR_HEIGHT) {
      if (session.touching !== hit) {
        session.bumps++;
        events.bumped = true;
        session.touching = hit;
      }
      const away = Math.sign(h.z - slotOf(hit).z) || 1;
      h.vz = -h.vz * 0.4;
      h.z = slotOf(hit).z + away * TRUSS_BUMP;
    } else {
      session.touching = -1;
    }
    // 放到最近的那个空落点：停稳且降下来
    const target = slotOf(session.placed.length);
    if (settled && Math.hypot(h.x - target.x, h.z - target.z) < TRUSS_SNAP) {
      session.placed.push(session.placed.length);
      session.carrying = -1;
      session.phase = 'pickup';
      session.touching = -1;   // 放稳后清零：下一次吊着构件再碰到同一段要重新记一次
      events.placed = true;
      if (session.placed.length >= TRUSS_SEGMENTS) finish(session, events);
    }
  }

  if (session.phase !== 'done' && session.elapsed >= TRUSS_TIME_LIMIT) finish(session, events);
  return events;
}

function finish(session, events) {
  session.phase = 'done';
  session.result = trussResult(session);
  events.finished = true;
}

// 现在该做什么（给界面显示当前步骤用）：只读状态，不改任何东西。
// 返回步骤的键，界面从 data/truss-lift-text.js 取对应句子。
export function trussHint(session) {
  if (session.phase === 'done') return null;
  const h = session.hook;
  const low = h.y < TRUSS_LAND_HEIGHT;   // 落地后不能主动平移，要走先升起来
  if (session.phase === 'pickup') {
    if (Math.hypot(h.x - TRUSS_YARD.x, h.z - TRUSS_YARD.z) >= TRUSS_SNAP) return low ? 'liftToYard' : 'toYard';
    return low ? 'waitStop' : 'lowerAtYard';
  }
  const target = slotOf(session.placed.length);
  if (Math.hypot(h.x - target.x, h.z - target.z) >= TRUSS_SNAP) {
    // 吊着构件、吊得低、又贴着已装好的段：先升起来再过（判定与 stepTrussLift 一致，不看左右）
    const near = session.placed.find((i) => Math.abs(h.z - slotOf(i).z) < TRUSS_BUMP);
    if (near !== undefined && h.y < TRUSS_CLEAR_HEIGHT) return 'liftOver';
    return low ? 'liftToSlot' : 'toSlot';
  }
  if (!low) return 'lowerAtSlot';
  return 'waitStop';
}

// 对准读数（给界面显示用）：只读状态，不改任何东西。
// 玩家最需要知道的是"离目标还有多远、偏在哪边、风往哪吹"——没有这些数，吊钩自己漂的时候会觉得是操作不灵。
// dx/dz 是从吊钩指向目标的偏移（规则层 x 向右、z 向前）；dist 是水平距离；inRange 表示已在放稳/吊起的范围内。
export function trussAim(session) {
  const h = session.hook;
  const target = session.phase === 'pickup' ? TRUSS_YARD : slotOf(session.placed.length);
  const dx = target.x - h.x, dz = target.z - h.z;
  // 此刻的风摆加速度（和 stepTrussLift 里的公式一致）
  const gust = Math.sin(session.elapsed * 1.3) * TRUSS_WIND * session.wind;
  return {
    dx, dz, dist: Math.hypot(dx, dz), inRange: Math.hypot(dx, dz) < TRUSS_SNAP,
    gust, wind: session.wind, speed: Math.hypot(h.vx, h.vz),
  };
}

// 结果换算成原来 E18 的选项键：
//   全部放稳且没有碰撞 → 整体提升（A）；全部放稳但有碰撞 → 分块吊装（C）；没放满 → 高空散装（B）
export function trussResult(session) {
  if (session.placed.length < TRUSS_SEGMENTS) return TRUSS_RESULT.incomplete;
  return session.bumps > 0 ? TRUSS_RESULT.bumped : TRUSS_RESULT.clean;
}

// 给界面看的进度。
export function trussStatus(session) {
  return {
    placed: session.placed.length,
    total: TRUSS_SEGMENTS,
    bumps: session.bumps,
    left: Math.max(0, TRUSS_TIME_LIMIT - session.elapsed),
    phase: session.phase,
    carrying: session.carrying,
    result: session.result,
    attempt: session.attempt,                 // 这是第几次机会（从 1 起）
    attempts: TRUSS_ATTEMPTS,                 // 一共几次机会
    retriesLeft: Math.max(0, TRUSS_ATTEMPTS - session.attempt),   // 这次之后还剩几次机会
    canRetry: trussCanRetry(session),
  };
}
