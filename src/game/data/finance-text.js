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
  // 队伍和塔吊多出来了、没活干却照付日费时，李工的提醒（结构队、塔吊、装饰队、土方队各说一次）。
  // {n} 是多出来的数量，{cost} 是每天白花的日费（万）。原来这段挂在了 radio 里面（FINANCE_TEXT.idle 是 undefined），
  // 提醒一触发就抛错，玩家永远收不到——资金一路透支最常见的原因。
  idle: Object.freeze({
    structure: '结构队在场 {have} 个，可眼下和下一步用得上的只有 {faces} 个，多出 {n} 个没活干，每天白花 {cost} 万日薪。到「现场调度」退掉，或点下面的按钮。',
    crane: '塔吊在场 {have} 台，可眼下和下一步用得上的只有 {faces} 台，多出 {n} 台空转，每天白花 {cost} 万租金。到「现场调度」退租，或点下面的按钮。',
    finish: '装饰队在场 {have} 个，可眼下和下一步用得上的只有 {faces} 个，多出 {n} 个没活干，每天白花 {cost} 万日薪。到「现场调度」退掉，或点下面的按钮。',
    earth: '土方队在场 {have} 个，可眼下和下一步用得上的只有 {faces} 个，多出 {n} 个没活干，每天白花 {cost} 万日薪。到「现场调度」退掉，或点下面的按钮。',
  }),
  idleAction: Object.freeze({ crew: '退掉 {n} 个{trade}', crane: '退租 {n} 台塔吊' }),
  idleDone: '已退掉 {n} 个{trade}，每天省下 {cost} 万。',
  // 评分页：竣工结算后还欠着钱时显示
  debt: Object.freeze({
    title: '待还债务',
    line: '竣工结算后账上为 {debt} 万，按项目每月能拿出的钱，预计 {months} 个月后还清。',
    heavy: '欠债超过 {split} 万，本局按"负债经营"结算，评级最多到 {grade}。',
  }),
});
