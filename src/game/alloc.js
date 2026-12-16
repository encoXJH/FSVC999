// src/game/alloc.js — 队伍和塔吊分配器
// 02-TECH §4 第 5 步：列出可施工阶段 → 按优先级排序 → 先满足 locks → 轮询分配 → 塔吊按需分
import { stormPlan } from './site-machinery.js';
import { PACKAGES, PHASES } from './data/packages.js';

const PRIORITY_ORDER = { high: 0, normal: 1, low: 2, paused: 3 };

// 判断包是否可施工（前置满足、不在等待期、没有暂停、未完工）
export function canWork(state, pkgId) {
  const pkg = state.packages[pkgId];
  const def = PACKAGES[pkgId];
  if (!pkg || pkg.doneDay) return false;
  if (pkg.wait > 0) return false;
  if (pkg.pausedUntil >= state.day) return false;
  if (pkg.priority === 'paused') return false;
  // 前置条件
  const done = Object.fromEntries(Object.entries(state.packages).map(([id, p]) => [id, !!p.doneDay]));
  if (!def.prereq(done, state.packages, state.flags)) return false;
  // 体育馆 TR 需要 E18 已处理
  const phase = def.phases[pkg.phaseIdx];
  if (phase === 'TR' && def.trussGate && !state.flags.E18_done) return false;
  return true;
}

// 当前阶段需要的工种
export function phaseTrade(pkgId, phaseIdx) {
  const def = PACKAGES[pkgId];
  const phase = def.phases[phaseIdx];
  return PHASES[phase]?.trade;
}

export function phaseTrades(phase) {
  return phase === 'OUT' ? ['earth', 'finish'] : [PHASES[phase]?.trade].filter(Boolean);
}

// 室外阶段是任选工种，不是要求两种队伍同时到场。
export function missingWorkTrade(state) {
  for (const [id, pkg] of Object.entries(state.packages)) {
    if (!canWork(state, id)) continue;
    const trades = phaseTrades(PACKAGES[id].phases[pkg.phaseIdx]);
    if (trades.length && !trades.some((trade) => {
      const crew = state.crews[trade];
      return crew.n > 0 || crew.incoming.some((team) => team.n > 0);
    })) return trades[0];
  }
  return null;
}

// 分配队伍和塔吊
// 返回 { assignments: { pkgId: { earth: n, structure: n, finish: n, cranes: n } } }
// 每栋楼另外记下玩家亲自指派了多少（directed）和自己找活的有多少（idle），
// 生产环节据此算效率：directed 满效率，idle 只有 DISPATCH_IDLE。
export function rotatePeers(ids, packages, day) {
  const order = [];
  for (let i = 0; i < ids.length;) {
    let end = i + 1;
    while (end < ids.length && packages[ids[end]].priority === packages[ids[i]].priority) end++;
    const first = i + (day - 1) % (end - i);
    order.push(...ids.slice(first,end), ...ids.slice(i,first));
    i = end;
  }
  return order;
}

export function allocate(state) {
  const assignments = {};
  const blank = () => ({ earth: 0, structure: 0, finish: 0, cranes: 0, directed: 0, idle: 0, cranesDirected: 0, cranesIdle: 0 });
  // 可用资源
  const available = {
    earth: state.crews.earth.n,
    structure: state.crews.structure.n,
    finish: state.crews.finish.n,
  };
  const plan = stormPlan(state);
  let cranesLeft = plan.all || plan.stopped ? 0 : Math.max(0, state.cranes.n - plan.secured.length);

  // 可施工的包，按"优先级档 → 包编号"排序
  const workable = Object.keys(PACKAGES)
    .filter((id) => canWork(state, id))
    .sort((a, b) => (PRIORITY_ORDER[state.packages[a].priority] - PRIORITY_ORDER[state.packages[b].priority]) || a.localeCompare(b));

  // 先满足玩家指派（locks）
  for (const id of workable) {
    const pkg = state.packages[id];
    const def = PACKAGES[id];
    const phase = def.phases[pkg.phaseIdx];
    const trades = phaseTrades(phase);
    let capLeft = def.cap[phase] || 0;
    for (const trade of trades) {
      const locked = Math.min(pkg.locks[trade] || 0, available[trade] || 0, capLeft);
      if (locked > 0) {
        const slot = assignments[id] || (assignments[id] = blank());
        slot[trade] += locked;
        slot.directed += locked;
        available[trade] -= locked;
        capLeft -= locked;
      }
    }
  }

  // 只轮换未指定的资源，不改变玩家锁定的先后顺序。
  const freeOrder = state.flags?.rollingDispatch && !state.flags.fixedBriefOrder ? rotatePeers(workable,state.packages,state.day) : workable;
  for (const id of freeOrder) {
    const pkg = state.packages[id];
    const def = PACKAGES[id];
    const phase = def.phases[pkg.phaseIdx];
    const trades = phaseTrades(phase);
    const cap = def.cap[phase] || 0;
    let capLeft = cap - trades.reduce((sum, trade) => sum + (assignments[id]?.[trade] || 0), 0);
    for (const trade of trades) {
      const want = Math.min(capLeft, available[trade] || 0);
      if (want > 0) {
        const slot = assignments[id] || (assignments[id] = blank());
        slot[trade] += want;
        slot.idle += want;
        available[trade] -= want;
        capLeft -= want;
      }
    }
  }

  // 塔吊分配：只给 ST/TR 阶段。先满足玩家指派的（pkg.craneLock），再按同样顺序分到需求数为止。
  const craneNeed = (id) => {
    const def = PACKAGES[id];
    const phase = def.phases[state.packages[id].phaseIdx];
    return (phase === 'ST' || phase === 'TR') && PHASES[phase]?.crane ? def.craneNeed || 0 : 0;
  };
  for (const id of workable) {
    const need = craneNeed(id);
    if (need === 0) continue;
    const want = Math.min(need, state.packages[id].craneLock || 0, cranesLeft);
    if (want > 0) {
      const slot = assignments[id] || (assignments[id] = blank());
      slot.cranes += want;
      slot.cranesDirected += want;
      cranesLeft -= want;
    }
  }
  for (const id of freeOrder) {
    const need = craneNeed(id);
    if (need === 0) continue;
    const slot = assignments[id] || (assignments[id] = blank());
    const got = Math.min(need - slot.cranes, cranesLeft);
    if (got > 0) {
      slot.cranes += got;
      slot.cranesIdle += got;
      cranesLeft -= got;
    }
  }

  return assignments;
}

// 计算某包的塔吊系数（03 §4）
export function craneCoeff(state, pkgId, got) {
  const def = PACKAGES[pkgId];
  const need = def.craneNeed || 0;
  if (need === 0) return 1;
  const base = 0.3 + 0.7 * Math.min(1, got / need);
  const chenAff = state.npcs.chen.aff;
  const chenMult = chenAff >= 60 ? 1.1 : chenAff <= -30 ? 0.8 : 1;
  return base * chenMult;
}
