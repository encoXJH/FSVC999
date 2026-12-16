// src/game/commands.js — 指令 schema、校验、执行（T06 最小版本，T07 补全）
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { POLICIES, EMERGENCY } from './data/policies.js';
import { changeAffinity } from './npc.js';
import { TERM_SITE_ADDITIONS } from './data/term-consequences.js';
import { noteRescue, noteSafetyRescue } from './term-consequences.js';
import { canOrderConcrete, orderConcrete } from './concrete.js';
import { hireCap } from './finance.js';
import { FINANCE_TEXT } from './data/finance-text.js';

const CREW_TRADES = ['earth', 'structure', 'finish'];
const SPEAKERS = ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng'];
const ACTION_FIELDS = Object.freeze({
  hire: ['op', 'trade', 'n'],
  dismiss: ['op', 'trade', 'n'],
  set_count: ['op', 'trade', 'n'],
  rent_crane: ['op', 'n'],
  return_crane: ['op', 'n'],
  set_priority: ['op', 'pkg', 'level'],
  lock: ['op', 'pkg', 'trade', 'n'],
  unlock: ['op', 'pkg'],
  assign_crane: ['op', 'pkg', 'n'],
  order_concrete: ['op'],
  set_policy: ['op', 'key', 'value'],
  emergency: ['op', 'key'],
  answer_event: ['op', 'option'],
  talk: ['op', 'npc', 'topic'],
  ask_advice: ['op'],
  camera: ['op', 'target'],
  speed: ['op', 'value'],
});

function bad(code, human) { return { ok: false, code, human }; }
function isInt(n, min, max) { return Number.isSafeInteger(n) && n >= min && n <= max; }
function isCrew(trade) { return CREW_TRADES.includes(trade); }
function hasOwn(obj, key) { return Object.hasOwn(obj, key); }

