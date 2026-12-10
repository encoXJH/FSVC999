// src/game/attempts.js — 动手玩法的机会次数（纯函数，不碰 DOM、时钟、随机数）
// 每个动手玩法一局最多 HANDSON_ATTEMPTS 次机会：没通过（没拿到最好的结果）可以"再试一次"，从头开始；
// 机会用完按最后一次的结果结算。通过了（拿到最好的结果）不再重试。
// 这里只管"这是第几次、还能不能重来、按哪一次的结果结算"；各玩法的会话和画面由调用方重置。
import { HANDSON_ATTEMPTS } from './data/config.js';

// 开始一局：返回这一局的机会记录。bestKey 是这个玩法最好的结果键（各玩法都是 'A'）。
export function startAttempts(bestKey = 'A') {
  return { attempt: 1, bestKey, last: null };   // last：上一次的结果键（重来时面板上说明差在哪）
}

// 这一次结束了。记录结果，返回能不能再来一次（通过了或机会用完就不能）。
export function finishAttempt(run, resultKey) {
  run.last = resultKey;
  return canRetry(run, resultKey);
}

// 能不能再试一次：结束了、没通过、还有机会
export function canRetry(run, resultKey = run.last) {
  return !!run && resultKey != null && resultKey !== run.bestKey && run.attempt < HANDSON_ATTEMPTS;
}

// 重来一次：机会次数加一，返回"上一次的结果键"（给面板说明用）。没有机会重来时返回 null，状态不变。
export function nextAttempt(run) {
  if (!canRetry(run)) return null;
  const last = run.last;
  run.attempt += 1;
  run.last = null;
  return last;
}

// 读数：这是第几次、一共几次、这次之后还剩几次机会、还能不能重来。
// 没有机会记录时（调试接口直接触发的玩法）按"第 1 次、不能重来"返回，不抛错。
export function attemptStatus(run, resultKey = null) {
  if (!run) {
    return { attempt: 1, attempts: HANDSON_ATTEMPTS, left: 0, canRetry: false, passed: false, lastAttempt: true };
  }
  const finished = resultKey != null;
  return {
    attempt: run.attempt,
    attempts: HANDSON_ATTEMPTS,
    left: Math.max(0, HANDSON_ATTEMPTS - run.attempt),
    canRetry: finished && canRetry(run, resultKey),
    passed: finished && resultKey === run.bestKey,
    lastAttempt: run.attempt >= HANDSON_ATTEMPTS,
  };
}
