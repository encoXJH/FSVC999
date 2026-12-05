// 四种平衡机器人：所有经营操作都经过 commands.execute，事件按 tag 选择
import { createState, restoreRng } from '../../src/game/state.js';
import { stepDay } from '../../src/game/sim.js';
import { PACKAGES } from '../../src/game/data/packages.js';
import { TRADES } from '../../src/game/data/trades.js';
import { POLICIES } from '../../src/game/data/policies.js';
import { execute } from '../../src/game/commands.js';
import { directWorkIfDue } from '../../src/game/dispatch.js';
import { canOrderConcrete, concreteStatus } from '../../src/game/concrete.js';
import { getActiveEvent, applyChoice, eventById } from '../../src/game/events.js';
import { rescueForTerm, rescueTransplant } from '../../src/game/term-consequences.js';
import { computeScore, ending, finalSettlement, earlyLateBonus } from '../../src/game/scoring.js';

function crewTotal(state, trade) {
  return state.crews[trade].n + state.crews[trade].incoming.reduce((a, i) => a + i.n, 0);
}
function craneTotal(state) {
  return state.cranes.n + state.cranes.incoming.reduce((a, i) => a + i.n, 0);
}
function ensureCrew(state, trade, target) {
  const n = Math.min(target, TRADES[trade].max) - crewTotal(state, trade);
  if (n > 0) execute(state, { op: 'hire', trade, n });
}
function ensureCranes(state, target) {
  const n = Math.min(target, TRADES.crane.max) - craneTotal(state);
  if (n > 0) execute(state, { op: 'rent_crane', n });
}
function policy(state, key, value) {
  if (state.policies[key] !== value) execute(state, { op: 'set_policy', key, value });
}
function answerEvents(state, strategy) {
  while (state.events.active) {
    const event = getActiveEvent(state);
    if (!event) break;
    const unlocked = event.options.filter((o) => !o.locked);
    if (!unlocked.length) throw new Error(`${event.id} 没有可用选项`);
    let option;
    if (strategy === 'random') {
      const rng = restoreRng(state);
      option = rng.pick(unlocked);
      state.rng = rng.state;
    } else if (event.kind) {
      option = quizOption(state, event, unlocked);
    } else if (event.id === 'E26R') {
      // 验收整改：有章法的打法都会逐项返工（没有"求快"选项）；乱选仍随机
      option = unlocked.find((o) => o.key === 'A') || unlocked[0];
    } else {
      const tag = strategy === 'rush' ? 'fast' : 'safe';   // passive 走 safe
      option = unlocked.find((o) => o.tag === tag) || unlocked[0];
    }
    const result = applyChoice(state, event.id, option.key);
    if (!result.ok) throw new Error(`${event.id}/${option.key}: ${result.error}`);
  }
}
// 节气卡按“每三题错一题”作答，代表普通玩家约三分之二的正确率；寻迹线索一次答对。
function quizOption(state, event, unlocked) {
  const wantCorrect = event.kind !== 'term' || (state.terms?.answered || 0) % 3 !== 2;
  const keys = eventById(event.id).options.filter((o) => !!o.correct === wantCorrect).map((o) => o.key);
  return unlocked.find((o) => keys.includes(o.key)) || unlocked[0];
}
function hasActivePhase(state, ids) {
  return Object.entries(state.packages).some(([id, p]) => !p.doneDay && ids.includes(PACKAGES[id].phases[p.phaseIdx]));
}

// 机器人也会看风险预警：激进策略花应急费抢工，稳健策略加安全投入，随机策略不额外兜底。
function respondToConsequences(state, outputs, strategy) {
  if (strategy === 'random') return;
  for (const output of outputs) {
    if (output.type !== 'termConsequence' || output.outcome !== 'risk') continue;
    // 只处理玩家此时也能补救的预警，不在已结算的事故之后补买措施。
    const rescue = rescueForTerm(state, output.term);
    if (!rescue) continue;
    if (rescue.key === 'safety') {
      if (strategy !== 'rush') execute(state, { op: 'set_policy', key: 'safety', value: 'high' });
    } else if (rescue.key === 'transplant_care') {
      rescueTransplant(state);
    } else {
      execute(state, { op: 'emergency', key: rescue.key });
    }
  }
}