// 在线结果采用协议上限；直接指令仍允许超量，由规则引擎按既有行为截断。
function checkActionSchema(cmd, online) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd) || typeof cmd.op !== 'string' || !hasOwn(ACTION_FIELDS, cmd.op)) {
    return bad('bad_op', `不认识的指令 ${cmd?.op}`);
  }
  const fields = ACTION_FIELDS[cmd.op];
  const optional = ['rent_crane', 'return_crane'].includes(cmd.op) ? ['trade'] : [];
  const keys = Object.keys(cmd);
  if (!fields.every((key) => hasOwn(cmd, key)) || keys.some((key) => !fields.includes(key) && !optional.includes(key))) {
    return bad('bad_fields', `指令 ${cmd.op} 的字段不完整`);
  }
  const max = online ? 14 : Number.MAX_SAFE_INTEGER;
  switch (cmd.op) {
    case 'hire':
    case 'dismiss':
      if (!isCrew(cmd.trade)) return bad('bad_trade', `没有 ${cmd.trade} 这个工种`);
      if (!isInt(cmd.n, 1, max)) return bad('bad_n', '数量必须是合理范围内的整数');
      break;
    case 'set_count':
      if (!isCrew(cmd.trade) && cmd.trade !== 'crane') return bad('bad_trade', `没有 ${cmd.trade} 这个工种`);
      if (!isInt(cmd.n, 0, online ? 18 : Number.MAX_SAFE_INTEGER)) return bad('bad_n', '目标数量必须是合理范围内的整数');
      break;
    case 'rent_crane':
    case 'return_crane':
      if (hasOwn(cmd, 'trade') && cmd.trade !== 'crane') return bad('bad_trade', `没有 ${cmd.trade} 这个工种`);
      if (!isInt(cmd.n, 1, online ? 18 : Number.MAX_SAFE_INTEGER)) return bad('bad_n', '塔吊数量必须是合理范围内的整数');
      break;
    case 'set_priority':
      if (!hasOwn(PACKAGES, cmd.pkg)) return bad('bad_pkg', `没有 ${cmd.pkg} 这个工程包`);
      if (!['high', 'normal', 'low', 'paused'].includes(cmd.level)) return bad('bad_level', '优先级只能是 high/normal/low/paused');
      break;
    case 'lock':
      if (!hasOwn(PACKAGES, cmd.pkg)) return bad('bad_pkg', `没有 ${cmd.pkg} 这个工程包`);
      if (!isCrew(cmd.trade)) return bad('bad_trade', `没有 ${cmd.trade} 这个工种`);
      if (!isInt(cmd.n, 0, 5)) return bad('bad_n', '指派数量必须是 0–5 的整数（0 表示取消指派）');
      break;
    case 'unlock':
      if (!hasOwn(PACKAGES, cmd.pkg)) return bad('bad_pkg', `没有 ${cmd.pkg} 这个工程包`);
      break;
    case 'assign_crane':
      if (!hasOwn(PACKAGES, cmd.pkg)) return bad('bad_pkg', `没有 ${cmd.pkg} 这个工程包`);
      if (!isInt(cmd.n, 0, TRADES.crane.max)) return bad('bad_n', `指派的塔吊数必须是 0–${TRADES.crane.max} 的整数`);
      break;
    case 'order_concrete':
      break;
    case 'set_policy': {
      const def = hasOwn(POLICIES, cmd.key) ? POLICIES[cmd.key] : null;
      if (!def) return bad('bad_policy', `没有 ${cmd.key} 这项政策`);
      if (!hasOwn(def.options, cmd.value)) return bad('bad_value', `${def.name}没有 ${cmd.value} 这个选项`);
      break;
    }
    case 'emergency':
      if (!hasOwn(EMERGENCY, cmd.key)) return bad('bad_emergency', `没有 ${cmd.key} 这个应急措施`);
      break;
    case 'answer_event':
      if (!['A', 'B', 'C'].includes(cmd.option)) return bad('bad_option', '事件选项只能是 A/B/C');
      break;
    case 'talk':
      if (!SPEAKERS.includes(cmd.npc)) return bad('bad_npc', `没有 ${cmd.npc} 这位工友`);
      if (typeof cmd.topic !== 'string' || cmd.topic.length > (online ? 20 : 120)) return bad('bad_topic', '聊天话题超长');
      break;
    case 'camera':
      if (!hasOwn(PACKAGES, cmd.target) && !['overview', 'stone'].includes(cmd.target)) return bad('bad_target', '没有这个镜头目标');
      break;
    case 'speed':
      if (!isInt(cmd.value, 1, 2)) return bad('bad_speed', '速度只能是 1× 或 2×');
      break;
  }
  return { ok: true };
}

export function validateActionSchema(cmd) { return checkActionSchema(cmd, true).ok; }
export function validateActionGroup(actions) {
  return Array.isArray(actions) && actions.length <= 6 && actions.every(validateActionSchema);
}

// 校验并执行指令
export function execute(state, cmd, options = {}) {
  const v = validate(state, cmd);
  if (!v.ok) return { ok: false, code: v.code, human: v.human };
  return apply(state, cmd, options);
}

