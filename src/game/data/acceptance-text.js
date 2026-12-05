// src/game/data/acceptance-text.js — 竣工验收与信任门槛的面向玩家文字（T22）
// 规则与数值在 data/config.js，判定在 src/game/acceptance.js；这里只有屏幕和对讲里出现的句子。
export const ACCEPTANCE_TEXT = Object.freeze({
  // 验收没通过的原因，按顺序拼进李工的一句话
  reasons: Object.freeze({
    trust: '建设方不签字',
    quality: '实体质量不合格',
  }),
  // 复核结果：没有通过时按原因播报。整改通知（E26R）的选项文字在 data/events.js，不在这里重复。
  recheck: Object.freeze({
    trust: '郑处长：信任不是一天攒起来的。整改我看过了，再给一次机会。',
    quality: '李工：返工的那几栋又查了一遍，还得再改。',
    both: '李工：返工的部分又查了一遍；郑处长那边也还没松口。',
    passed: '李工：整改到位了，验收通过。',
  }),
  // 信任过低、建设方扣下部分进度款时的播报（每 30 天结算一次，只在第一次扣款和恢复时各说一次）
  withheld: '郑处长：进度款先按一半走。后面看你们怎么干。',
  withheldOff: '郑处长：进度款恢复按合同比例。',
  // 重大事故累计到失败线时的播报
  majorStrike: '第 {n} 次重大事故。工地被责令停工。',
  // 顶部进度条：验收卡住时的状态
  status: Object.freeze({
    holdTrust: '验收整改中 · 建设方未签字 · 剩 {days} 天',
    holdQuality: '验收整改中 · 返工 · 剩 {days} 天',
    holdBoth: '验收整改中 · 返工且未签字 · 剩 {days} 天',
  }),
  // 李工建议：信任过低时优先提醒
  advisor: Object.freeze({
    lowTrust: '建设方的信任只有 {t}，进度款要扣了',
    lowTrustAdvice: '把工期和承诺补回来：按期交付节点、配合抽检、别瞒报',
    hold: '竣工验收卡在{reason}上',
    holdAdvice: '按验收整改通知逐项落实，{days} 天后复核',
  }),
});
