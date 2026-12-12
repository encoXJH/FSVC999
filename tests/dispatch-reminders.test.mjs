// 调度提醒（dispatch-reminders.js）：只报工地上此刻的实际数字——工作面、已有、在途、还缺
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDispatchReminder, openFaces } from '../src/game/dispatch-reminders.js';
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
