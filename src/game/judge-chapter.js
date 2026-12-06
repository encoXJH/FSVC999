// src/game/judge-chapter.js — 评委章节的规则层（T24）
// 纯函数：不碰 DOM、时钟或随机数。本机排行榜的读写在 save.js；这里只算分和换算名次。
import { JUDGE_CHAPTER, JUDGE_TEXT } from './data/judge-chapter.js';
import { PACKAGES } from './data/packages.js';
import { packageWu } from './effects.js';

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

// 三项各自 1–3 分，平均后四舍五入成 1–3 星。返回明细供结算页显示。
export function judgeScore(state) {
  const C = JUDGE_CHAPTER;
  const work = chapterWork(state);
  const safety = state.metrics.safety;
  const profit = chapterProfit(state);
  const parts = {
    work: { value: work.ratio, score: band(work.ratio, C.work.good, C.work.fair) },
    safety: { value: safety, score: band(safety, C.safety.good, C.safety.fair) },
    cost: { value: profit, score: band(profit, C.cost.good, C.cost.fair) },   // 利润率越高越好
  };
  const mean = (parts.work.score + parts.safety.score + parts.cost.score) / 3;
  let stars = Math.max(1, Math.min(C.stars, Math.round(mean)));
  // 进度拖底：工地没干出活（进度不到 2 分线）时，安全和账本再好也只算 1 星。
  // 否则几乎没施工的玩法靠"没出事、没花钱"就能拿 2 星。
  if (parts.work.score < 2) stars = 1;
  // 总分 0–1000，连续：每项在"3 星线 × 1.3"处拿满分，给排行榜留出区分度（星级只有 1–3，太粗）
  const HEADROOM = 1.3;
  const reach = (value, good) => Math.max(0, Math.min(1, value / (good * HEADROOM)));
  const total = Math.round(400 * reach(work.ratio, C.work.good) + 200 * reach(safety, C.safety.good) + 400 * reach(profit, C.cost.good));
  return { parts, mean, stars, total, day: state.day, work };
}

// 结算页的评语：每项按得分档给一句话。
export function judgeNotes(score) {
  const level = (s) => (s === 3 ? 'good' : s === 2 ? 'fair' : 'poor');
  return Object.fromEntries(Object.keys(score.parts).map((key) => [key, JUDGE_TEXT.notes[key][level(score.parts[key].score)]]));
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
