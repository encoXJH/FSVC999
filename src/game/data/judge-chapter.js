// src/game/data/judge-chapter.js — 限时挑战（T24）：定义、评星门槛和面向玩家的文字
// 规则在 src/game/judge-chapter.js（纯函数）；校赛对照测试见 scripts/balance.mjs。
export const JUDGE_CHAPTER = Object.freeze({
  id: 'judge',
  name: '限时挑战 · 开工到正负零',
  description: '从空地开始带 210 天：亲手派工、备料、防台、巡检。结束时按基础进度、安全、收支和节气四项评星。',
  startDay: 1,
  endDay: 210,
  stars: 3,
  twoStarPoints: 500,
  threeStarPoints: 780,
  // 分项评语的门槛。星级由总分、基础进度和安全底线共同决定。
  work: { good: 0.36, fair: 0.22, full: 0.44 },      // 完成的基础（FD）工作量占比：稳健 0.37、保守 0.32、激进 0.49、随机 0.09
  safety: { good: 75, fair: 62 },         // 第 210 天的安全值：稳健 76、保守 93、激进 51、随机 66
  cost: { good: 0.08, fair: 0.05 },      // 本章利润率（收到的进度款 − 支出）/ 合同额：稳健 8.3%、保守 8.1%、激进 3.8%、随机 4.8%
});

export const JUDGE_TEXT = Object.freeze({
  title: '限时挑战',
  goal: '第 210 天结算 · 基础目标 36%',
  progress: '基础',
  dayLeft: '距结算 {n} 天',
  // 结算页
  resultTitle: '本章结算',
  stars: '{n} 星',
  items: Object.freeze({
    work: '基础进度',
    safety: '安全',
    cost: '收支净额 / 合同额',
    terms: '顺时次数',
  }),
  grade: Object.freeze({ 3: '优秀', 2: '合格', 1: '待改进' }),
  boardTitle: '本机排行榜',
  boardEmpty: '还没有记录。打完这一章就会上榜。',
  boardRow: '{n}. {stars} 星 · 第 {day} 天 · {score} 分',
  replay: '再打一次',
  home: '回到主页',
  saved: '已记入本机排行榜第 {rank} 名。',
  notSaved: '这次没有进前 5。',
  // 结算时的评语
  notes: Object.freeze({
    work: Object.freeze({ good: '进度扎实，正负零指日可待。', fair: '已过合格线，继续推进基础。', poor: '进度落后太多，先把队伍和材料理顺。' }),
    safety: Object.freeze({ good: '安全指标达标。', fair: '有惊无险，安全投入还得再加点。', poor: '安全指标偏低，留意安全投入。' }),
    terms: Object.freeze({ good: '判断准确，工效得到了提升。', fair: '有几次错过了时机。', poor: '翻开节气册，回看现场讲解。' }),
    cost: Object.freeze({ good: '钱花在刀刃上。', fair: '账还过得去。', poor: '花钱太猛，后面会吃紧。' }),
  }),
});
