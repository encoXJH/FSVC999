// src/game/commands.js — 指令 schema、校验、执行（T06 最小版本，T07 补全）
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { POLICIES, EMERGENCY } from './data/policies.js';

// 校验并执行指令
export function execute(state, cmd) {
  const v = validate(state, cmd);
  if (!v.ok) return { ok: false, code: v.code, human: v.human };
  return apply(state, cmd);
}

export function validate(state, cmd) {
  const { op } = cmd;
  switch (op) {
    case 'hire': {
      const def = TRADES[cmd.trade];
      if (!def) return { ok: false, code: 'bad_trade', human: `没有 ${cmd.trade} 这个工种` };
      const cur = state.crews[cmd.trade].n + state.crews[cmd.trade].incoming.reduce((a, i) => a + i.n, 0);
      const can = Math.min(cmd.n, def.max - cur);
      if (can <= 0) return { ok: false, code: 'max', human: `市场上${def.name}最多 ${def.max} 个，现在已经有 ${cur} 个` };
      return { ok: true, truncated: can < cmd.n ? can : null };
    }
    case 'dismiss': {
      const cur = state.crews[cmd.trade].n;
      const can = Math.min(cmd.n, cur);
      if (can <= 0) return { ok: false, code: 'none', human: `没有${TRADES[cmd.trade]?.name || cmd.trade}可撤` };
      return { ok: true, truncated: can < cmd.n ? can : null };
    }
    case 'rent_crane': {
      const cur = state.cranes.n + state.cranes.incoming.reduce((a, i) => a + i.n, 0);
      const can = Math.min(cmd.n, TRADES.crane.max - cur);
      if (can <= 0) return { ok: false, code: 'max', human: `塔吊最多 ${TRADES.crane.max} 台，现在已经有 ${cur} 台` };
      return { ok: true, truncated: can < cmd.n ? can : null };
    }
    case 'return_crane': {
      const can = Math.min(cmd.n, state.cranes.n);
      if (can <= 0) return { ok: false, code: 'none', human: '没有塔吊可拆' };
      return { ok: true, truncated: can < cmd.n ? can : null };
    }
    case 'set_priority': {
      if (!PACKAGES[cmd.pkg]) return { ok: false, code: 'bad_pkg', human: `没有 ${cmd.pkg} 这个工程包` };
      if (!['high', 'normal', 'low', 'paused'].includes(cmd.level)) return { ok: false, code: 'bad_level', human: '优先级只能是 high/normal/low/paused' };
      return { ok: true };
    }
    case 'lock': {
      if (!PACKAGES[cmd.pkg]) return { ok: false, code: 'bad_pkg', human: `没有 ${cmd.pkg} 这个工程包` };
      return { ok: true };
    }
    case 'unlock': {
      if (!PACKAGES[cmd.pkg]) return { ok: false, code: 'bad_pkg', human: `没有 ${cmd.pkg} 这个工程包` };
      return { ok: true };
    }
    case 'set_policy': {
      const def = POLICIES[cmd.key];
      if (!def) return { ok: false, code: 'bad_policy', human: `没有 ${cmd.key} 这项政策` };
      if (!def.options[cmd.value]) return { ok: false, code: 'bad_value', human: `${def.name}没有 ${cmd.value} 这个选项` };
      return { ok: true };
    }
    case 'emergency': {
      if (!EMERGENCY[cmd.key]) return { ok: false, code: 'bad_emergency', human: `没有 ${cmd.key} 这个应急措施` };
      return { ok: true };
    }
    case 'answer_event': return { ok: true };
    case 'talk': return { ok: true };
    case 'ask_advice': return { ok: true };
    case 'camera': return { ok: true };
    case 'speed': return { ok: true };
    case 'set_count': {
      if (!TRADES[cmd.trade]) return { ok: false, code: 'bad_trade', human: `没有 ${cmd.trade} 这个工种` };
      return { ok: true };
    }
    default:
      return { ok: false, code: 'bad_op', human: `不认识的指令 ${op}` };
  }
}

