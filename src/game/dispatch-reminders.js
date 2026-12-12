// src/game/dispatch-reminders.js — 调度提醒（纯函数，不碰 DOM、时钟、随机数）
// 提醒只说工地上此刻实际的情况：某个工种有几个工作面、已有多少、还差多少。
// 数字和待办列表（needs.js）、分配器（alloc.js）用同一套"可施工"判断，三处不会各说各的。
// 不再按参考用工计划的日历节点给目标：计划节点（第 200 天 8 个……）只留在使用说明和托管里。
import { PACKAGES, PHASES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { allocate, canWork, phaseTrades } from './alloc.js';

const crewOf = (state, trade) => (trade === 'crane' ? state.cranes : state.crews[trade]);

// 此刻开着的、这个工种用得上的工作面（塔吊：主体/网架阶段的需求台数）。
// 只算现在就能施工的楼：等验收、暂停、等前置、还没开挖到那一步的都不算。
// 室外阶段土方队和装饰队共用一个工作面：已经被另一种队伍占着的部分，不算给这一种。
// 返回 { total, fd, st }：fd 是基础阶段的面，st 是主体和网架的面（用来决定提醒写"基础施工"还是"主体施工"）。
// assignments 由调用方算好传进来（提醒一次要问几个工种，分配器只跑一遍）。
export function openFaces(state, trade, assignments = allocate(state)) {
  const faces = { total: 0, fd: 0, st: 0 };
  for (const [id, def] of Object.entries(PACKAGES)) {
    if (!canWork(state, id)) continue;
    const phase = def.phases[state.packages[id].phaseIdx];
    if (trade === 'crane') {
      const need = (phase === 'ST' || phase === 'TR') && PHASES[phase].crane ? (def.craneNeed || 0) : 0;
      faces.total += need;
      faces.st += need;
      continue;
    }
    const trades = phaseTrades(phase);
    if (!trades.includes(trade)) continue;
    const slot = assignments[id] || {};
    const takenByOthers = trades.reduce((sum, t) => sum + (t === trade ? 0 : (slot[t] || 0)), 0);
    const room = Math.max(0, (def.cap[phase] || 0) - takenByOthers);
    faces.total += room;
    if (phase === 'FD') faces.fd += room;
    else if (phase === 'ST' || phase === 'TR') faces.st += room;
  }
  return faces;
}

// 当前会显示的提醒；没有就不显示。按土方 → 结构 → 塔吊 → 装饰的顺序，取第一个还缺人的。
// 返回 { id, trade, faces, have, pending, target, missing }：
//   faces 工作面，have 在场，pending 在途，target = min(工作面, 市场上限)，missing = target − have − pending。
// id 决定"暂不提醒"记的是哪一条，也决定提醒开头的阶段名（data/text.js 的 reminderPhases）。
export function nextDispatchReminder(state) {
  if (!state.tutorial?.enabled || state.phase !== 'play' || !state.events.fired.E01 || state.events.active) return null;
  const dismissed = state.tutorial.dispatchDismissed || [];
  const assignments = allocate(state);
  const steps = state.packages.P01.doneDay
    ? [
      { id: 'earth-work', trade: 'earth' },
      { id: 'structure-start', trade: 'structure' },   // 只有基础工作面时
      { id: 'structure-st', trade: 'structure' },       // 有主体/网架工作面时
      { id: 'crane-start', trade: 'crane' },
      { id: 'finish-330', trade: 'finish' },
    ]
    : [{ id: 'earth-start', trade: 'earth' }];
  for (const step of steps) {
    if (dismissed.includes(step.id)) continue;
    const faces = openFaces(state, step.trade, assignments);
    if (faces.total <= 0) continue;
    if (step.id === 'structure-start' && faces.st > 0) continue;   // 有主体工作面：只报"主体施工"那一条
    if (step.id === 'structure-st' && faces.st <= 0) continue;     // 没有主体/网架工作面：不报"主体施工"（只有基础时走上面那条）
    const crew = crewOf(state, step.trade);
    const pending = crew.incoming.reduce((sum, batch) => sum + batch.n, 0);
    const target = Math.min(faces.total, TRADES[step.trade].max);
    const missing = target - crew.n - pending;
    if (missing > 0) return { id: step.id, trade: step.trade, faces: faces.total, have: crew.n, pending, target, missing };
  }
  return null;
}