export function validate(state, cmd) {
  const schema = checkActionSchema(cmd, false);
  if (!schema.ok) return schema;
  const { op } = cmd;
  switch (op) {
    case 'hire': {
      const def = TRADES[cmd.trade];
      if (!def) return { ok: false, code: 'bad_trade', human: `没有 ${cmd.trade} 这个工种` };
      const cur = state.crews[cmd.trade].n + state.crews[cmd.trade].incoming.reduce((a, i) => a + i.n, 0);
      const can = Math.min(cmd.n, def.max - cur);
      if (can <= 0) return { ok: false, code: 'max', human: `市场上${def.name}最多 ${def.max} 个，现在已经有 ${cur} 个` };
      // 银行收紧或供应商停供时招人受限（finance.js）：一次最多招 1 个队，路上的队伍满了就招不了
      const cap = hireCap(state);
      if (cap <= 0) return { ok: false, code: 'finance', human: FINANCE_TEXT.hireBlocked };
      return { ok: true, truncated: can < cmd.n || cmd.n > cap ? Math.min(can, cap) : null };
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
    case 'assign_crane': {
      if (!PACKAGES[cmd.pkg]) return { ok: false, code: 'bad_pkg', human: `没有 ${cmd.pkg} 这个工程包` };
      return { ok: true };
    }
    case 'order_concrete': {
      const check = canOrderConcrete(state);
      if (!check.ok) return { ok: false, code: check.reason, human: check.reason === 'full' ? '在途的混凝土订单已经够多了，等进场再订' : '场地堆不下了，等用掉一些再订' };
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

function apply(state, cmd, options = {}) {
  const { op } = cmd;
  switch (op) {
    case 'hire': {
      const def = TRADES[cmd.trade];
      const cur = state.crews[cmd.trade].n + state.crews[cmd.trade].incoming.reduce((a, i) => a + i.n, 0);
      const want = Math.min(cmd.n, def.max - cur);
      const n = Math.min(want, hireCap(state));
      state.cash -= def.hireCost * n;
      state.spent.labor += def.hireCost * n;
      state.crews[cmd.trade].incoming.push({ arrive: state.day + def.arriveDays, n });
      return { ok: true, op: 'hire', n, trade: def.name, arrive: state.day + def.arriveDays, max: def.max, limited: n < want, truncated: n < cmd.n,
        summary: `已招募${def.name} ×${n}，预计第 ${state.day + def.arriveDays} 天进场` };
    }
    case 'dismiss': {
      const def = TRADES[cmd.trade];
      const n = Math.min(cmd.n, state.crews[cmd.trade].n);
      state.crews[cmd.trade].n -= n;
      state.cash -= def.dismissCost * n;
      state.spent.labor += def.dismissCost * n;
      return { ok: true, op: 'dismiss', n, trade: def.name, fee: def.dismissCost * n, truncated: n < cmd.n,
        summary: `${def.name} ×${n} 退场，退场费 ${def.dismissCost * n} 万` };
    }
    case 'rent_crane': {
      const def = TRADES.crane;
      const cur = state.cranes.n + state.cranes.incoming.reduce((a, i) => a + i.n, 0);
      const n = Math.min(cmd.n, def.max - cur);
      state.cash -= def.hireCost * n;
      state.spent.equip += def.hireCost * n;
      state.cranes.incoming.push({ arrive: state.day + def.arriveDays, n });
      return { ok: true, op: 'rent_crane', n, arrive: state.day + def.arriveDays, max: def.max, truncated: n < cmd.n,
        summary: `已租塔吊 ×${n}，预计第 ${state.day + def.arriveDays} 天立起来` };
    }
    case 'return_crane': {
      const n = Math.min(cmd.n, state.cranes.n);
      state.cranes.n -= n;
      state.cash -= TRADES.crane.dismissCost * n;
      state.spent.equip += TRADES.crane.dismissCost * n;
      return { ok: true, op: 'return_crane', n, truncated: n < cmd.n,
        summary: `拆塔吊 ×${n}，拆除费 ${TRADES.crane.dismissCost * n} 万` };
    }
    case 'set_priority': {
      state.packages[cmd.pkg].priority = cmd.level;
      const names = { high: '优先', normal: '正常', low: '靠后', paused: '暂停' };
      return { ok: true, op: 'set_priority', level: cmd.level, pkg: PACKAGES[cmd.pkg].name,
        summary: `${PACKAGES[cmd.pkg].name} 设为${names[cmd.level]}` };
    }
    case 'lock': {
      state.packages[cmd.pkg].locks[cmd.trade] = cmd.n;
      return { ok: true, op: 'lock', n: cmd.n, trade: TRADES[cmd.trade].name, pkg: PACKAGES[cmd.pkg].name,
        summary: `${cmd.n} 个${TRADES[cmd.trade].name}专门盯 ${PACKAGES[cmd.pkg].name}` };
    }
    case 'unlock': {
      state.packages[cmd.pkg].locks = { earth: 0, structure: 0, finish: 0 };
      state.packages[cmd.pkg].craneLock = 0;
      return { ok: true, op: 'unlock', pkg: PACKAGES[cmd.pkg].name, summary: `解除 ${PACKAGES[cmd.pkg].name} 的锁定` };
    }
    case 'assign_crane': {
      // 指派台数不能超过现有塔吊总数；实际能分到多少由分配器按工作面需求截断
      const total = state.cranes.n;
      const want = Math.max(0, Math.min(cmd.n, total));
      state.packages[cmd.pkg].craneLock = want;
      return { ok: true, op: 'assign_crane', n: want, pkg: PACKAGES[cmd.pkg].name,
        summary: want > 0 ? `${want} 台塔吊优先吊 ${PACKAGES[cmd.pkg].name}` : `${PACKAGES[cmd.pkg].name} 不再优先用塔吊` };
    }
    case 'order_concrete': {
      const result = orderConcrete(state);
      if (!result.ok) return { ok: false, code: result.reason, human: '现在订不了' };
      return { ok: true, op: 'order_concrete', at: result.at, summary: `已订混凝土，第 ${result.at} 天进场` };
    }
    case 'set_policy': {
      state.policies[cmd.key] = cmd.value;
      if (cmd.key === 'safety') noteSafetyRescue(state, cmd.value);
      return { ok: true, op: 'set_policy', key: cmd.key, value: cmd.value,
        summary: `${POLICIES[cmd.key].name}改为${POLICIES[cmd.key].options[cmd.value].name}` };
    }
    case 'emergency': {
      const def = EMERGENCY[cmd.key];
      if (cmd.key === 'winter_cure' && state.emergency.winterCure) {
        noteRescue(state, cmd.key);
        return { ok: true, op: 'emergency', key: cmd.key, already: true, summary: TERM_SITE_ADDITIONS.curingAlready };
      }
      const cost = options.free ? 0 : def.cost;
      state.cash -= cost;
      state.spent.event += cost;
      if (cmd.key === 'typhoon_prep') {
        state.emergency.typhoonPrepFor = state.day;
        changeAffinity(state, 'zhou', def.zhouAff || 0);
      }
      else if (cmd.key === 'heat_break') state.emergency.heatUntil = state.day + (def.days || 30) - 1;
      else if (cmd.key === 'pump') state.emergency.pumpUntil = state.day + 30;
      else if (cmd.key === 'dehumid') state.emergency.dehumid = true;
      else if (cmd.key === 'winter_cure') state.emergency.winterCure = true;
      noteRescue(state, cmd.key);
      return { ok: true, op: 'emergency', key: cmd.key, cost, summary: `${def.name}已执行，费用 ${cost} 万` };
    }
    case 'set_count': {
      const def = TRADES[cmd.trade];
      const crane = cmd.trade === 'crane';
      const resource = crane ? state.cranes : state.crews[cmd.trade];
      const cur = resource.n;
      const incoming = resource.incoming.reduce((sum, item) => sum + item.n, 0);
      const total = cur + incoming;
      const target = Math.max(0, Math.min(cmd.n, def.max));
      if (target > total) {
        return apply(state, crane
          ? { op: 'rent_crane', n: target - total }
          : { op: 'hire', trade: cmd.trade, n: target - total });
      }
      if (target < cur) {
        return apply(state, crane
          ? { op: 'return_crane', n: cur - target }
          : { op: 'dismiss', trade: cmd.trade, n: cur - target });
      }
      return { ok: true, op: 'set_count', trade: def.name, n: total, unit: crane ? '台' : '个',
        summary: `${def.name}保持 ${total} ${crane ? '台' : '个'}` };
    }
    default:
      return { ok: true, summary: '' };
  }
}