function apply(state, cmd) {
  const { op } = cmd;
  switch (op) {
    case 'hire': {
      const def = TRADES[cmd.trade];
      const cur = state.crews[cmd.trade].n + state.crews[cmd.trade].incoming.reduce((a, i) => a + i.n, 0);
      const n = Math.min(cmd.n, def.max - cur);
      state.cash -= def.hireCost * n;
      state.crews[cmd.trade].incoming.push({ arrive: state.day + def.arriveDays, n });
      return { ok: true, summary: `已招募${def.name} ×${n}，预计第 ${state.day + def.arriveDays} 天进场`, truncated: n < cmd.n };
    }
    case 'dismiss': {
      const def = TRADES[cmd.trade];
      const n = Math.min(cmd.n, state.crews[cmd.trade].n);
      state.crews[cmd.trade].n -= n;
      state.cash -= def.dismissCost * n;
      return { ok: true, summary: `${def.name} ×${n} 退场，退场费 ${def.dismissCost * n} 万`, truncated: n < cmd.n };
    }
    case 'rent_crane': {
      const def = TRADES.crane;
      const cur = state.cranes.n + state.cranes.incoming.reduce((a, i) => a + i.n, 0);
      const n = Math.min(cmd.n, def.max - cur);
      state.cash -= def.hireCost * n;
      state.cranes.incoming.push({ arrive: state.day + def.arriveDays, n });
      return { ok: true, summary: `已租塔吊 ×${n}，预计第 ${state.day + def.arriveDays} 天立起来`, truncated: n < cmd.n };
    }
    case 'return_crane': {
      const n = Math.min(cmd.n, state.cranes.n);
      state.cranes.n -= n;
      state.cash -= TRADES.crane.dismissCost * n;
      return { ok: true, summary: `拆塔吊 ×${n}，拆除费 ${TRADES.crane.dismissCost * n} 万`, truncated: n < cmd.n };
    }
    case 'set_priority': {
      state.packages[cmd.pkg].priority = cmd.level;
      const names = { high: '优先', normal: '正常', low: '靠后', paused: '暂停' };
      return { ok: true, summary: `${PACKAGES[cmd.pkg].name} 设为${names[cmd.level]}` };
    }
    case 'lock': {
      state.packages[cmd.pkg].locks[cmd.trade] = cmd.n;
      return { ok: true, summary: `${cmd.n} 个${TRADES[cmd.trade].name}专门盯 ${PACKAGES[cmd.pkg].name}` };
    }
    case 'unlock': {
      state.packages[cmd.pkg].locks = { earth: 0, structure: 0, finish: 0 };
      return { ok: true, summary: `解除 ${PACKAGES[cmd.pkg].name} 的锁定` };
    }
    case 'set_policy': {
      state.policies[cmd.key] = cmd.value;
      return { ok: true, summary: `${POLICIES[cmd.key].name}改为${POLICIES[cmd.key].options[cmd.value].name}` };
    }
    case 'emergency': {
      const def = EMERGENCY[cmd.key];
      state.cash -= def.cost;
      if (cmd.key === 'typhoon_prep') state.emergency.typhoonPrepFor = state.day;
      else if (cmd.key === 'heat_break') state.emergency.heatUntil = state.day + (def.days || 30);
      else if (cmd.key === 'pump') state.emergency.pumpUntil = state.day + 30;
      else if (cmd.key === 'dehumid') state.emergency.dehumid = true;
      else if (cmd.key === 'winter_cure') state.emergency.winterCure = true;
      return { ok: true, summary: `${def.name}已执行，费用 ${def.cost} 万` };
    }
    case 'set_count': {
      const def = TRADES[cmd.trade];
      const cur = state.crews[cmd.trade].n;
      const target = Math.max(0, Math.min(cmd.n, def.max));
      const delta = target - cur;
      if (delta > 0) return apply(state, { op: 'hire', trade: cmd.trade, n: delta });
      if (delta < 0) return apply(state, { op: 'dismiss', trade: cmd.trade, n: -delta });
      return { ok: true, summary: `${def.name}保持 ${cur} 个` };
    }
    default:
      return { ok: true, summary: '' };
  }
}
