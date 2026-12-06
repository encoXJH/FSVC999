// src/game/data/truss-lift-text.js — 网架吊装的面向玩家文字（T24）
// 规则与数值在 data/config.js；判定在 src/game/truss-lift.js；这里只有屏幕上的句子。
export const TRUSS_LIFT_TEXT = Object.freeze({
  title: '网架吊装',
  brief: '把 6 段网架从料场吊到屋顶的落点上。方向键移动吊钩，Q 升、E 降。吊着构件经过已装好的段时，升到 3 米以上再过。',
  keys: '← → ↑ ↓ 移动 · Q 升 · E 降',
  timeLeft: '剩 {s} 秒',
  progress: '已放稳 {placed}/{total}',
  bumps: '碰撞 {n} 次',
  phase: Object.freeze({ pickup: '空钩：回料场，降下来吊下一段', place: '吊着：送到最远的空落点，降下来放稳' }),
  // 结果：按换算出的原选项给一句话
  result: Object.freeze({
    A: '6 段全部稳稳放好，一次没碰。整体提升。',
    C: '放满了，但碰了几次。分块吊装，老陈指挥。',
    B: '时间到了，没放满。改成高空散装。',
  }),
  next: '继续',
  auto: '（自动）按整体提升处理。',
});
