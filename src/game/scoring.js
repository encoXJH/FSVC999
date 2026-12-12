// src/game/scoring.js — 计分、评级、结局判定
// 03-DATA §10、01-GDD §16
import { SCORE, DEADLINE, SEMESTER_DAY, HARD_CAP, FAIL_MAJOR, FAIL_CASH_DAYS, EARLY_BONUS_PER_DAY, EARLY_BONUS_MAX, LATE_PENALTY_PER_DAY, LATE_PENALTY_MAX, FINAL_RATE } from './data/config.js';
import { ACHIEVEMENTS } from './data/achievements.js';
import { evalCond } from './cond.js';
import { debtOutcome } from './finance.js';

// 计分（满分 1000）
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function computeScore(state) {
  const finishDay = state.milestones.M4.day || state.day;
  // 工期 300
  let duration;
  if (finishDay <= SCORE.durationEarly) duration = SCORE.durationMax;
  else if (finishDay <= SCORE.durationLate) duration = SCORE.durationMax - (finishDay - SCORE.durationEarly) * 100 / 149;
  else if (finishDay <= SCORE.durationHard) duration = 200 - (finishDay - SCORE.durationLate);
  else duration = 0;

  // 质量 250
  let quality = SCORE.qualityMax * Math.max(0, Math.min(1, (state.metrics.quality - SCORE.qualityBase) / SCORE.qualityRange));
  if (state.flags.bribe_exposed) quality += SCORE.bribePenalty;
  quality = Math.max(0, quality);

  // 安全 200：没有重伤和重大事故、轻伤不超过 lightFree 次就满分
  const light = Math.max(0, state.accidents.light - (state.accidents.severe + state.accidents.major > 0 ? 0 : SCORE.lightFree));
  const safety = Math.max(0, SCORE.safetyMax + SCORE.light * light + SCORE.severe * state.accidents.severe + SCORE.major * state.accidents.major);

  // 成本 150
  const totalIncome = state.received + (state.otherIncome || 0);
  const totalSpent = Object.values(state.spent).reduce((a, b) => a + b, 0);
  const profit = state.contract > 0 ? (totalIncome - totalSpent) / state.contract : 0;
  let cost;
  if (profit >= SCORE.profitHigh) cost = SCORE.costMax;
  else if (profit <= SCORE.profitLow) cost = 0;
  else cost = SCORE.costMax * (profit - SCORE.profitLow) / (SCORE.profitHigh - SCORE.profitLow);

  // 人心 100
  const avgMorale = state.acc.days > 0 ? state.acc.moraleSum / state.acc.days : 70;
  const avgAff = Object.values(state.npcs).reduce((a, n) => a + n.aff, 0) / 6;
  const heart = SCORE.heartMax * (SCORE.moraleW * clamp01(avgMorale / SCORE.moraleFull) + SCORE.affW * clamp01(avgAff / SCORE.affFull));

  const total = Math.round(duration + quality + safety + cost + heart);
  return { duration: Math.round(duration), quality: Math.round(quality), safety: Math.round(safety), cost: Math.round(cost), heart: Math.round(heart), total, profit };
}

// 评级。分数越高评级越好；欠债太多时最多到 B（finance.js 的 capGrade）。
export function grade(score) {
  if (score >= SCORE.gradeS) return 'S';
  if (score >= SCORE.gradeA) return 'A';
  if (score >= SCORE.gradeB) return 'B';
  if (score >= SCORE.gradeC) return 'C';
  return 'D';
}

// 结局判定（按顺序匹配第一个满足的）
export function ending(state) {
  // 1. 失败
  if (state.phase === 'failed') {
    let cause = 'overday';
    if (state.flags._cashFailDays >= 30) cause = 'cash';
    else if (state.accidents.major >= FAIL_MAJOR) cause = 'accidents';
    else if (state.flags.E26_hold) cause = 'acceptance';
    return { id: 'fail', cause };
  }
  // 2. C：受贿曝光或重大事故
  if (state.flags.bribe_exposed) return { id: 'C', variant: 'bribe' };
  if (state.accidents.major > 0) return { id: 'C', variant: 'accident', accDay: state.accidents.log.find((l) => l.level === 'major')?.day };
  // 3. 负债经营：竣工结算后欠债太多（03-DATA §8）。排在受贿和事故之后（那两件事更严重），
  //    排在 S、A 之前：一边欠着大笔的债，一边拿到最好的评价，说不过去。
  if (debtOutcome(state.cash).level === 'heavy') return { id: 'B', variant: 'debt' };
  // 4. S：第 916 天前竣工，评分达到 S 线，无重大事故
  const finishDay = state.milestones.M4.day || state.day;
  const score = computeScore(state);
  if (finishDay < SEMESTER_DAY && score.total >= SCORE.gradeS && state.accidents.major === 0) return { id: 'S' };
  // 5. A：第 999 天前竣工，评分达到 A 线
  if (finishDay <= DEADLINE && score.total >= SCORE.gradeA) return { id: 'A' };
  // 6. B：其余
  if (finishDay > DEADLINE) return { id: 'B', variant: 'late' };
  return { id: 'B', variant: 'low' };
}

// 提前奖/延期罚款
export function earlyLateBonus(state) {
  const finishDay = state.milestones.M4.day || state.day;
  if (finishDay < DEADLINE) return Math.min((DEADLINE - finishDay) * EARLY_BONUS_PER_DAY, EARLY_BONUS_MAX);
  if (finishDay > DEADLINE) return -Math.min((finishDay - DEADLINE) * LATE_PENALTY_PER_DAY, LATE_PENALTY_MAX);
  return 0;
}

// 竣工结算：累计合同收款调整到合同额的 97%
export function finalSettlement(state) {
  const target = state.contract * FINAL_RATE;
  const delta = target - state.received;
  if (delta !== 0) {
    state.cash += delta;
    state.received += delta;
  }
  return delta;
}

// 成就只读判定；stones 由结算页在刻字后传入，避免把 localStorage 带进规则层。
export function achievements(state, { stones = [] } = {}) {
  const score = computeScore(state);
  const derived = {
    quality: state.metrics.quality,
    grade: grade(score.total),
    profit: score.profit,
    finishDay: state.milestones.M4.day || state.day,
    stones,
  };
  return ACHIEVEMENTS.filter((a) => {
    if (a.key === 'listener') return Object.values(state.npcs).every((n) => n.talks >= 3);
    return evalCond(state, a.cond, derived);
  });
}