// 工地调度（T24）：会指挥的玩家用规则层的指派逻辑（与托管同一套），每 10 天重排一次。
function direct(state) { directWorkIfDue(state); }
// 混凝土：库存只够一天或更少、且还能下单时补一张。passive 和 random 不下单（靠紧急采购）。
function reorder(state) {
  if (strategyNoOrder(state)) return;
  const c = concreteStatus(state);
  if (c.daysLeft !== null && c.daysLeft < 2 && canOrderConcrete(state).ok) execute(state, { op: 'order_concrete' });
}
let currentStrategy = 'balanced';
function strategyNoOrder() { return currentStrategy === 'passive' || currentStrategy === 'random'; }

function balanced(state) {
  const structureNeeded = hasActivePhase(state, ['FD', 'ST', 'TR']);
  const finishNeeded = hasActivePhase(state, ['ST', 'TR', 'FA']);
  if (state.day === 1) ensureCrew(state, 'earth', 4);
  if (state.packages.P01.doneDay && structureNeeded) {
    ensureCrew(state, 'structure', 6);
    if (hasActivePhase(state, ['ST', 'TR'])) ensureCranes(state, 10);
  }
  if (state.day >= 200 && structureNeeded) ensureCrew(state, 'structure', 8);
  if (state.day >= 330 && structureNeeded) ensureCrew(state, 'structure', 10);
  if (state.day >= 330 && finishNeeded) ensureCrew(state, 'finish', 8);
  if (state.day > 60 && hasActivePhase(state, ['ST', 'TR']) && craneTotal(state) < 10) ensureCranes(state, 10);
  if (!hasActivePhase(state, ['ST', 'TR']) && state.cranes.n > 0) execute(state, { op: 'return_crane', n: state.cranes.n });
  if (!structureNeeded && state.crews.structure.n > 0) execute(state, { op: 'dismiss', trade: 'structure', n: state.crews.structure.n });
  if (!hasActivePhase(state, ['FA']) && state.crews.finish.n > 0) execute(state, { op: 'dismiss', trade: 'finish', n: state.crews.finish.n });
}

function rush(state) {
  const earthNeeded = hasActivePhase(state, ['SITE', 'EX', 'OUT']);
  const structureNeeded = hasActivePhase(state, ['FD', 'ST', 'TR']);
  const finishNeeded = hasActivePhase(state, ['FA']);
  if (state.day === 1 || earthNeeded) ensureCrew(state, 'earth', 4);
  if (structureNeeded) ensureCrew(state, 'structure', 14);
  if (finishNeeded) ensureCrew(state, 'finish', 11);
  if (hasActivePhase(state, ['ST', 'TR'])) ensureCranes(state, 17);
  if (!earthNeeded && state.crews.earth.n > 0) execute(state, { op: 'dismiss', trade: 'earth', n: state.crews.earth.n });
  if (!structureNeeded && state.crews.structure.n > 0) execute(state, { op: 'dismiss', trade: 'structure', n: state.crews.structure.n });
  if (!finishNeeded && state.crews.finish.n > 0) execute(state, { op: 'dismiss', trade: 'finish', n: state.crews.finish.n });
  if (!hasActivePhase(state, ['ST', 'TR']) && state.cranes.n > 0) execute(state, { op: 'return_crane', n: state.cranes.n });
  policy(state, 'safety', state.milestones.M2.done ? 'basic' : 'standard');
  policy(state, 'rain', 'continue');
  policy(state, 'shift', state.packages.P01.doneDay && !state.milestones.M2.done ? 'night' : 'normal');
}

function cautious(state) {
  const structureNeeded = hasActivePhase(state, ['FD', 'ST', 'TR']);
  if (state.day === 1) ensureCrew(state, 'earth', 3);
  if (state.packages.P01.doneDay && structureNeeded) {
    ensureCrew(state, 'structure', 7);
    if (hasActivePhase(state, ['ST', 'TR'])) ensureCranes(state, 8);
  }
  if (state.day >= 330 && hasActivePhase(state, ['ST', 'TR', 'FA'])) ensureCrew(state, 'finish', 5);
  policy(state, 'safety', 'high');
  if (!hasActivePhase(state, ['ST', 'TR']) && state.cranes.n > 0) execute(state, { op: 'return_crane', n: state.cranes.n });
  if (!structureNeeded && state.crews.structure.n > 0) execute(state, { op: 'dismiss', trade: 'structure', n: state.crews.structure.n });
  if (!hasActivePhase(state, ['FA']) && state.crews.finish.n > 0) execute(state, { op: 'dismiss', trade: 'finish', n: state.crews.finish.n });
}

