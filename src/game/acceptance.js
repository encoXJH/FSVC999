// src/game/acceptance.js — 竣工验收的门槛、整改与复核（03-DATA §9、04-STORY E26；T22）
// 纯函数：不碰 DOM、时钟或 Math.random。验收卡住后由每日推进自动复核，玩家要靠自己的选择把门槛补回来。
//
// 验收是一次性事件，卡住时只记"下次复核日"和原因；之后每次复核要么通过，要么再整改一轮。
// 验收不合格有两种：
//   信任 < ACCEPT_TRUST_MIN —— 建设方不签字。只能靠事件把信任拉回来（见 data/events.js 的 E26R）。
//   质量 < ACCEPT_QUALITY_MIN —— 实体返工。每轮整改把各工程包已记录的质量提高 ACCEPT_REWORK_QUALITY 点，
//     扣 ACCEPT_REWORK_COST 万；质量达到 ACCEPT_QUALITY_PASS 才算合格。
// 整改不改动 doneDay（验收事件不会重复触发），也不改展示质量的算法。
import { restoreRng } from './state.js';
import { changeAffinity } from './npc.js';
import { EVENTS } from './data/events.js';
import { ACCEPT_TRUST_MIN, ACCEPT_QUALITY_MIN, ACCEPT_QUALITY_PASS, ACCEPT_REWORK_QUALITY, ACCEPT_REWORK_COST, ACCEPT_RECHECK_DAYS, REMEDY_REWORK_TRUST, REMEDY_PUSHBACK_TRUST, REMEDY_EXPLAIN_TRUST } from './data/config.js';

function say(state, speaker, text) {
  state.npcLines ||= [];
  state.npcLines.push({ speaker, text });
}

function hold(state, reasons, waitDays) {
  state.flags.E26_passed = false;
  state.flags.E26_hold = { reasons, since: state.day };
  state.flags.E26_passDay = state.day + waitDays;
}

// 质量整改：各工程包已记录的质量提高 ACCEPT_REWORK_QUALITY 点（不超过 100）。
function rework(state) {
  for (const pkg of Object.values(state.packages)) {
    if (pkg.doneDay == null || !pkg.wuDone) continue;
    const before = pkg.qSum / pkg.wuDone;
    const after = Math.min(100, before + ACCEPT_REWORK_QUALITY);
    pkg.qSum = after * pkg.wuDone;
  }
  state.cash -= ACCEPT_REWORK_COST;
  state.spent.event += ACCEPT_REWORK_COST;
}

// 受贿曝光：四项后果与抽检时的判定逐项一致（通知、信任 −30、资金 −500、两位工友好感 −30）。
function exposeBribe(state, chance) {
  if (!state.flags.bribe_taken || state.flags.bribe_exposed) return false;
  const rng = restoreRng(state);
  const exposed = rng.chance(chance);
  state.rng = rng.state;
  if (!exposed) return false;
  state.flags.bribe_exposed = true;
  say(state, 'zheng', EVENTS.E06.expose.text);
  state.metrics.trust = Math.max(0, state.metrics.trust - 30);
  state.cash -= 500;
  state.spent.event += 500;
  changeAffinity(state, 'li', -30);
  changeAffinity(state, 'zheng', -30);
  return true;
}

// 提交验收。selfCheckDays 是"先自查一周"的停工天数；chance 是受贿曝光概率。
// 返回 { passed, waitDays, reasons, reworked, exposed }。曝光只在这里做一次判定。
export function submitAcceptance(state, selfCheckDays = 0, chance = 0.5) {
  const exposed = exposeBribe(state, chance);
  const reasons = [];
  if (state.metrics.trust < ACCEPT_TRUST_MIN) reasons.push('trust');
  if (state.metrics.quality < ACCEPT_QUALITY_MIN) reasons.push('quality');
  const reworked = reasons.includes('quality');
  if (reworked) rework(state);
  const waitDays = selfCheckDays + (reasons.length ? ACCEPT_RECHECK_DAYS : 0);
  if (!reasons.length) {
    state.flags.E26_passed = selfCheckDays === 0;
    state.flags.E26_hold = null;
    state.flags.E26_passDay = state.day + selfCheckDays;
  } else {
    hold(state, reasons, waitDays);
    // 第一次不通过就让玩家在 E26R 里选择怎么补回信任，不等到复核日
    if (reasons.includes('trust')) state.flags._acceptanceNeedsDecision = true;
  }
  return { passed: !reasons.length, waitDays, reasons, reworked, exposed };
}

// 复核日到达时由每日推进调用。没到复核日返回 null；
// 返回 { passed, reasons, reworked } 表示这一轮复核的结果。
// 信任未达标时建设方不签字，也不会自动回心转意：每轮复核都给玩家一次 E26R 的选择，
// 信任只能靠玩家自己的决定补回来。
export function acceptanceTick(state) {
  const flags = state.flags;
  if (flags.E26_passed || !flags.E26_hold || flags.E26_passDay == null || state.day < flags.E26_passDay) return null;
  const reasons = [];
  if (state.metrics.trust < ACCEPT_TRUST_MIN) reasons.push('trust');
  if (state.metrics.quality < ACCEPT_QUALITY_PASS) reasons.push('quality');
  if (!reasons.length) {
    flags.E26_passed = true;
    flags.E26_hold = null;
    return { passed: true, reasons };
  }
  let reworked = false;
  if (reasons.includes('quality')) { rework(state); reworked = true; }
  if (reasons.includes('trust')) flags._acceptanceNeedsDecision = true;   // 每日推进据此入队 E26R
  flags.E26_hold = { reasons, since: state.day };
  flags.E26_passDay = state.day + ACCEPT_RECHECK_DAYS;
  return { passed: false, reasons, reworked };
}

// 验收整改通知（E26R）的选择结算。连续逐项返工才补信任：
//   返工：信任 +REMEDY_REWORK_TRUST[连续次数]，连续次数 +1
//   推诿：信任 +REMEDY_PUSHBACK_TRUST，连续次数清零
//   只说明：信任不变，连续次数不变
// 返回 { trust, streak }。由 events.js 在玩家选定后调用。
export function settleRemedy(state, key) {
  const streak = state.flags._remedyStreak || 0;
  let trust = 0;
  if (key === 'A') {
    trust = REMEDY_REWORK_TRUST[Math.min(streak, REMEDY_REWORK_TRUST.length - 1)];
    state.flags._remedyStreak = streak + 1;
  } else if (key === 'B') {
    trust = REMEDY_PUSHBACK_TRUST;
    state.flags._remedyStreak = 0;
  } else {
    trust = REMEDY_EXPLAIN_TRUST;
  }
  state.metrics.trust = Math.max(0, Math.min(100, state.metrics.trust + trust));
  return { trust, streak: state.flags._remedyStreak || 0 };
}

// 给界面和测试看的状态：验收是卡在哪一项上。
export function acceptanceHold(state) {
  return state.flags.E26_hold || null;
}
