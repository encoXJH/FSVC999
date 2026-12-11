// src/game/attempts.js — 动手玩法的机会次数（纯函数，不碰 DOM、时钟、随机数）
// 用户定的规则：游戏已经完成就不需要"再试一次"；只有在规定时间内没完成才有这个选项。
// 每个动手玩法一局最多 HANDSON_ATTEMPTS 次机会；机会用完按最后一次的结果结算。
// "完成"指限时内把任务做完（各玩法的规则层给出 completed），和结算成哪一档无关：
// 全部做完但有碰撞、有溢出、只找到一部分，照样算完成，不再重试。
// 这里只管"这是第几次、还能不能重来、按哪一次的结果结算"；各玩法的会话和画面由调用方重置。
import { HANDSON_ATTEMPTS } from './data/config.js';

// 开始一局：返回这一局的机会记录。
export function startAttempts() {
  return { attempt: 1, completed: null, last: null };   // last：上一次的结果键（重来时面板上说明差在哪）
}

// 这一次结束了。resultKey 是结算用的结果键；completed 表示是不是在限时内把任务做完了。
// 返回能不能再来一次（做完了或机会用完就不能）。
export function finishAttempt(run, resultKey, completed = true) {
  if (!run) return false;
  run.last = resultKey;
  run.completed = completed;
  return canRetry(run);
}

// 能不能再试一次：这一次已经结束、限时内没做完、还有机会
export function canRetry(run) {
  return !!run && run.completed === false && run.attempt < HANDSON_ATTEMPTS;
}

// 重来一次：机会次数加一，返回"上一次的结果键"（给面板说明用）。没有机会重来时返回 null，状态不变。
export function nextAttempt(run) {
  if (!canRetry(run)) return null;
  const last = run.last;
  run.attempt += 1;
  run.last = null;
  run.completed = null;
  return last;
}

// 读数：这是第几次、一共几次、这次之后还剩几次机会、还能不能重来、这一次做完了没有。
// 没有机会记录时（调试接口直接触发的玩法）按"第 1 次、不能重来"返回，不抛错。
export function attemptStatus(run) {
  if (!run) {
    return { attempt: 1, attempts: HANDSON_ATTEMPTS, left: 0, canRetry: false, completed: false, lastAttempt: true };
  }
  return {
    attempt: run.attempt,
    attempts: HANDSON_ATTEMPTS,
    left: Math.max(0, HANDSON_ATTEMPTS - run.attempt),
    canRetry: canRetry(run),
    completed: run.completed === true,
    lastAttempt: run.attempt >= HANDSON_ATTEMPTS,
  };
}
