// src/game/judge-chapter.js — 评委章节的规则层（T24）
// 纯函数：不碰 DOM、时钟或随机数。本机排行榜的读写在 save.js；这里只算分和换算名次。
import { JUDGE_CHAPTER, JUDGE_TEXT } from './data/judge-chapter.js';
import { PACKAGES } from './data/packages.js';
import { TERM_EVENTS } from './term-cards.js';

// 本章目标：P02–P14 的基础（FD）全部完成，即里程碑 M1 的条件。
// 进度按"基础阶段已完成的工作量 / 基础阶段总工作量"算，这样未开工的楼不会虚增分母。
export function chapterWork(state) {
  let done = 0;
  let total = 0;
  for (const id of Object.keys(PACKAGES)) {
    const def = PACKAGES[id];
    if (!def.phases.includes('FD')) continue;
    const wu = def.wu.FD || 0;
    const pkg = state.packages[id];
    total += wu;
    if (!pkg) continue;
    if (pkg.doneDay || pkg.phaseIdx > def.phases.indexOf('FD')) done += wu;
    else if (pkg.phaseIdx === def.phases.indexOf('FD')) done += Math.min(wu, pkg.prog);
  }
  return { done, total, ratio: total > 0 ? done / total : 0 };
}

function band(value, good, fair, higherIsBetter = true) {
  if (higherIsBetter) return value >= good ? 3 : value >= fair ? 2 : 1;
  return value <= good ? 3 : value <= fair ? 2 : 1;
}

// 本章利润率：（已收到的进度款 − 累计支出）/ 合同额。
export function chapterProfit(state) {
  const spent = Object.values(state.spent).reduce((a, b) => a + b, 0);
  const income = state.received + (state.otherIncome || 0);
  return state.contract > 0 ? (income - spent) / state.contract : 0;
}

// 先按实际产出解锁分数。场平也有贡献，空转不能靠预付款上榜。
const clamp = (n) => Math.max(0, Math.min(1, n));
const scheduled = Object.values(TERM_EVENTS).filter((e) => e.trigger.day < JUDGE_CHAPTER.endDay).length;
export function judgeScore(state) {
  const C = JUDGE_CHAPTER;
  const work = chapterWork(state);
  const safety = state.metrics.safety;
  const profit = chapterProfit(state);
  const correct = state.terms?.correct || 0;
  const ratio = clamp(correct / scheduled);
  const parts = {
    work: { value: work.ratio, score: band(work.ratio, C.work.good, C.work.fair) },
    safety: { value: safety, score: band(safety, C.safety.good, C.safety.fair) },
    cost: { value: profit, score: band(profit, C.cost.good, C.cost.fair) },
    terms: { value: correct, scheduled, score: band(ratio, 0.8, 0.5) },
  };
  const site = state.packages.P01;
  const prepared = site.doneDay ? 1 : clamp(site.prog / PACKAGES.P01.wu.SITE);
  const fraction = clamp(0.16 * prepared + (0.84 * work.ratio) / C.work.fair);
  const weights = {
    work: 400 * clamp(work.ratio / C.work.full),
    safety: 200 * clamp(safety / 90),
    cost: 200 * clamp(profit / C.cost.good),
    terms: 200 * ratio,
  };
  for (const [id, base] of Object.entries(weights)) parts[id].points = Math.round(base * fraction);
  const total = Object.values(parts).reduce((s, p) => s + p.points, 0);
  const qualified = work.ratio >= C.work.fair && state.phase !== 'failed';
  const stars = !qualified || total < C.twoStarPoints ? 1 : total >= C.threeStarPoints && safety >= C.safety.fair ? 3 : 2;
  return { parts, stars, total, day: state.day, work, fraction, failed: state.phase === 'failed' };
}

export function judgeNotes(score) {
  const level = (s) => (s === 3 ? 'good' : s === 2 ? 'fair' : 'poor');
  return Object.fromEntries(
    Object.keys(score.parts).map((key) => [key, JUDGE_TEXT.notes[key][level(score.parts[key].score)]])
  );
}

// 本章是否结束：到第 endDay，或对局已经结束（失败）。
export function chapterFinished(state) {
  return state.phase !== 'play' || state.day >= JUDGE_CHAPTER.endDay;
}

// 把这次成绩放进排行榜：按总分从高到低排，只留前 5。返回 { board, rank }；没进前 5 时 rank 为 null。
export function placeOnBoard(board, entry, size = 5) {
  // 新成绩单独持有一个对象引用，名次按它自己的位置算（不能按"排序后最后一项"找，那是最低分那条）
  const fresh = { ...entry };
  const merged = [...(board || []).filter((row) => row && Number.isFinite(row.total)), fresh];
  merged.sort((a, b) => b.total - a.total || a.day - b.day);
  const kept = merged.slice(0, size);
  const index = kept.indexOf(fresh);
  return { board: kept, rank: index >= 0 ? index + 1 : null };
}
