// 调度提醒（dispatch-reminders.js）：只报工地上此刻的实际数字——工作面、已有、在途、还缺
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDispatchReminder, idleNotices, idleFaces, openFaces } from '../src/game/dispatch-reminders.js';
import { FINANCE_TEXT } from '../src/game/data/finance-text.js';
import { canWork } from '../src/game/alloc.js';
import { createState } from '../src/game/state.js';
import { PACKAGES, PHASES } from '../src/game/data/packages.js';
import { TRADES } from '../src/game/data/trades.js';

function opening() {
  const state = createState(123);
  state.tutorial = { enabled: true, seen: [] };
  state.events.fired.E01 = 1;
  state.day = 2;
  return state;
}

// 把一个包摆到指定阶段（已开工）
function at(state, id, phase, prog = 10) {
  const pkg = state.packages[id];
  pkg.phaseIdx = PACKAGES[id].phases.indexOf(phase);
  pkg.prog = prog;
  pkg.startDay = pkg.startDay || 1;
  return pkg;
}

// 场平完成、10 个楼栋包都在开挖
function handedOver(day = 30) {
  const state = opening();
  state.day = day;
  state.packages.P01.doneDay = day - 1;
  for (const id of ['P02', 'P03', 'P06', 'P07', 'P08', 'P09', 'P11', 'P12', 'P13', 'P14']) at(state, id, 'EX');
  return state;
}

// 独立重算：此刻能施工、这个工种用得上的工作面（不调用 openFaces；室外阶段两边共用，这里按没被占算）
function facesOf(state, trade) {
  let total = 0;
  for (const [id, def] of Object.entries(PACKAGES)) {
    if (!canWork(state, id)) continue;
    const phase = def.phases[state.packages[id].phaseIdx];
    if (trade === 'crane') { if ((phase === 'ST' || phase === 'TR') && def.craneNeed) total += def.craneNeed; continue; }
    if (phase === 'OUT' || PHASES[phase].trade === trade) total += def.cap[phase] || 0;
  }
  return total;
}

test('开工提醒只在剧情结束后显示；数字是此刻的工作面、已有、在途和还缺', () => {
  const state = opening();
  state.events.active = 'E01';
  assert.equal(nextDispatchReminder(state), null);
  state.events.active = null;
  state.crews.earth.n = 1;
  state.crews.earth.incoming = [{ n: 2, arrive: 7 }];
  assert.deepEqual(nextDispatchReminder(state), { id: 'earth-start', trade: 'earth', faces: 4, have: 1, pending: 2, target: 4, missing: 1 });
  state.crews.earth.incoming.push({ n: 1, arrive: 7 });
  assert.equal(nextDispatchReminder(state), null, '在途算已有');
  state.tutorial.enabled = false;
  state.crews.earth.incoming = [];
  assert.equal(nextDispatchReminder(state), null);
});

test('场平刚完成、楼都还在开挖：提醒的是土方队；没有结构工作面就不提结构队', () => {
  const state = handedOver(30);
  state.crews.earth.n = 4;
  state.crews.structure.n = 4;
  const r = nextDispatchReminder(state);
  const faces = facesOf(state, 'earth');
  assert.equal(faces, 14, '10 个楼栋包的开挖工作面');
  assert.equal(r.id, 'earth-work');
  assert.equal(r.trade, 'earth');
  assert.deepEqual([r.faces, r.have, r.pending, r.target, r.missing], [faces, 4, 0, Math.min(faces, TRADES.earth.max), Math.min(faces, TRADES.earth.max) - 4]);
  // 旧规则在这里会说"结构队建议补到 6，还差 2"——此刻没有基础或主体工作面
  assert.equal(openFaces(state, 'structure').total, 0);
  assert.deepEqual(openFaces(state, 'earth'), { total: 14, fd: 0, st: 0 });
});

