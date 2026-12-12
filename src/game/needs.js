// src/game/needs.js — 工地调度（T24）：每栋楼眼下的调度待办
// 纯函数：不碰 DOM、Three.js、时钟或随机数。界面只负责把结果画出来；这里不产生任何指令。
//
// 待办是"玩家指派后能得到好处"的地方，共三种（level）：
//   empty —— 这一阶段的工作面空着，没有该工种的队伍在干
//   short —— 主体/网架阶段分到的塔吊不够
//   idle  —— 有队伍在干，但都是自己找活的（只有 DISPATCH_IDLE 效率），指派后满效率
// 分配器会自动把队伍塞满工作面，所以"空面"和"有闲置"不会同时出现；
// 判断怎么补，看的是该工种在岗总数和闲置数（fix）：
//   hire   —— 这个工种一个队都没有，只能招（塔吊是 rent：要租）
//   assign —— 有闲置队伍，直接派
//   pull   —— 队伍都在别处干活，要从别处调
//   coming —— 队伍已经在路上，等进场就行（在场一个都没有，但不用再招）
// idle 类待办只有在有闲置队伍可派时才进列表，否则每栋在干的楼都会报一条，把真正的缺口挤掉。
import { PACKAGES, PHASES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { DISPATCH_TEXT as T } from './data/dispatch-text.js';
import { canWork, phaseTrades } from './alloc.js';

const CREW_TRADES = ['earth', 'structure', 'finish'];
const PRIORITY_RANK = { high: 0, normal: 1, low: 2, paused: 3 };
const LEVEL_RANK = { empty: 0, short: 1, idle: 2 };
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

// 闲置资源：在岗总数减去已经分到各工作面的数量。返回 { earth, structure, finish, crane }。
export function idleResources(state, assignments) {
  const idle = { crane: state.cranes.n };
  for (const trade of CREW_TRADES) idle[trade] = state.crews[trade].n;
  for (const slot of Object.values(assignments || {})) {
    for (const trade of CREW_TRADES) idle[trade] -= slot[trade] || 0;
    idle.crane -= slot.cranes || 0;
  }
  for (const key of Object.keys(idle)) idle[key] = Math.max(0, idle[key]);
  return idle;
}

// 怎么补：先看在场有没有闲置（可派），再看是不是都在别处干活（从别处调），
// 再看是不是已经在路上（等进场）；都没有才要招人（塔吊是租）。只看"在场"会把在途的队伍说成"要招人"。
function fixFor(state, trade, idle) {
  const crew = trade === 'crane' ? state.cranes : state.crews[trade];
  if (idle > 0) return 'assign';
  if (crew.n > 0) return 'pull';
  if (crew.incoming.some((batch) => batch.n > 0)) return 'coming';
  return trade === 'crane' ? 'rent' : 'hire';
}

// 一个工程包当前最重要的那条待办；没有则返回 null（已完工、等验收、等前置工程、暂停中都不算）。
// 字段：kind（'crew' | 'crane'）、level、fix、have / directed / room、actionable、text。
// assignments 是分配器的结果，由调用方算好传进来（这里不重复计算）。
export function packageNeed(state, pkgId, assignments) {
  const pkg = state.packages[pkgId];
  const def = PACKAGES[pkgId];
  if (!pkg || !def || pkg.doneDay || pkg.wait > 0 || !canWork(state, pkgId)) return null;
  const phaseId = def.phases[pkg.phaseIdx];
  const assign = assignments?.[pkgId] || {};
  const idle = idleResources(state, assignments);
  const found = [];

  const trades = phaseTrades(phaseId);
  const cap = def.cap[phaseId] || 0;
  const onFace = trades.reduce((sum, trade) => sum + (assign[trade] || 0), 0);
  if (trades.length && onFace === 0) {
    // 工作面空着：报缺人。室外阶段土方队和装饰队都可以干，缺的是"人"不是某个工种——
    // 报能立刻补上的那个：有闲置队伍的（可派），其次是在场有队的（从别处调），都没有就报第一种（要招人）。
    const trade = trades.find((t) => idle[t] > 0) || trades.find((t) => state.crews[t].n > 0) || trades[0];
    found.push({
      id: pkgId, kind: 'crew', level: 'empty', trade, have: 0, directed: 0, room: cap,
      fix: fixFor(state, trade, idle[trade]), actionable: idle[trade] > 0,
      text: fill(T.need.empty, { trade: TRADES[trade].name }),
    });
  }
  for (const trade of trades) {
    const name = TRADES[trade].name;
    const have = assign[trade] || 0;
    if (have === 0) continue;
    const room = cap - onFace;
    // 指派数按"实际分到的"算：锁定 3 个但只有 2 个队时，这 2 个都算已指派
    const lock = pkg.locks?.[trade] || 0;
    const directed = lock > 0 ? Math.min(lock, have) : 0;
    if (directed < have) {
      found.push({
        id: pkgId, kind: 'crew', level: 'idle', trade, have, directed, room,
        fix: fixFor(state, trade, idle[trade]), actionable: idle[trade] > 0,
        text: fill(T.need.idle, { trade: name, directed, have }),
      });
    }
  }

  if (PHASES[phaseId]?.crane && (def.craneNeed || 0) > 0) {
    const got = assign.cranes || 0;
    if (got < def.craneNeed) {
      found.push({
        id: pkgId, kind: 'crane', level: 'short', have: got, directed: assign.cranesDirected || 0, room: def.craneNeed - got,
        fix: fixFor(state, 'crane', idle.crane), actionable: idle.crane > 0,
        text: fill(T.need.crane, { got, need: def.craneNeed }),
      });
    }
  }

  // 一栋楼可能同时缺人和缺塔吊：报最重要的一条（缺人 > 缺塔吊 > 未指派）
  found.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level]);
  return found[0] || null;
}

// 所有待办，按"缺人 > 缺塔吊 > 未指派"排序，同级按工程包优先级。
// idle 类只在有闲置队伍可派时才列入（见文件头）。只列前 limit 条。
export function listNeeds(state, assignments, { limit = 8, includeAll = false } = {}) {
  const needs = [];
  for (const id of Object.keys(PACKAGES)) {
    const need = packageNeed(state, id, assignments);
    if (need && (includeAll || need.level !== 'idle' || need.actionable)) needs.push(need);
  }
  needs.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level]
    || PRIORITY_RANK[state.packages[a.id].priority] - PRIORITY_RANK[state.packages[b.id].priority]
    || a.id.localeCompare(b.id));
  return needs.slice(0, limit);
}
