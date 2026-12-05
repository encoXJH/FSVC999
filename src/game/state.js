// src/game/state.js — 状态创建与序列化
// 结构见 02-TECH §3
import { createRng } from './rng.js';
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { POLICIES } from './data/policies.js';
import { INIT, START_DATE, PREPAY_RATE, PRICE, CONCRETE_RESERVE_WU } from './data/config.js';

export function createState(seed = 20230301, playerName = '林经理') {
  // 合同额 = Σ(各包各阶段 WU × 单价)
  let contract = 0;
  for (const pkg of Object.values(PACKAGES)) {
    for (const [phase, wu] of Object.entries(pkg.wu)) {
      contract += wu * (PRICE[phase] || 0);
    }
  }
  const prepay = Math.round(contract * PREPAY_RATE);
  const cash = prepay + INIT.ownFunds;

  const packages = {};
  for (const [id, def] of Object.entries(PACKAGES)) {
    packages[id] = {
      phaseIdx: 0, prog: 0, wait: 0, priority: 'normal',
      locks: { earth: 0, structure: 0, finish: 0 },
      craneLock: 0,   // 玩家指派给这栋楼的塔吊台数（T24 工地调度）
      pausedUntil: 0, startDay: null, doneDay: null, wuDone: 0, qSum: 0,
    };
  }

  const crews = {};
  for (const t of Object.keys(TRADES)) {
    crews[t] = { n: 0, incoming: [] };
  }

  const policies = {};
  for (const [k, def] of Object.entries(POLICIES)) {
    policies[k] = def.default;
  }

  const npcs = {};
  for (const id of ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng']) {
    npcs[id] = { aff: 0, mem: [], talks: 0, unlocked: 0 };
  }

  return {
    version: 1, seed, rng: { s: seed >>> 0 },
    day: 1, playerName,
    phase: 'play',              // play | event | ending | failed
    cash, wagesOwed: 0, wagesOwedDays: 0, contract, received: prepay, otherIncome: 0,
    spent: { material: 0, labor: 0, equip: 0, overhead: 0, policy: 0, event: 0, penalty: 0, interest: 0 },
    crews, cranes: { n: 0, incoming: [] },
    policies,
    emergency: { typhoonPrepFor: null, heatUntil: 0, pumpUntil: 0, dehumid: false, winterCure: false },
    // 混凝土库存与在途订单（T24）；旧存档没有时由 concrete.js 补齐
    concrete: { stock: CONCRETE_RESERVE_WU, orders: [] },
    packages,
    metrics: { morale: INIT.morale, safety: INIT.safety, trust: INIT.trust, quality: 80, qualityAdj: 0 },
    acc: { moraleSum: 0, days: 0 },
    weather: { today: { type: 'sunny', temp: 16 }, forecast: [] },
    milestones: {
      M1: { done: false, day: null, onTime: null },
      M2: { done: false, day: null, onTime: null },
      M3: { done: false, day: null, onTime: null },
      M4: { done: false, day: null, onTime: null },
    },
    npcs,
    flags: {},
    mods: [],
    events: {
      queue: [], queueContexts: {}, active: null, activeText: null, activeSpeaker: null,
      activeOptions: null, activeEffects: null, activeReply: null, activePkg: null,
      fired: {}, fireCounts: {}, lastChoices: {}, customEvents: {},
      lastDay: 0, lastRandomDay: 0, lastAiDay: 0, cooldown: {}, rainStreak: 0, weatherDay: 0,
    },
    accidents: { light: 0, severe: 0, major: 0, log: [] },
    stats: { radioTotal: 0, radioValid: 0, nightDays: 0, nightAccidentFree: true, minCash: cash, typhoonDamage: 0, rainDays: 0, crewPeak: 0, cranePeak: 0, wuDone: 0 },
    facts: [],
    director: { tension: 0 },
  };
}

// 恢复 rng 对象（序列化后重建）
export function restoreRng(state) {
  const rng = createRng(state.seed);
  rng.state = state.rng;
  return rng;
}

// 日期换算：dateOf(d) = START_DATE + (d - 1) 天
export function dateOf(day) {
  const d = new Date(START_DATE + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + (day - 1));
  return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`;
}

// 月份（1–12），用于气候表
export function monthOf(day) {
  const d = new Date(START_DATE + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + (day - 1));
  return d.getUTCMonth() + 1;
}
