// src/game/economy.js — 成本、收款、透支、欠薪
// 03-DATA §8
import { PACKAGES } from './data/packages.js';
import { TRADES, SPRING_FESTIVAL_DISCOUNT } from './data/trades.js';
import { POLICIES } from './data/policies.js';
import { PRICE, MATERIAL_RATE, PROGRESS_RATE, PROGRESS_TRUST_BONUS, PROGRESS_TRUST_PENALTY, PROGRESS_WITHHOLD_BELOW, PROGRESS_WITHHOLD_RATE, FINAL_RATE, OVERHEAD, INTEREST_RATE, FAIL_CASH, FAIL_CASH_DAYS, FINANCE_CUTOFF_WAGE_RATE } from './data/config.js';
import { monthOf } from './state.js';
import { interestMult, materialsCutOff } from './finance.js';

// 春节期间（腊月廿三到正月十五，约第 330–350 和 685–705 天）日费折扣
function isSpringFestival(day) {
  return (day >= 330 && day <= 350) || (day >= 685 && day <= 705);
}

// 每日成本：人工（含欠薪逻辑）、塔吊、管理费、政策、透支利息
export function dailyCost(state) {
  if (state.policies.wages !== 'delay' && state.wagesOwed > 0) settleWages(state);
  const costs = { labor: 0, equip: 0, overhead: OVERHEAD, policy: 0, interest: 0 };
  const springMult = isSpringFestival(state.day) ? SPRING_FESTIVAL_DISCOUNT : 1;

  // 人工：在岗队伍日费（空闲也计费）。供应商停供期间没有材料可干，队伍只拿一半日费（finance.js）。
  const wageRate = materialsCutOff(state) ? FINANCE_CUTOFF_WAGE_RATE : 1;
  for (const [trade, crew] of Object.entries(state.crews)) {
    if (trade === 'crane') continue;
    costs.labor += crew.n * TRADES[trade].dailyCost * springMult * wageRate;
  }
  // 塔吊日租
  costs.equip += state.cranes.n * TRADES.crane.dailyCost * springMult;

  // 政策费用
  const shiftOpt = state.policies.shift;
  if (shiftOpt === 'overtime' || shiftOpt === 'night') costs.policy += costs.labor * (POLICIES.shift.options[shiftOpt].dailyCost - 1);
  const safetyCosts = { basic: 0.5, standard: 1.5, high: 3.0 };
  costs.policy += safetyCosts[state.policies.safety] || 0;
  if (state.policies.quality === 'excellent') costs.policy += 2.0;
  if (state.policies.meals === 'extra') costs.policy += 0.8;

  // 欠薪逻辑
  if (state.policies.wages === 'delay') {
    state.wagesOwed += costs.labor;
    state.wagesOwedDays = (state.wagesOwedDays || 0) + 1;
    costs.labor = 0;  // 不扣现金
  } else if (state.wagesOwed <= 0) {
    state.wagesOwedDays = 0;
  }

  // 透支利息。银行收紧或供应商停供时利息加倍（finance.js）
  if (state.cash < 0) {
    costs.interest = Math.round(-state.cash * INTEREST_RATE * interestMult(state.cash) * 100) / 100;
  }

  return costs;
}

// 应用每日成本
export function applyDailyCost(state, costs) {
  state.cash -= costs.labor + costs.equip + costs.overhead + costs.policy + costs.interest;
  state.spent.labor += costs.labor;
  state.spent.equip += costs.equip;
  state.spent.overhead += costs.overhead;
  state.spent.policy += costs.policy;
  state.spent.interest += costs.interest;
  if (state.cash < state.stats.minCash) state.stats.minCash = state.cash;
}

// 补发欠薪；恢复按月足额时也由 dailyCost 调用。
export function settleWages(state) {
  const owed = Math.max(0, state.wagesOwed || 0);
  if (owed > 0) {
    state.cash -= owed;
    state.spent.labor += owed;
    if (state.cash < state.stats.minCash) state.stats.minCash = state.cash;
  }
  state.wagesOwed = 0;
  state.wagesOwedDays = 0;
  return owed;
}

// 材料成本：每完成 1 WU 扣 60% 合同价值
export function materialCost(phase, wu, mult = 1) {
  return wu * (PRICE[phase] || 0) * MATERIAL_RATE * mult;
}

// 进度款比例：信任低到建设方停止按合同拨款（03-DATA §8）
export function progressRate(state) {
  let rate = PROGRESS_RATE;
  if (state.npcs.zheng.aff >= 60) rate += PROGRESS_TRUST_BONUS;
  if (state.metrics.trust < 40) rate -= PROGRESS_TRUST_PENALTY;
  if (state.metrics.trust < PROGRESS_WITHHOLD_BELOW) rate = Math.min(rate, PROGRESS_WITHHOLD_RATE);
  return rate;
}

// 进度款结算（每 30 天）
export function progressPayment(state, wuValue) {
  const rate = progressRate(state);
  const remaining = Math.max(0, state.contract * FINAL_RATE - state.received);
  const amount = Math.round(Math.min(wuValue * rate, remaining) * 100) / 100;
  state.cash += amount;
  state.received += amount;
  return amount;
}

// 失败判定：资金低于 -25000 持续 30 天
export function checkCashFail(state) {
  if (state.cash < FAIL_CASH) {
    state.flags._cashFailDays = (state.flags._cashFailDays || 0) + 1;
    if (state.flags._cashFailDays >= FAIL_CASH_DAYS) return true;
  } else {
    state.flags._cashFailDays = 0;
  }
  return false;
}
