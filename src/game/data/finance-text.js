// src/game/data/finance-text.js — 资金状态的面向玩家文字
// 规则与数值在 data/config.js（FINANCE_*）和 src/game/finance.js；这里只有屏幕上的句子。
// 状态：overdrawn 透支、tight 银行收紧、cutoff 供应商停供；回到 ok 是缓过来了。
export const FINANCE_TEXT = Object.freeze({
  // 招人被拦下时的提示
  hireBlocked: '银行收紧了：在途的队伍已经不少，暂时招不了新的队伍。先把资金拉回来。',
  // 顶栏资金旁边的状态标注
  label: Object.freeze({
    ok: '',
    overdrawn: '透支中',
    tight: '银行收紧',
    cutoff: '材料断供',
  }),
  // 状态变化时李工在对讲里说的话。{cash} 是当前资金（万），{line} 是对应的资金线（万）。
  radio: Object.freeze({
    overdrawn: '账上透支了 {cash} 万，每天都要付利息。盯着进度款，别越亏越多。',
    tight: '银行收紧了：亏空到了 {cash} 万。透支利息翻倍，也招不了太多人。把资金拉回 {line} 万以上才能缓过来。',
    cutoff: '供应商停止供货了。亏空 {cash} 万，没有钢筋和混凝土，基础、主体、外装全停了。再这样下去，这个项目就建不下去了。',
    recovered: '资金缓过来了，银行和供应商那边恢复了正常。',
  }),
  // 评分页：竣工结算后还欠着钱时显示
  debt: Object.freeze({
    title: '待还债务',
    line: '竣工结算后账上为 {debt} 万，按项目每月能拿出的钱，预计 {months} 个月后还清。',
    heavy: '欠债超过 {split} 万，本局按"负债经营"结算，评级最多到 {grade}。',
  }),
});
