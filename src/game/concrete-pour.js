// src/game/concrete-pour.js — 混凝土浇筑的规则层
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
// 一块楼板分成若干格，玩家左右移动布料杆、按住空格出料，把每一格浇到标定线：
//   浇不够（低于 POUR_MIN）：这一格不合格；
//   浇过头（高于 POUR_MAX）：混凝土溢出模板，这一格不合格，溢出的料也白白浪费。
// 混凝土有初凝时间：限时内没浇完，剩下的格子作废。
// 结果换算成原来 E24 的三个选项键，结算完全沿用原事件（费用、记忆、台词都不变）。
import { advanceWorkClock } from './work-clock.js';
import {
  POUR_CELLS, POUR_TIME_LIMIT, POUR_COLD_SECONDS, POUR_FIELD, POUR_CART_SPEED, POUR_CART_DAMP, POUR_SPREAD_NEAR, POUR_FILL_RATE,
  POUR_MIN, POUR_MAX, POUR_MAX_FILL, POUR_SETTLE_SECONDS, POUR_RESULT, POUR_PARTIAL_CELLS,
} from './data/config.js';

const CELL_WIDTH = (POUR_FIELD.x * 2) / POUR_CELLS;

// 开始一次浇筑。cold 表示是否处在寒潮（混凝土凝固得快，留给玩家的时间短）。
export function startConcretePour(cold = false) {
  return {
    x: 0,                                    // 布料杆的水平位置（米，范围 -POUR_FIELD.x .. POUR_FIELD.x）
    vx: 0,                                   // 布料杆的水平速度（米/秒）：有加减速，松手后会滑行一小段
    cells: new Array(POUR_CELLS).fill(0),    // 每一格已浇的高度：0 = 空，POUR_MIN = 合格下限，POUR_MAX = 合格上限
    pouring: false,                          // 这一帧是否在出料
    elapsed: 0,
    cold: !!cold,
    spilled: 0,                              // 累计溢出的量
    phase: 'pour',                           // pour（浇筑中）→ done
    result: null,
  };
}

// 第 index 格的水平范围（米）。格子从左到右等宽排列。
export function cellSpan(index) {
  const left = -POUR_FIELD.x + CELL_WIDTH * index;
  return { left, right: left + CELL_WIDTH, center: left + CELL_WIDTH / 2 };
}

// 布料杆正下方是哪一格；不在楼板上时返回 -1
export function cellAt(x) {
  if (Math.abs(x) > POUR_FIELD.x) return -1;
  return Math.min(POUR_CELLS - 1, Math.max(0, Math.floor((x + POUR_FIELD.x) / CELL_WIDTH)));
}

// 出料时料怎么分给各格：返回 [[格的序号, 这一步分到的比例], ...]，比例之和为 1。不在楼板上时返回 []。
// 出料口对着格子中间时全部进这一格；越靠近格线，分给旁边那一格的越多，正好在格线上时两格对半。
// 最边上那一格外侧没有格子，摊不出去的部分留在本格。
export function pourShares(x) {
  const index = cellAt(x);
  if (index < 0) return [];
  const span = cellSpan(index);
  const edge = Math.min(x - span.left, span.right - x) / CELL_WIDTH;   // 离最近那条格线的距离（0..0.5）
  const side = x - span.left < CELL_WIDTH / 2 ? -1 : 1;                 // 往左边（-1）还是右边（1）的格摊
  const neighbour = index + side;
  const outer = neighbour < 0 || neighbour >= POUR_CELLS;
  // 摊料的范围：出料口离最近的格线不到 POUR_SPREAD_NEAR 时才开始往旁边摊，越靠近格线摊得越多，在格线上时两格对半。
  // 格子中间的大部分范围是全部进本格的——这样"对着格子中间浇"明确有效，只有压着格线浇才会两格各涨一半。
  const near = POUR_SPREAD_NEAR * CELL_WIDTH;
  const out = outer || edge * CELL_WIDTH >= near ? 0 : 0.5 * (1 - edge * CELL_WIDTH / near);
  return [[index, 1 - out], ...(out > 0 ? [[neighbour, out]] : [])];
}

const axis = (keys, positive, negative) => (keys?.[positive] ? 1 : 0) - (keys?.[negative] ? 1 : 0);

