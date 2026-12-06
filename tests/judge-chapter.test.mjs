// 评委章节（T24）：三项评星、总分、章节结束、排行榜
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { JUDGE_CHAPTER } from '../src/game/data/judge-chapter.js';
import { chapterWork, chapterProfit, judgeScore, judgeNotes, chapterFinished, placeOnBoard } from '../src/game/judge-chapter.js';
import { runBot } from './helpers/bot.mjs';

test('进度：只算基础（FD）阶段，未开工的楼不虚增分母', () => {
  const s = createState(1);
  const before = chapterWork(s);
  assert.equal(before.done, 0);
  assert.ok(before.total > 0);
  assert.equal(before.ratio, 0);
  // 把一个包推到基础阶段完成
  s.packages.P02.phaseIdx = 2; s.packages.P02.prog = 0;
  const after = chapterWork(s);
  assert.ok(after.done > 0 && after.done < after.total);
  assert.ok(after.ratio > 0 && after.ratio < 1);
  // 基础阶段进行中：按已完成的工作量算
  s.packages.P02.phaseIdx = 1; s.packages.P02.prog = 10;
  const partial = chapterWork(s);
  assert.ok(Math.abs(partial.done - 10) < 1e-9);
});

test('利润率：（已收款 − 累计支出）/ 合同额', () => {
  const s = createState(1);
  s.received = 2000; s.spent.material = 1000; s.spent.labor = 500;
  assert.ok(Math.abs(chapterProfit(s) - 500 / s.contract) < 1e-9);
});

test('评星：三项各 1–3 分，平均后四舍五入；总分连续', () => {
  const s = createState(1);
  // 新局：基础没开工（1 分）、安全 70（2 分）、预付款让利润率为正（3 分）
  const fresh = judgeScore(s);
  assert.deepEqual([fresh.parts.work.score, fresh.parts.safety.score, fresh.parts.cost.score], [1, 2, 3]);
  assert.equal(fresh.stars, 1, '平均 2 分，但进度 1 分封顶 1 星');
  // 基础全部做完：进度 3 分
  const all = createState(1);
  const finishFD = (state) => {
    for (const id of Object.keys(state.packages)) { state.packages[id].phaseIdx = 2; state.packages[id].prog = 0; }
  };
  finishFD(all);
  const done = judgeScore(all);
  assert.equal(done.parts.work.value, 1);
  assert.equal(done.parts.work.score, 3);
  assert.ok(done.total > fresh.total);
  assert.ok(done.total >= 0 && done.total <= 1000);
  // 安全低、账亏：各降到 1 分
  const bad = createState(1);
  bad.metrics.safety = 40; bad.received = 0;
  const low = judgeScore(bad);
  assert.deepEqual([low.parts.safety.score, low.parts.cost.score], [1, 1]);
  assert.ok(low.total < fresh.total);
  // 平均 2.33 四舍五入到 2 星，2.67 到 3 星
  assert.equal(Math.round((3 + 3 + 1) / 3), 2);
  assert.equal(Math.round((3 + 3 + 2) / 3), 3);
});

test('进度拖底：进度不到 2 分线时，安全和账本再好也只算 1 星', () => {
  const s = createState(1);
  s.metrics.safety = 95; s.received = 40000;   // 安全、账本都满分
  const idle = judgeScore(s);
  assert.deepEqual([idle.parts.work.score, idle.parts.safety.score, idle.parts.cost.score], [1, 3, 3]);
  assert.equal(idle.stars, 1, '没干出活：1 星');
  // 进度到 2 分线（基础总工作量 830 的 22% = 183）：把教学主楼的基础做完（190）就够，不再封顶
  s.packages.P02.phaseIdx = 2; s.packages.P02.prog = 0;
  const busy = judgeScore(s);
  assert.equal(busy.parts.work.score, 2);
  assert.equal(busy.stars, 3, '三项 2/3/3 平均 2.67 → 3 星');
  // 只做了一点（10 个工作量）：仍然封顶
  s.packages.P02.phaseIdx = 1; s.packages.P02.prog = 10;
  assert.equal(judgeScore(s).stars, 1);
});

test('评语：每项按得分档给一句话', () => {
  const notes = judgeNotes({ parts: { work: { score: 3 }, safety: { score: 2 }, cost: { score: 1 } } });
  assert.match(notes.work, /进度扎实/);
  assert.match(notes.safety, /安全投入/);
  assert.match(notes.cost, /花钱太猛/);
});

test('章节在第 210 天结束；提前做完基础不提前结算', () => {
  const s = createState(1);
  s.day = 209;
  assert.equal(chapterFinished(s), false);
  for (const id of Object.keys(s.packages)) { const d = s.packages[id]; d.phaseIdx = 2; d.prog = 0; }
  assert.equal(chapterFinished(s), false, '基础全部做完也等到第 210 天');
  s.day = 210;
  assert.equal(chapterFinished(s), true);
  s.day = 100; s.phase = 'failed';
  assert.equal(chapterFinished(s), true, '对局失败也结束');
  assert.equal(JUDGE_CHAPTER.endDay, 210);
});

test('门槛校准：认真经营能拿 3 星，不指挥 2 星，乱选 1 星', () => {
  const stars = (strategy, seed) => { let ref; runBot(strategy, seed, 210, { beforeEvents: (s) => { ref = s; } }); return judgeScore(ref); };
  const good = stars('balanced', 1);
  assert.equal(good.stars, 3, `稳健经营：${JSON.stringify(good.parts)}`);
  assert.ok(good.total > 700);
  const idle = stars('passive', 1);
  assert.equal(idle.stars, 2, `从不指派：${JSON.stringify(idle.parts)}`);
  const messy = stars('random', 1);
  assert.equal(messy.stars, 1, `随机：${JSON.stringify(messy.parts)}`);
  assert.ok(good.total > idle.total && idle.total > messy.total);
});

test('排行榜：按总分从高到低，只留前 5，返回名次', () => {
  const entry = (total, day = 210) => ({ total, day, stars: 3 });
  let board = [];
  for (const total of [300, 900, 500]) { board = placeOnBoard(board, entry(total)).board; }
  assert.deepEqual(board.map((r) => r.total), [900, 500, 300]);
  const top = placeOnBoard(board, entry(950));
  assert.equal(top.rank, 1);
  assert.equal(top.board.length, 4);
  // 满 5 名后低分进不来
  board = top.board;
  for (const total of [700, 600, 800]) board = placeOnBoard(board, entry(total)).board;
  assert.equal(board.length, 5);
  const low = placeOnBoard(board, entry(100));
  assert.equal(low.rank, null);
  assert.deepEqual(low.board.map((r) => r.total), [950, 900, 800, 700, 600]);
  // 同分时天数早的排前面；坏数据被丢掉
  const tie = placeOnBoard([entry(500, 210), { total: NaN }, null], entry(500, 200));
  assert.deepEqual(tie.board.map((r) => r.day), [200, 210]);
});

test('同种子成绩一致', () => {
  const run = () => { let ref; runBot('balanced', 4, 210, { beforeEvents: (s) => { ref = s; } }); return JSON.stringify(judgeScore(ref)); };
  assert.equal(run(), run());
});
