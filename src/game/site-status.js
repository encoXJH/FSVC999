// src/game/site-status.js — 工地此刻的状态读数（纯函数，只读 state）
// 闲话、聊天都要问"工地现在怎么样"。口径放在一处，免得各处各算一套。
import { stormPlan } from './site-machinery.js';
import { PACKAGES } from './data/packages.js';
import { allocate, canWork } from './alloc.js';
import { SEMESTER_DAY } from './data/config.js';

export const BUILDING_PACKAGES = Object.keys(PACKAGES).filter((id) => id >= 'P02' && id <= 'P14');

// 和 effects.js 的 phaseWu 同一个口径（各包各阶段的工作量 + 变更增减）。
// 这里不能直接引用 effects.js：它经 commands.js 引用 npc.js，而 npc.js 又要引用本文件。
function wuOf(state, id, phase) {
  return Math.max(0, (PACKAGES[id].wu[phase] || 0) + (state.packages[id]?.wuDelta?.[phase] || 0));
}

function inPhase(state, phases) {
  return Object.entries(state.packages).filter(([id, pkg]) => !pkg.doneDay && phases.includes(PACKAGES[id].phases[pkg.phaseIdx]));
}

// 总进度（0–100 的整数）：已完成工作量 / 全部工作量
export function totalProgress(state) {
  return Math.round(preciseProgress(state));
}

export function preciseProgress(state) {
  let total = 0;
  let done = 0;
  for (const [id, def] of Object.entries(PACKAGES)) {
    for (const phase of def.phases) total += wuOf(state, id, phase);
    done += state.packages[id]?.wuDone || 0;
  }
  return total > 0 ? Math.min(1, done / total) * 100 : 0;
}

// 主体（含网架）已经做完的楼栋包数
export function toppedCount(state) {
  return BUILDING_PACKAGES.filter((id) => {
    const pkg = state.packages[id];
    const def = PACKAGES[id];
    const last = def.phases.includes('TR') ? def.phases.indexOf('TR') : def.phases.indexOf('ST');
    return pkg.doneDay || pkg.phaseIdx > last;
  }).length;
}

// 正在做外装的楼栋包数
export function facadeCount(state) {
  const assignments = allocate(state);
  return inPhase(state, ['FA']).filter(([id]) => assignments[id]?.finish > 0).length;
}

// 剩余工作量最大的未完成包（关键线路）
export function criticalPackage(state) {
  let best = null;
  let most = 0;
  for (const id of Object.keys(PACKAGES)) {
    const pkg = state.packages[id];
    if (!pkg || pkg.doneDay) continue;
    const left = PACKAGES[id].phases.reduce((sum, phase) => sum + wuOf(state, id, phase), 0) - (pkg.wuDone || 0);
    if (left > most) { most = left; best = id; }
  }
  return best;
}

// 缺塔吊：正在做主体或网架、此刻能施工、分到的塔吊却不够的包（暂停中、等验收的楼不分塔吊，不算缺）。
// 返回 { total: 一共缺几台, first: 缺得最久的那个包的 id, lack: 它缺几台 }；不缺时 first 为 null
export function craneShortage(state) {
  if (stormPlan(state).restricted) return { total: 0, first: null, lack: 0 };
  const assignments = allocate(state);
  let total = 0;
  let first = null;
  let lack = 0;
  for (const [id, pkg] of Object.entries(state.packages)) {
    const phase = PACKAGES[id].phases[pkg.phaseIdx];
    if (pkg.doneDay || !['ST', 'TR'].includes(phase) || !canWork(state, id)) continue;
    const short = (PACKAGES[id].craneNeed || 0) - (assignments[id]?.cranes || 0);
    if (short <= 0) continue;
    total += short;
    if (first === null) { first = id; lack = short; }
  }
  return { total, first, lack };
}

// 租了却没分到活儿的塔吊台数
export function craneIdle(state) {
  if (stormPlan(state).restricted) return 0;
  const assignments = allocate(state);
  const used = Object.values(assignments).reduce((sum, a) => sum + (a.cranes || 0), 0);
  return Math.max(0, state.cranes.n - used);
}

// 开工以来出过的事故次数（轻、重、重大）
export function accidentCount(state) {
  return state.accidents.light + state.accidents.severe + state.accidents.major;
}

// 开学交付：离开学还有几天（过了就是负数）、宿舍和食堂平均完成百分之几。
// 口径和 ai/advisor.js 的规则 1 相同：宿舍取西北、C 形、东南三栋的平均，再和食堂平均。
export function schoolStatus(state) {
  const ratio = (id) => {
    const pkg = state.packages[id];
    if (!pkg) return 0;
    if (pkg.doneDay) return 1;
    const total = PACKAGES[id].phases.reduce((sum, phase) => sum + wuOf(state, id, phase), 0);
    return total > 0 ? Math.min(1, (pkg.wuDone || 0) / total) : 0;
  };
  const dorms = (ratio('P06') + ratio('P07') + ratio('P14')) / 3;
  return { days: SEMESTER_DAY - state.day, progress: Math.round((dorms + ratio('P09')) / 2 * 100) };
}