test('有楼进入基础、主体：提醒结构队和塔吊，数字是此刻的实际工作面，不按日历节点', () => {
  const state = handedOver(200);   // 旧规则在这一天会说"第 200 天扩编，结构队补到 8"
  state.crews.earth.n = 6;
  state.crews.structure.n = 1;
  at(state, 'P02', 'FD');
  let r = nextDispatchReminder(state);
  assert.equal(r.id, 'structure-start');
  assert.deepEqual([r.faces, r.have, r.missing], [PACKAGES.P02.cap.FD, 1, PACKAGES.P02.cap.FD - 1]);
  // 结构队够了：进主体之前不再提醒
  state.crews.structure.n = 3;
  assert.equal(nextDispatchReminder(state), null);
  // 教学主楼进主体：结构工作面 5 个、已有 3 个 → 还缺 2 个
  at(state, 'P02', 'ST');
  r = nextDispatchReminder(state);
  assert.equal(r.id, 'structure-st');
  assert.deepEqual([r.faces, r.have, r.missing], [PACKAGES.P02.cap.ST, 3, PACKAGES.P02.cap.ST - 3]);
  // 结构队够了：塔吊需求 4 台（不是旧规则写死的 10 台）
  state.crews.structure.n = 5;
  r = nextDispatchReminder(state);
  assert.equal(r.id, 'crane-start');
  assert.deepEqual([r.faces, r.have, r.missing], [PACKAGES.P02.craneNeed, 0, PACKAGES.P02.craneNeed]);
  assert.deepEqual(openFaces(state, 'structure'), { total: PACKAGES.P02.cap.ST, fd: 0, st: PACKAGES.P02.cap.ST });
  state.cranes.n = 4;
  assert.equal(nextDispatchReminder(state), null);
});

test('"暂不提醒"只隐藏当前这一条；之后别的工种缺人仍会提醒', () => {
  const state = handedOver(200);
  state.crews.earth.n = 6;
  state.crews.structure.n = 1;
  at(state, 'P02', 'FD');
  state.tutorial.dispatchDismissed = ['structure-start'];
  assert.equal(nextDispatchReminder(state), null);
  at(state, 'P02', 'ST');
  state.crews.structure.n = 5;
  assert.equal(nextDispatchReminder(state).id, 'crane-start');
  state.tutorial.dispatchDismissed.push('crane-start');
  assert.equal(nextDispatchReminder(state), null);
});

test('室外阶段：土方队和装饰队共用工作面；一边干着就不提醒另一边', () => {
  const state = opening();
  state.day = 760;
  state.packages.P01.doneDay = 29;
  state.flags.E21_done = true;
  for (const [id, pkg] of Object.entries(state.packages)) {
    if (id === 'P01') continue;
    if (id === 'P15' || id === 'P16') { at(state, id, 'OUT'); continue; }
    pkg.doneDay = 740; pkg.phaseIdx = PACKAGES[id].phases.length - 1; pkg.startDay = 100;
  }
  state.crews.earth.n = 4;
  state.crews.finish.n = 0;
  const faces = PACKAGES.P15.cap.OUT + PACKAGES.P16.cap.OUT;
  const r = nextDispatchReminder(state);
  assert.equal(r.trade, 'earth');
  // 土方队市场上限 6 个：8 个工作面、已有 4 个，还缺 2 个
  assert.deepEqual([r.faces, r.have, r.missing], [faces, 4, Math.min(faces, TRADES.earth.max) - 4]);
  assert.equal(openFaces(state, 'finish').total, faces - 4, '土方队占着的 4 个面不算给装饰队');
  // 土方队招到市场上限 6 个：8 个面里还剩 2 个没人，提醒的是装饰队还缺 2 个（剩下面数算给装饰队）
  state.crews.earth.n = 6;
  assert.equal(openFaces(state, 'earth').total, faces, '土方队自己的工作面不扣它自己占的');
  assert.equal(openFaces(state, 'finish').total, faces - 6, '土方队占着的 6 个面不算给装饰队');
  const left = nextDispatchReminder(state);
  assert.deepEqual([left.id, left.trade, left.faces, left.have, left.missing], ['finish-330', 'finish', faces - 6, 0, faces - 6]);
  // 两种队伍加起来把 8 个面干满了：不再提醒
  state.crews.finish.n = 2;
  assert.equal(nextDispatchReminder(state), null);
});

test('暂停中、等验收的楼不算工作面', () => {
  const state = handedOver(200);
  state.crews.earth.n = 6;
  state.crews.structure.n = 5;
  at(state, 'P02', 'ST');
  assert.equal(nextDispatchReminder(state).id, 'crane-start');
  state.packages.P02.priority = 'paused';
  assert.equal(nextDispatchReminder(state), null);
  state.packages.P02.priority = 'normal';
  state.packages.P02.wait = 5;
  assert.equal(nextDispatchReminder(state), null);
});

