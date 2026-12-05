// src/game/steward.js — 托管调度（10-JIEQI §6）：李工按参考用工表代管队伍和塔吊
// 只通过 commands.execute 下指令，和玩家手动招募走同一套规则；不读随机数。
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { DISPATCH_MILESTONES as PLAN } from './data/dispatch-plan.js';
import { execute } from './commands.js';
import { directWorkIfDue } from './dispatch.js';
import { canOrderConcrete, concreteStatus } from './concrete.js';
import { MANAGER_DECISIONS } from './data/manager-decisions.js';
import { isManagerDecision } from './manager-decision.js';

const total = (crew) => crew.n + crew.incoming.reduce((sum, batch) => sum + batch.n, 0);

function hasActivePhase(state, phases) {
  return Object.entries(state.packages).some(([id, pkg]) => !pkg.doneDay && phases.includes(PACKAGES[id].phases[pkg.phaseIdx]));
}

export function stewardOn(state) {
  return state.steward?.on === true;
}

export function setSteward(state, on) {
  state.steward = { ...(state.steward || {}), on: !!on };
  return state.steward.on;
}

// 用原事件队列当待办；建议只用于呈现，不能产生指令、预选项或修改状态。
export function stewardBriefing(state, event) {
  if (!isManagerDecision(event?.id)) return null;
  const definition = MANAGER_DECISIONS[event.id];
  const recommended = stewardOn(state) && event.options.some((option) => option.key === definition.recommended && !option.locked);
  return { advice: recommended ? definition.advice : '', recommendedKey: recommended ? definition.recommended : null };
}

// 每天开工前调用一次；返回当天实际执行的指令摘要，供界面让李工汇报
export function stewardTick(state) {
  if (!stewardOn(state) || state.phase !== 'play') return [];
  const done = [];
  const run = (command) => {
    const result = execute(state, command);
    if (result.ok && result.summary) done.push(result.summary);
  };
  const ensure = (trade, target) => {
    const crane = trade === 'crane';
    const missing = Math.min(target, TRADES[trade].max) - total(crane ? state.cranes : state.crews[trade]);
    if (missing > 0) run(crane ? { op: 'rent_crane', n: missing } : { op: 'hire', trade, n: missing });
  };

  const structureNeeded = hasActivePhase(state, ['FD', 'ST', 'TR']);
  const craneNeeded = hasActivePhase(state, ['ST', 'TR']);
  const finishNeeded = hasActivePhase(state, ['ST', 'TR', 'FA']);

  // 土方队从开工用到室外工程，中途不退
  ensure('earth', PLAN.earth.target);
  if (state.packages.P01.doneDay && structureNeeded) {
    const step = PLAN.structure.findLast((item) => item.day <= state.day);
    ensure('structure', step.target);
    if (craneNeeded) ensure('crane', PLAN.crane.target);
  }
  if (state.day >= PLAN.finish.day && finishNeeded) ensure('finish', PLAN.finish.target);

  // 没活的队伍和塔吊及时退场，省下日薪和租金
  if (!craneNeeded && state.cranes.n > 0) run({ op: 'return_crane', n: state.cranes.n });
  if (!structureNeeded && state.crews.structure.n > 0) run({ op: 'dismiss', trade: 'structure', n: state.crews.structure.n });
  if (!finishNeeded && state.crews.finish.n > 0) run({ op: 'dismiss', trade: 'finish', n: state.crews.finish.n });

  // 混凝土（T24）：库存只够一天或更少、且还能下单时补一张
  const concrete = concreteStatus(state);
  if (concrete.daysLeft !== null && concrete.daysLeft < 2 && canOrderConcrete(state).ok) {
    run({ op: 'order_concrete' });
  }

  // 工地调度（T24）：李工也负责把队伍和塔吊指派到工作面，每 10 天重排一次
  if (directWorkIfDue(state) > 0) done.push('队伍和塔吊已重新排到各工作面');
  return done;
}
