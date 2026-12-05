// src/game/data/dispatch-text.js — 工地调度（T24）的面向玩家文字
// 规则与数值在 data/config.js；判定在 src/game/dispatch.js 和 src/game/needs.js；这里只有屏幕上的句子。
export const DISPATCH_TEXT = Object.freeze({
  title: '调度',
  empty: '眼下没有要派活的地方，工地自己在干。',
  // 待办条目的一句话说明（由 needs.js 填入数字）
  need: Object.freeze({
    empty: '缺{trade}',
    idle: '{trade} {directed}/{have} 未指派',
    crane: '塔吊 {got}/{need}',
  }),
  // 待办条目的类型名
  level: Object.freeze({ empty: '缺人', short: '缺塔吊', idle: '未指派' }),
  // 怎么才能补上
  fix: Object.freeze({ assign: '可派', pull: '要从别处调', hire: '要招人' }),
  // 指派面板
  panel: Object.freeze({
    crew: '队伍',
    crane: '塔吊',
    working: '在干 {n}',
    idle: '闲置 {n}',
    hint: '指派给这栋楼的队伍和塔吊满效率；没指派、自己找活的只有 {idle}%。',
    close: '关闭',
    done: '已完工',
    waiting: '等验收 {n} 天',
    phase: '当前阶段',
  }),
  // 楼顶气泡
  bubble: Object.freeze({ empty: '缺人', short: '缺塔吊', idle: '未指派' }),
});
