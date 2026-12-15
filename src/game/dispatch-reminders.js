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

// 某个阶段用得上的工作面（塔吊是需求台数）。
function faceFor(def, phase, trade) {
  if (!phase) return 0;
  if (trade === 'crane') return (phase === 'ST' || phase === 'TR') && PHASES[phase].crane ? (def.craneNeed || 0) : 0;
  return phaseTrades(phase).includes(trade) ? (def.cap[phase] || 0) : 0;
}

// 这个工种用得上的工作面：此刻能施工的楼，外加"这一阶段一完就要用"的面：
//   等验收的楼——主体和网架完工后要等 15 天才能做外装，装饰队趁这几天提前进场是教程 G10 教的；
//   正在施工、但这一阶段用不上这个工种的楼——楼还在开挖（下一步是基础）时，结构队马上要用；
//   正在做基础（下一步是主体）时，塔吊马上要用。
// 不算这些面，就会把教程教的提前招人报成"多出来"，按钮一点就亏钱。
export function idleFaces(state, trade, assignments = allocate(state)) {
  let total = openFaces(state, trade, assignments).total;
  for (const [id, def] of Object.entries(PACKAGES)) {
    const pkg = state.packages[id];
    if (pkg.doneDay || pkg.priority === 'paused') continue;
    const nextFace = faceFor(def, def.phases[pkg.phaseIdx + 1], trade);
    if (nextFace <= 0) continue;
    if (pkg.wait > 0 || (canWork(state, id) && faceFor(def, def.phases[pkg.phaseIdx], trade) <= 0)) total += nextFace;
  }
  return total;
}

// 提醒的门槛：连续多出来这么多天才说（单位：天）。两种情况：
//   以后还用得上——按"退掉再招回来"的路费折算：进场费 + 退场费，再加路上 5 天的日费。
//     结构队 12.5 天、装饰队 11.7 天、土方队 11.3 天、塔吊 43.3 天（塔吊日租低，空转一个多月才回本）。
//     没超过这个天数就退，过几天又要用，白花路费。
//   眼下和下一步都用不上了——3 天（留出反应时间）。
// 依据写在 03-DATA §8；改这里的 3 之前先看 PROGRESS 里"闲置提醒"的实测。
const roundTripDays = (trade) => (TRADES[trade].hireCost + TRADES[trade].dismissCost) / TRADES[trade].dailyCost + TRADES[trade].arriveDays;
const IDLE_ALL_DONE_DAYS = 3;
const IDLE_TRADES = ['structure', 'crane', 'finish', 'earth'];

// 多出来的队伍和塔吊：在场数超过用得上的工作面（塔吊是需求台数），多出来的部分没活干却照付日费。
// 这是玩家资金转负最常见的原因：引导条按工作面补人，工作面只增不减，队伍越堆越多。
// 返回此刻该提醒的工种列表 [{ trade, faces, have, extra, cost }]，按每天白花的钱从多到少排；没有就返回空数组。
// 记账按"天"算（state.idleWatch[trade] = { since, days, day }），和界面刷新次数、速度档位无关。
// 只有真的多出来过才写这个字段：没有闲置的对局存档形状不变。
export function idleNotices(state, assignments = allocate(state)) {
  if (state.phase !== 'play') return [];
  const found = [];
  for (const trade of IDLE_TRADES) {
    const crew = crewOf(state, trade);
    const faces = idleFaces(state, trade, assignments);
    const extra = crew.n - faces;
    if (extra <= 0) {
      if (state.idleWatch?.[trade]) delete state.idleWatch[trade];
      continue;
    }
    const watch = ((state.idleWatch ||= {})[trade] ||= { since: state.day, days: 0, day: 0 });
    if (watch.day !== state.day) { watch.days++; watch.day = state.day; }
    if (watch.days < (faces > 0 ? roundTripDays(trade) : IDLE_ALL_DONE_DAYS)) continue;
    found.push({ trade, faces, have: crew.n, extra, cost: Math.round(extra * TRADES[trade].dailyCost * 10) / 10 });
  }
  return found.sort((a, b) => b.cost - a.cost);
}

export function idleStillCurrent(state, notice) {
  const crew = crewOf(state, notice.trade);
  if (state.phase !== 'play' || !crew?.n || crew.n !== notice.have || notice.extra < 1) return false;
  return crew.n - idleFaces(state,notice.trade) === notice.extra;
}