test('在途的队伍算已有：提醒的"还缺"扣掉在途', () => {
  const state = handedOver(30);
  state.crews.earth.n = 0;
  state.crews.earth.incoming = [{ n: 3, arrive: 35 }];
  const r = nextDispatchReminder(state);
  assert.deepEqual([r.have, r.pending, r.target, r.missing], [0, 3, 6, 3]);
});

// 闲置提醒（idleNotices）：在场数超过用得上的工作面才报；按"天"连续计数；退掉之后不再报
// 门槛按"退掉再招回来"的路费折算：结构队 12.5 天、装饰队 11.7 天、土方队 11.3 天、塔吊 43.3 天；以后完全没活了 3 天。
const roundTrip = (trade) => (TRADES[trade].hireCost + TRADES[trade].dismissCost) / TRADES[trade].dailyCost + TRADES[trade].arriveDays;
// 每天问一次（和游戏里一样）：返回每天的结果，第 1 天在数组第一位
// 只剩教学主楼在做主体，其余楼栋都已完工：结构工作面 5 个、塔吊需求 4 台
// （楼还在开挖时，基础的面算结构队"下一步用得上"，所以要多出来得把其余楼栋都做完）
function onlyMain(state) {
  for (const [id, pkg] of Object.entries(state.packages)) {
    if (id === 'P01' || id === 'P02') continue;
    pkg.doneDay = state.day - 1; pkg.phaseIdx = PACKAGES[id].phases.length - 1; pkg.prog = 0; pkg.wait = 0; pkg.priority = 'normal'; pkg.pausedUntil = 0;
  }
  at(state, 'P02', 'ST');
  return state;
}
const first = (state) => idleNotices(state)[0] || null;   // 排第一的那条提醒
const daily = (state, n, fn = first) => { const out = []; for (let i = 0; i < n; i++) { out.push(fn(state)); state.day++; } return out; };
const askDays = (state, n, fn = first) => daily(state, n, fn).at(-1);

test('闲置提醒：按天计数；同一天问多少次都只算一天', () => {
  const state = onlyMain(handedOver(200));
  assert.deepEqual([idleFaces(state, 'structure'), idleFaces(state, 'crane')], [PACKAGES.P02.cap.ST, PACKAGES.P02.craneNeed], '场景自检');
  state.crews.structure.n = 8;                  // 多出 3 个
  for (let i = 0; i < 30; i++) assert.equal(first(state), null, '第 1 天：问 30 次都不报（界面每秒刷新 10 次）');
  const log = daily(state, Math.ceil(roundTrip('structure')) + 2);
  const firstNotice = log.findIndex(Boolean);
  assert.equal(firstNotice, Math.ceil(roundTrip('structure')) - 1, `第 ${Math.ceil(roundTrip('structure'))} 天第一次报（此前都不报）`);
  const notice = log[firstNotice];
  assert.equal(notice.trade, 'structure');
  assert.deepEqual([notice.faces, notice.have, notice.extra], [PACKAGES.P02.cap.ST, 8, 8 - PACKAGES.P02.cap.ST]);
  assert.equal(notice.cost, Math.round((8 - PACKAGES.P02.cap.ST) * TRADES.structure.dailyCost * 10) / 10);
  // 退到工作面以内：不再报，记账也清掉
  state.crews.structure.n = PACKAGES.P02.cap.ST;
  assert.equal(first(state), null);
  assert.equal(state.idleWatch?.structure, undefined);
});

test('闲置提醒：几种工种都多出来时都报，按每天白花的钱从多到少排', () => {
  const state = onlyMain(handedOver(200));
  state.crews.structure.n = 8;                  // 多出 3 个：每天 6 万
  state.cranes.n = 9;                           // 多出 5 台：每天 3 万
  const list = askDays(state, Math.ceil(roundTrip('crane')), idleNotices);   // 每天问一次；塔吊的路费折算天数最长
  assert.deepEqual(list.map((n) => n.trade), ['structure', 'crane']);
  assert.deepEqual([list[1].faces, list[1].have, list[1].extra, list[1].cost], [PACKAGES.P02.craneNeed, 9, 9 - PACKAGES.P02.craneNeed, 3]);
  assert.equal(first(state).trade, 'structure', '排第一的是每天白花得最多的');
});