function randomCommands(state) {
  if (state.day % 30 !== 0) return;
  const rng = restoreRng(state);
  const candidates = [];
  for (const trade of ['earth', 'structure', 'finish']) {
    const room = TRADES[trade].max - crewTotal(state, trade);
    if (room > 0) for (let i = 0; i < 5; i++) candidates.push({ op: 'hire', trade, n: rng.int(1, Math.min(3, room)) });
    if (state.crews[trade].n > 0 && state.cash < 5000) for (let i = 0; i < 3; i++) candidates.push({ op: 'dismiss', trade, n: 1 });
  }
  const craneRoom = TRADES.crane.max - craneTotal(state);
  if (craneRoom > 0) for (let i = 0; i < 5; i++) candidates.push({ op: 'rent_crane', n: rng.int(1, Math.min(3, craneRoom)) });
  if (state.cranes.n > 0 && state.cash < 5000) for (let i = 0; i < 3; i++) candidates.push({ op: 'return_crane', n: 1 });
  const packageIds = Object.keys(PACKAGES);
  for (let i = 0; i < 3; i++) candidates.push({ op: 'set_priority', pkg: rng.pick(packageIds), level: rng.pick(['high', 'normal', 'normal', 'low']) });
  const policyEntries = Object.entries(POLICIES);
  for (let i = 0; i < 2; i++) {
    const [key, def] = rng.pick(policyEntries);
    candidates.push({ op: 'set_policy', key, value: rng.pick(Object.keys(def.options)) });
  }
  for (let i = 0; i < 3; i++) {
    const command = candidates[rng.int(0, candidates.length - 1)];
    if (command) execute(state, command);
  }
  state.rng = rng.state;
}

export function runBot(strategy, seed, maxDays = 1199, hooks = {}) {
  const state = createState(seed);
  const log = [];
  while (state.day <= maxDays && state.phase === 'play' && !state.milestones.M4.done) {
    if (strategy === 'balanced') balanced(state);
    else if (strategy === 'rush') rush(state);
    else if (strategy === 'cautious') cautious(state);
    else if (strategy === 'passive') balanced(state);
    else randomCommands(state);
    // passive 是"从不指派"的对照：经营与 balanced 相同，只是不亲自指挥
    currentStrategy = strategy;
    if (strategy !== 'passive' && strategy !== 'random') direct(state);
    reorder(state);
    const outputs = stepDay(state);
    respondToConsequences(state, outputs, strategy);
    hooks.beforeEvents?.(state);
    answerEvents(state, strategy);
    for (const o of outputs) {
      if (o.type === 'milestone') log.push(`day ${state.day}: ${o.id} ${o.onTime ? 'onTime' : 'late'}`);
      if (o.type === 'failed') log.push(`day ${state.day}: FAILED ${o.cause}`);
    }
  }
  answerEvents(state, strategy);
  if (!state.milestones.M4.done && state.events.active === null) {
    // E26 在全部包完工的次日验收；补一天让 M4 规则执行。
    if (Object.values(state.packages).every((p) => p.doneDay) && state.flags.E26_passed && state.day <= maxDays) stepDay(state);
  }
  if (state.milestones.M4.done) {
    finalSettlement(state);
    const bonus = earlyLateBonus(state);
    state.cash += bonus;
    if (bonus >= 0) state.otherIncome = (state.otherIncome || 0) + bonus;
    else state.spent.penalty -= bonus;
  }
  const score = computeScore(state);
  const result = ending(state);
  const totalSpent = Object.values(state.spent).reduce((a, b) => a + b, 0);
  const profit = state.contract > 0 ? (state.received + (state.otherIncome || 0) - totalSpent) / state.contract : 0;
  const totalAccidents = state.accidents.light + state.accidents.severe + state.accidents.major;
  return {
    finishDay: state.milestones.M4.day || null,
    completed: !!state.milestones.M4.done,
    profit,
    minCash: state.stats.minCash,
    score: score.total,
    accidents: { ...state.accidents },
    totalAccidents,
    ending: result.id + (result.variant ? `_${result.variant}` : ''),
    phase: state.phase,
    unfinished: Object.entries(state.packages).filter(([, p]) => !p.doneDay).map(([id, p]) => ({ id, phase: PACKAGES[id].phases[p.phaseIdx], prog: p.prog, wuDone: p.wuDone, startDay: p.startDay })),
    cash: state.cash,
    received: state.received,
    spent: { ...state.spent },
    log,
    summary: `竣工第 ${state.milestones.M4.day || state.day} 天, 利润率 ${(profit * 100).toFixed(1)}%, 资金最低 ${Math.round(state.stats.minCash)}, 评分 ${score.total}, 事故 ${totalAccidents}`,
  };
}
