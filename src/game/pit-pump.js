// src/game/pit-pump.js — 基坑抽水的规则层
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
// 梅雨天基坑里积了水。雨还在下，每处积水都在慢慢回升；玩家左右移动抽水管、按住空格抽水：
// 正下方的水位降得最快，两侧按距离衰减。限时内把所有积水都抽到安全线以下就是抽排成功。
// "雨势"用带固定周期的确定性函数给出（不用随机数）：一阵大一阵小，同一局可复现。
// 结果换算成原来 E07 的三个选项键，结算完全沿用原事件。
import { advanceWorkClock } from './work-clock.js';
import {
  PUMP_TIME_LIMIT, PUMP_FIELD, PUMP_PIPE_SPEED, PUMP_PIPE_DAMP, PUMP_RATE, PUMP_RADIUS, PUMP_RAIN_RATE,
  PUMP_SAFE_LEVEL, PUMP_START_LEVEL, PUMP_SPOTS, PUMP_RESULT, PUMP_PARTIAL,
} from './data/config.js';

const SPAN = (PUMP_FIELD.x * 2) / PUMP_SPOTS;

// 开始一次抽水。rain 是雨势倍率（0–2），由调用方按当天天气给出。
export function startPitPump(rain = 1) {
  return {
    x: 0,                                    // 抽水管的水平位置（米，范围 -PUMP_FIELD.x .. PUMP_FIELD.x）
    vx: 0,                                   // 抽水管的水平速度（米/秒）：有加减速，松手后会滑行一小段
    levels: new Array(PUMP_SPOTS).fill(PUMP_START_LEVEL),   // 每处积水的水位（0..1）
    pumping: false,                          // 这一帧是否在抽水
    elapsed: 0,
    rain: Math.max(0, Math.min(2, rain)),
    phase: 'pump',                           // pump（抽水中）→ done
    result: null,
  };
}

// 第 index 处积水的中心位置（米）
export function spotCenter(index) {
  return -PUMP_FIELD.x + SPAN * (index + 0.5);
}

// 此刻的雨势倍率：一阵大一阵小，周期固定（确定性，不用随机数）
export function rainNow(session) {
  return session.rain * (0.6 + 0.4 * Math.sin(session.elapsed * 0.7));
}

const axis = (keys, positive, negative) => (keys?.[positive] ? 1 : 0) - (keys?.[negative] ? 1 : 0);

// 推进一步。keys 是按键状态 { left, right, pour }（pour = 按住出料 / 抽水，和混凝土浇筑共用键位），dt 是经过的秒数（调用方限制在 0.1 以内）。
// 返回这一步发生的事：{ finished, cleared, allSafe }。
//   cleared：某一处积水刚好降到安全线以下；allSafe：最后一处也降到了安全线以下（全部抽完）
export function stepPitPump(session, keys, dt) {
  const events = { finished: false, cleared: false, allSafe: false };
  if (session.phase === 'done' || !(dt > 0)) return events;
  dt = advanceWorkClock(session, dt, PUMP_TIME_LIMIT);

  // 抽水管左右移动：有加减速（做法和布料杆一样），松手后滑行一小段才停，不会超出基坑
  session.vx += (axis(keys, 'right', 'left') * PUMP_PIPE_SPEED - session.vx) * PUMP_PIPE_DAMP * dt;
  session.x += session.vx * dt;
  if (Math.abs(session.x) > PUMP_FIELD.x) { session.x = Math.sign(session.x) * PUMP_FIELD.x; session.vx = 0; }
  session.pumping = !!keys?.pour;   // 和混凝土浇筑共用"按住出料（抽水）"这个键位
  const wasSafe = session.levels.map((l) => l <= PUMP_SAFE_LEVEL);

  // 每处积水：下雨回升；抽水时按离抽水管的距离衰减下降（已经抽干的不会再低）
  const gain = PUMP_RAIN_RATE * rainNow(session) * dt;
  for (let i = 0; i < PUMP_SPOTS; i++) {
    let level = session.levels[i] + gain;
    if (session.pumping) {
      const dist = Math.abs(session.x - spotCenter(i));
      if (dist < PUMP_RADIUS) level -= PUMP_RATE * (1 - dist / PUMP_RADIUS) * dt;
    }
    session.levels[i] = Math.max(0, Math.min(1, level));
  }

  // 刚降到安全线以下的处数（界面据此给提示音和标记）
  const nowSafe = session.levels.map((l) => l <= PUMP_SAFE_LEVEL);
  events.cleared = nowSafe.some((safe, i) => safe && !wasSafe[i]);

  // 结束：所有积水都抽到安全线以下；或者限时到了
  if (nowSafe.every(Boolean)) {
    events.allSafe = wasSafe.some((safe) => !safe);
    finish(session, events);
  } else if (session.elapsed >= PUMP_TIME_LIMIT) finish(session, events);
  return events;
}

function finish(session, events) {
  session.phase = 'done';
  session.result = pumpResult(session);
  session.pumping = false;
  events.finished = true;
}

// 规定时间内做完了没有：所有积水都抽到了安全线以下
export function pumpCompleted(session) {
  return !!session && safeCount(session) >= PUMP_SPOTS;
}

// 已抽到安全线以下的处数
export function safeCount(session) {
  return session.levels.filter((l) => l <= PUMP_SAFE_LEVEL).length;
}

// 现在该做什么（给界面显示当前步骤用）：只读状态。
export function pumpHint(session) {
  if (session.phase === 'done') return null;
  // 最深的那处积水在哪里
  let worst = 0;
  for (let i = 1; i < PUMP_SPOTS; i++) if (session.levels[i] > session.levels[worst]) worst = i;
  const target = spotCenter(worst);
  const dx = target - session.x;
  if (Math.abs(dx) > PUMP_RADIUS * 0.6) return dx > 0 ? 'goRight' : 'goLeft';
  if (session.pumping) return 'keepPumping';
  return 'pumpHere';
}

// 给界面看的读数。
export function pumpStatus(session) {
  return {
    safe: safeCount(session), total: PUMP_SPOTS,
    left: Math.max(0, PUMP_TIME_LIMIT - session.elapsed),
    phase: session.phase, result: session.result,
    rain: +rainNow(session).toFixed(2),
    levels: session.levels.map((l) => +l.toFixed(3)),
  };
}

// 结果换算成 E07 的选项键：
//   限时内全部抽到安全线以下 → 抽排加固（A）；
//   抽到 PUMP_PARTIAL（一半）及以上 → 停工等雨停（B）；
//   更少 → 边抽边干（C，风险最大）。
export function pumpResult(session) {
  const safe = safeCount(session);
  const all = safe === PUMP_SPOTS && session.phase === 'done' && session.elapsed < PUMP_TIME_LIMIT;
  if (all) return PUMP_RESULT.full;
  return safe >= Math.ceil(PUMP_SPOTS * PUMP_PARTIAL) ? PUMP_RESULT.partial : PUMP_RESULT.poor;
}
