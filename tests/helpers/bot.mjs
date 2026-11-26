// tests/helpers/bot.mjs — 平衡机器人
// T16 会复用，本卡先实现 balanced 一种策略（03 §14）
import { createState } from '../../src/game/state.js';
import { stepDay } from '../../src/game/sim.js';
import { PACKAGES } from '../../src/game/data/packages.js';
import { TRADES } from '../../src/game/data/trades.js';

// balanced 策略：土 4、结构从 6 逐步加到 10、装饰从第 330 天起 8 个、塔吊 10–12 台
export function runBot(strategy, seed, maxDays = 1199) {
  const state = createState(seed);
  const log = [];

  while (state.day <= maxDays && state.phase === 'play') {
    // 简单策略：按需招人
    if (strategy === 'balanced') {
      // 第 1 天招 4 个土方队
      if (state.day === 1) hire(state, 'earth', 4);
      // P01 完成后招结构队和塔吊
      if (state.packages.P01.doneDay && state.crews.structure.n < 6) {
        hire(state, 'structure', 6);
        rentCrane(state, 10);
      }
      // 第 200 天结构加到 8
      if (state.day === 200 && state.crews.structure.n < 8) hire(state, 'structure', 2);
      // 第 330 天结构加到 10，装饰 8
      if (state.day === 330) {
        if (state.crews.structure.n < 10) hire(state, 'structure', 2);
        if (state.crews.finish.n < 8) hire(state, 'finish', 8);
      }
      // 塔吊保持 10–12
      if (state.cranes.n < 10 && state.day > 60) rentCrane(state, 2);
    }

    const outputs = stepDay(state);
    for (const o of outputs) {
      if (o.type === 'milestone') log.push(`day ${state.day}: ${o.id} ${o.onTime ? 'onTime' : 'late'}`);
      if (o.type === 'failed') log.push(`day ${state.day}: FAILED ${o.cause}`);
    }
  }

  // 汇总
  const finishDay = state.milestones.M4.day || state.day;
  const totalSpent = Object.values(state.spent).reduce((a, b) => a + b, 0);
  const profit = state.contract > 0 ? (state.received - totalSpent) / state.contract : 0;
  return {
    finishDay,
    profit,
    minCash: state.stats.minCash,
    accidents: { ...state.accidents },
    milestones: { ...state.milestones },
    phase: state.phase,
    log,
    summary: `竣工第 ${finishDay} 天, 利润率 ${(profit * 100).toFixed(1)}%, 资金最低 ${Math.round(state.stats.minCash)}, 事故 轻${state.accidents.light} 重${state.accidents.severe} 重大${state.accidents.major}`,
  };
}

function hire(state, trade, n) {
  const def = TRADES[trade];
  const can = Math.min(n, def.max - state.crews[trade].n - state.crews[trade].incoming.reduce((a, i) => a + i.n, 0));
  if (can <= 0) return;
  state.cash -= def.hireCost * can;
  state.crews[trade].incoming.push({ arrive: state.day + def.arriveDays, n: can });
}

function rentCrane(state, n) {
  const def = TRADES.crane;
  const can = Math.min(n, def.max - state.cranes.n - state.cranes.incoming.reduce((a, i) => a + i.n, 0));
  if (can <= 0) return;
  state.cash -= def.hireCost * can;
  state.cranes.incoming.push({ arrive: state.day + def.arriveDays, n: can });
}
