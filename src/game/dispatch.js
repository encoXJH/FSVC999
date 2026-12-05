// src/game/dispatch.js — 工地调度（T24）：把队伍和塔吊指派给工作面的规则
// 纯函数：只通过 commands.execute 下指令，不读随机数、DOM 或时钟。
// 托管（李工）和测试机器人共用同一套指派逻辑，玩家在界面上是手动一条条指派。
import { PACKAGES } from './data/packages.js';
import { execute } from './commands.js';
import { canWork, phaseTrades } from './alloc.js';

const PRIORITY_RANK = { high: 0, normal: 1, low: 2, paused: 3 };
const CREW_TRADES = ['earth', 'structure', 'finish'];
const LOCK_MAX = 5;   // commands.js 对单条指派的上限

// 可施工的包按"优先级档 → 最接近完工"排序：先把手头的楼干完，阶段交接和前置解锁更早，
// 里程碑（要求一批楼全部完成）不会被拖成长尾。
function workOrder(state) {
  const rank = (id) => {
    const pkg = state.packages[id];
    const phaseId = PACKAGES[id].phases[pkg.phaseIdx];
    return (PACKAGES[id].wu[phaseId] || 0) - pkg.prog;
  };
  return Object.keys(PACKAGES)
    .filter((id) => canWork(state, id))
    .sort((a, b) => (PRIORITY_RANK[state.packages[a].priority] - PRIORITY_RANK[state.packages[b].priority])
      || (rank(a) - rank(b)) || a.localeCompare(b));
}

// 重新指派一遍：先清掉旧指派，再按顺序把每个工种的队伍分到各工作面上限，塔吊按需求分。
// 返回实际执行的指令数。
export function directWork(state) {
  const order = workOrder(state);
  const run = (command) => execute(state, command).ok;
  let count = 0;
  for (const id of Object.keys(PACKAGES)) {
    const locks = state.packages[id].locks;
    for (const trade of CREW_TRADES) {
      if ((locks[trade] || 0) > 0 && run({ op: 'lock', pkg: id, trade, n: 0 })) count++;
    }
  }
  for (const trade of CREW_TRADES) {
    let left = state.crews[trade].n;
    for (const id of order) {
      if (left <= 0) break;
      const phase = PACKAGES[id].phases[state.packages[id].phaseIdx];
      if (!phaseTrades(phase).includes(trade)) continue;
      const give = Math.min(PACKAGES[id].cap[phase] || 0, left, LOCK_MAX);
      if (give > 0 && run({ op: 'lock', pkg: id, trade, n: give })) { left -= give; count++; }
    }
  }
  let cranes = state.cranes.n;
  for (const id of order) {
    const phase = PACKAGES[id].phases[state.packages[id].phaseIdx];
    const need = (phase === 'ST' || phase === 'TR') ? PACKAGES[id].craneNeed || 0 : 0;
    const give = Math.min(need, cranes);
    if (run({ op: 'assign_crane', pkg: id, n: give })) count++;
    cranes -= give;
  }
  return count;
}

// 每隔几天重新排一次（玩家不会每天重排；托管每天调用时由调用方决定间隔）。
// 同一天只排一次：记在 state.flags._directDay 里。
export function directWorkIfDue(state, everyDays = 10) {
  if (state.flags._directDay === state.day) return 0;
  if (state.day !== 1 && state.day % everyDays !== 1) return 0;
  state.flags._directDay = state.day;
  return directWork(state);
}
