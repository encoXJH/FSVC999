// src/game/finance.js — 资金状态与负债结算（03-DATA §8）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
// 资金为负不再只是一个数字加利息：越亏越深，银行和供应商的反应越紧，最严重时材料断供、工地建不下去。
// 竣工时按结算后的资金分档：小额欠债在结局里写明要还；欠得太多，结局降为"负债经营"。
import {
  FINANCE_TIGHT, FINANCE_CUTOFF, FINANCE_TIGHT_RATE_MULT, FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP, FINANCE_DEBT_SPLIT,
  FINANCE_DEBT_GRADE_MAX, FINANCE_REPAY_PER_MONTH,
} from './data/config.js';

// 此刻的资金状态：'ok' 正常、'overdrawn' 透支（只计息）、'tight' 银行收紧、'cutoff' 供应商停供。
export function financeState(cash) {
  if (cash < FINANCE_CUTOFF) return 'cutoff';
  if (cash < FINANCE_TIGHT) return 'tight';
  if (cash < 0) return 'overdrawn';
  return 'ok';
}

// 透支利息的倍率：银行收紧后按加倍的利率计息。
export function interestMult(cash) {
  const level = financeState(cash);
  return level === 'tight' || level === 'cutoff' ? FINANCE_TIGHT_RATE_MULT : 1;
}

// 还在路上的队伍总数（各工种在途人数之和）。银行收紧时，路上的人太多就招不了新的。
function incomingCrews(state) {
  return Object.values(state.crews).reduce((sum, crew) => sum + (crew.incoming || []).reduce((a, batch) => a + batch.n, 0), 0);
}

// 招人上限：正常时没有上限，返回 Infinity；银行收紧或供应商停供时，一次最多招 FINANCE_TIGHT_HIRE_MAX 个队，
// 而且路上的队伍加上这次要招的不能超过 FINANCE_TIGHT_INCOMING_CAP。返回的是这次还能招几个（0 表示招不了）。
export function hireCap(state) {
  const level = financeState(state.cash);
  if (level !== 'tight' && level !== 'cutoff') return Infinity;
  return Math.max(0, Math.min(FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP - incomingCrews(state)));
}

// 材料是否断供：供应商停止供货时，需要材料的阶段（基础、主体、网架、外装）干不动。
// 场平和开挖（机械为主）、室外收尾不受影响。
export function materialsCutOff(state) {
  return financeState(state.cash) === 'cutoff';
}

// 竣工结算后，按资金给出负债结论。
// 返回 { level: 'none' | 'debt' | 'heavy', debt, months, gradeCapped }：
//   none：没有欠债；debt：欠债，结局里写明要还；heavy：欠得太多，结局降为"负债经营"。
export function debtOutcome(cash) {
  const debt = Math.max(0, Math.round(-cash));
  if (debt <= 0) return { level: 'none', debt: 0, months: 0, gradeCapped: false };
  // 预计还清时间：项目按每月 FINANCE_REPAY_PER_MONTH 万的利润还债
  const months = Math.max(1, Math.ceil(debt / FINANCE_REPAY_PER_MONTH));
  const heavy = cash < -FINANCE_DEBT_SPLIT;
  return { level: heavy ? 'heavy' : 'debt', debt, months, gradeCapped: heavy };
}

// 结局被负债降到哪一档：评级的上限。没有欠债（或欠债较少）时返回 null（不限制）。
export function debtGradeCap(cash) {
  return debtOutcome(cash).gradeCapped ? FINANCE_DEBT_GRADE_MAX : null;
}

// 按评级上限封顶：欠债太多时，评级最多到 debtGradeCap。
// 评级从好到差是 S、A、B、C、D（越靠后越差）；比上限更好的评级被压到上限，本来就更差或相等的保持不变。
export function capGrade(letter, cash) {
  const cap = debtGradeCap(cash);
  if (!cap) return letter;
  const order = ['S', 'A', 'B', 'C', 'D'];
  return order.indexOf(letter) < order.indexOf(cap) ? cap : letter;
}
