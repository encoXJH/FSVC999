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
  fix: Object.freeze({ assign: '可派', pull: '要从别处调', hire: '要招人', coming: '队伍在路上，等进场', rent: '要租' }),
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
    pause: '暂停这栋楼',
    resume: '恢复施工',
    pauseHint: '暂停期间这栋楼不施工。大雨天浇筑主体会扣质量，可以暂停几天等雨停。',
  }),
  // 楼顶气泡
  bubble: Object.freeze({ empty: '缺人', short: '缺塔吊', idle: '未指派' }),
  // 混凝土（T24）
  concrete: Object.freeze({
    title: '混凝土',
    stock: '库存 {n}',
    inTransit: '在途 {n}',
    daysLeft: '够用 {n} 天',
    daysLow: '只够 {n} 天',
    outToday: '今天会用完',
    idle: '这两天没用料',
    daysUnknown: '还没开始用',
    empty: '已用完',
    order: '订一批',
    orderHint: '下单不扣钱，{days} 天后进场；用掉时按材料费扣',
    full: '在途订单已满',
    storage: '场地堆不下了',
    ordered: '已订一批，第 {day} 天进场。',
    // 对讲播报
    short: '{pkg}没混凝土了，先停工。',
    // 快见底时李工的提醒（还没停工，先说一声）
    low: '混凝土只够 {days} 天了。点顶栏右边的「订一批」补料，两天后进场；没料的话主体就得停工。',
    lowToday: '混凝土今天就要用完了。点顶栏右边的「订一批」补料，两天后进场；没料的话主体就得停工。',
    emergency: '库存空了，已自动紧急采购一批，加急费 {cost} 万。下单提前备料可以省下这笔钱。',
    rainPour: '大雨天浇筑，主体质量要打折。能等就等雨停，或先暂停这栋楼。',
  }),
});