// 推进一步。keys 是按键状态 { left, right, pour }，dt 是经过的秒数（调用方限制在 0.1 以内）。
// 返回这一步发生的事：{ spilled, finished, filled, overflowed }。
//   filled：这一步有某一格刚好浇到合格（从不合格变成合格）
//   overflowed：这一步有某一格刚好溢出（从合格或不合格变成超过上限）
export function stepConcretePour(session, keys, dt) {
  const events = { spilled: false, finished: false, filled: false, overflowed: false };
  if (session.phase === 'done' || !(dt > 0)) return events;
  dt = advanceWorkClock(session, dt, session.cold ? POUR_COLD_SECONDS : POUR_TIME_LIMIT);

  // 布料杆左右移动：有加减速（和吊钩同一个做法）。加速度 = (目标速度 − 当前速度) × 阻尼，
  // 按住时很快提到全速，松手后滑行一小段才停——布料机是带轮子的机械，不能像滑块一样说停就停。
  const wasOk = session.cells.map(cellOk);
  session.vx += (axis(keys, 'right', 'left') * POUR_CART_SPEED - session.vx) * POUR_CART_DAMP * dt;
  session.x += session.vx * dt;
  if (Math.abs(session.x) > POUR_FIELD.x) {   // 到了两端：停下
    session.x = Math.sign(session.x) * POUR_FIELD.x;
    session.vx = 0;
  }

  // 出料：按住空格时出料。混凝土会往两边摊开：正下方那一格拿大头，出料口越靠近格线，分给旁边那一格的越多。
  // 高出合格上限的部分都算溢出。
  session.pouring = !!keys?.pour;
  if (session.pouring) {
    for (const [i, share] of pourShares(session.x)) {
      const before = session.cells[i];
      const after = Math.min(POUR_MAX_FILL, before + POUR_FILL_RATE * share * dt);
      session.cells[i] = after;
      if (after > POUR_MAX) {
        const over = after - Math.max(before, POUR_MAX);
        if (over > 0) { session.spilled += over; events.spilled = true; }
      }
    }
  }
  // 刚发生的变化：哪一格刚浇够、哪一格刚溢出（界面据此给提示音）
  for (let i = 0; i < POUR_CELLS; i++) {
    const nowOk = cellOk(session.cells[i]);
    if (nowOk && !wasOk[i]) events.filled = true;
    if (!nowOk && session.cells[i] > POUR_MAX && wasOk[i]) events.overflowed = true;
  }

  // 结束：所有格子都浇到下限后，停手片刻自动收面；或者限时到了（混凝土初凝，剩下的格子作废）
  if (session.cells.every((c) => c >= POUR_MIN)) {
    if (session.pouring) session._settle = 0;
    else session._settle = (session._settle || 0) + dt;
    if (session._settle >= POUR_SETTLE_SECONDS) finish(session, events);
  } else {
    session._settle = 0;
  }
  if (session.phase !== 'done' && session.elapsed >= (session.cold ? POUR_COLD_SECONDS : POUR_TIME_LIMIT)) finish(session, events);
  return events;
}

function finish(session, events) {
  session.phase = 'done';
  session.result = pourResult(session);
  session.pouring = false;
  events.finished = true;
}

// 规定时间内做完了没有：每一格都浇到了下限（有没有溢出不影响）
export function pourCompleted(session) {
  return !!session && session.cells.length > 0 && session.cells.every((c) => c >= POUR_MIN);
}

// 这一格是否合格：浇到下限和上限之间（含两端）
export function cellOk(fill) {
  return fill >= POUR_MIN && fill <= POUR_MAX;
}

// 现在该做什么（给界面显示当前步骤用）：只读状态。
export function pourHint(session) {
  if (session.phase === 'done') return null;
  const index = cellAt(session.x);
  if (index < 0) return 'moveToSlab';
  const fill = session.cells[index];
  if (fill > POUR_MAX) return 'overfilled';
  if (fill >= POUR_MIN) return 'cellDone';
  if (session.pouring) return 'keepPouring';
  return 'pourHere';
}

// 给界面看的读数。
export function pourStatus(session) {
  const good = session.cells.filter(cellOk).length;
  const over = session.cells.filter((c) => c > POUR_MAX).length;
  return {
    good, total: POUR_CELLS, over,
    left: Math.max(0, (session.cold ? POUR_COLD_SECONDS : POUR_TIME_LIMIT) - session.elapsed),
    phase: session.phase, result: session.result,
    spilled: +session.spilled.toFixed(3),
    cell: cellAt(session.x), fill: cellAt(session.x) >= 0 ? session.cells[cellAt(session.x)] : 0,
  };
}

// 结果换算成 E24 的选项键：
//   全部格子合格且没有溢出 → 保温养护（A）；
//   合格 POUR_PARTIAL_CELLS 格及以上（但有不合格的格子，或者有溢出）→ 寒潮期间停止浇筑（B）；
//   合格不到 POUR_PARTIAL_CELLS 格 → 照常浇筑（C，最差）。
export function pourResult(session) {
  const good = session.cells.filter(cellOk).length;
  if (good === POUR_CELLS && session.spilled <= 0) return POUR_RESULT.clean;
  return good >= POUR_PARTIAL_CELLS ? POUR_RESULT.partial : POUR_RESULT.poor;
}