test('闲置提醒：以后完全没活了的队伍 3 天就报（不等路费折算的十几天）', () => {
  const state = opening();
  state.day = 760;
  state.packages.P01.doneDay = 29;
  // 楼栋全部完工，室外工程还没解锁（E21 没处理）：土方队 4 个全闲着
  for (const [id, pkg] of Object.entries(state.packages)) {
    if (id === 'P01') continue;
    pkg.doneDay = 740; pkg.phaseIdx = PACKAGES[id].phases.length - 1; pkg.startDay = 100;
  }
  state.crews.earth.n = 4;
  assert.equal(idleFaces(state, 'earth'), 0, '场景自检：室外工程确实还没解锁');
  assert.equal(askDays(state, 2), null, '第 1、2 天不报');
  const idle = askDays(state, 1);
  assert.equal(idle.trade, 'earth');
  assert.deepEqual([idle.faces, idle.have, idle.extra, idle.cost], [0, 4, 4, 4 * TRADES.earth.dailyCost]);
  // 室外工程解锁后有了工作面（8 个，4 个队正好够用）：当天就不再报
  state.flags.E21_done = true;
  for (const id of ['P15', 'P16']) state.packages[id].doneDay = null;
  at(state, 'P15', 'OUT');
  at(state, 'P16', 'OUT');
  assert.equal(idleFaces(state, 'earth'), PACKAGES.P15.cap.OUT + PACKAGES.P16.cap.OUT, '场景自检：室外工程确实能施工');
  assert.equal(first(state), null);
});

test('闲置提醒：等验收的楼下一步要用到的面算用得上（装饰队提前进场是教程教的，不报多出来）', () => {
  const state = handedOver(200);
  state.crews.earth.n = 6;
  state.crews.structure.n = 5;
  at(state, 'P02', 'ST');
  state.packages.P02.wait = 15;                 // 主体完工，等 15 天验收，之后是外装
  state.crews.finish.n = PACKAGES.P02.cap.FA;   // 装饰队按教程提前进场
  assert.equal(openFaces(state, 'finish').total, 0, '此刻没有外装能施工');
  assert.equal(idleFaces(state, 'finish'), PACKAGES.P02.cap.FA, '等验收的楼下一步是外装：算用得上');
  assert.equal(daily(state, 30, idleNotices).some((list) => list.some((n) => n.trade === 'finish')), false, '这 30 天里任何一天都不报装饰队');
  // 楼还在开挖（下一步是基础）时，基础的面算结构队"下一步用得上"：教程让提前招的结构队不会被报成多出来
  const early = handedOver(60);
  early.crews.earth.n = 6;
  early.crews.structure.n = 4;
  const fdFaces = ['P02', 'P03', 'P06', 'P07', 'P08', 'P09', 'P11', 'P12', 'P13', 'P14'].reduce((sum, id) => sum + PACKAGES[id].cap.FD, 0);
  assert.equal(idleFaces(early, 'structure'), fdFaces);
  assert.equal(daily(early, 30, idleNotices).some((list) => list.some((n) => n.trade === 'structure')), false, '这 30 天里任何一天都不报结构队');
  // 塔吊要等主体才用得上：开挖阶段租的塔吊，过几天会报多出来
  early.cranes.n = 2;
  assert.equal(idleFaces(early, 'crane'), 0);
  assert.equal(first(early), null, '第 1 天不报');
  assert.equal(askDays(early, 2), null, '第 2、3 天不报');
  assert.equal(askDays(early, 1).trade, 'crane', '第 4 天报塔吊');
});

test('闲置提醒：提醒文案在数据里，占位符全部替换', () => {
  const state = onlyMain(handedOver(200));
  state.crews.structure.n = 8;
  const idle = askDays(state, Math.ceil(roundTrip('structure')));
  const text = FINANCE_TEXT.idle[idle.trade].replace(/\{(\w+)\}/g, (_, key) => ({ faces: idle.faces, have: idle.have, n: idle.extra, cost: idle.cost })[key]);
  assert.doesNotMatch(text, /[{}]/);
  assert.match(text, new RegExp(`多出 ${idle.extra} 个`));
  assert.match(text, new RegExp(`每天白花 ${idle.cost} 万`));
  // 提醒挂在外层：FINANCE_TEXT.idle 必须存在（曾经挂错到 radio 里，触发时抛错、整局被错误面板停住）
  assert.equal(typeof FINANCE_TEXT.idle, 'object');
  for (const trade of ['earth', 'structure', 'finish', 'crane']) assert.equal(typeof FINANCE_TEXT.idle[trade], 'string');
});
