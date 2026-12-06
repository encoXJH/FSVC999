// tests/sim.test.mjs — 模拟核心测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { runBot } from './helpers/bot.mjs';
import { applyEffect, parseEffect } from '../src/game/effects.js';
import { computeScore } from '../src/game/scoring.js';
import { applyChoice, enqueue } from '../src/game/events.js';
import { progressPayment } from '../src/game/economy.js';
import { finalSettlement } from '../src/game/scoring.js';

test('1200 days random bot produces no NaN', () => {
  const state = createState(42);
  // 简单随机策略：每 30 天招一队
  for (let d = 0; d < 1200 && state.phase === 'play'; d++) {
    if (state.day % 30 === 1) {
      const trades = ['earth', 'structure', 'finish'];
      const t = trades[Math.floor(Math.random() * 3)];
      if (state.crews[t].n < 10) {
        state.cash -= 10;
        state.crews[t].incoming.push({ arrive: state.day + 5, n: 1 });
      }
    }
    stepDay(state);
    assert.ok(!Number.isNaN(state.cash), `cash NaN at day ${state.day}`);
    assert.ok(!Number.isNaN(state.metrics.morale), `morale NaN at day ${state.day}`);
    assert.ok(!Number.isNaN(state.metrics.quality), `quality NaN at day ${state.day}`);
  }
});

test('prereq dependencies are respected', () => {
  const state = createState(1);
  // P02 需要 P01 完成
  state.crews.structure.n = 10;
  state.crews.earth.n = 4;
  // P01 未完成时，P02 不应该被分配
  let assignments = null;
  // 通过 stepDay 间接验证：P02 的 prog 应该保持 0
  for (let i = 0; i < 10; i++) stepDay(state);
  assert.equal(state.packages.P02.prog, 0, 'P02 should not start before P01 done');
});

test('milestone M1 triggers when all FD done', () => {
  const state = createState(1);
  // 手动设置所有建筑包 FD 完成
  const buildingPkgs = ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14'];
  for (const id of buildingPkgs) {
    const def = PACKAGES[id];
    const fdIdx = def.phases.indexOf('FD');
    state.packages[id].phaseIdx = fdIdx + 1;
    state.packages[id].startDay = 10;
  }
  state.packages.P01.doneDay = 1;
  stepDay(state);
  assert.ok(state.milestones.M1.done, 'M1 should be done');
  assert.ok(state.milestones.M1.onTime, 'M1 should be on time (day 2)');
});

test('progress payment every 30 days', () => {
  const state = createState(1);
  state.packages.P01.doneDay = 1;
  state.crews.structure.n = 10;
  state.crews.earth.n = 4;
  state.cranes.n = 10;
  const cashBefore = state.cash;
  for (let i = 0; i < 30; i++) stepDay(state);
  // 第 30 天应该有进度款
  assert.ok(state.received > 15204 - 3000, `should have received progress payment, got ${state.received}`);
});

test('58 buildings mapped to packages', async () => {
  const { validateCoverage } = await import('../src/game/data/packages.js');
  const r = validateCoverage();
  assert.ok(r.ok, r.error);
  assert.ok(r.uncovered.length === 0, `uncovered: ${r.uncovered.join(', ')}`);
});

function producingState(seed = 1, day = 100, phase = 'ST') {
  const s = createState(seed);
  s.day = day;
  s.events.lastRandomDay = day;
  s.weatherOverride = [{ type: day === 368 ? 'humid' : day === 290 ? 'cold' : day === 500 ? 'heat' : 'sunny', until: day }];
  for (const [id, p] of Object.entries(s.packages)) p.doneDay = id === 'P02' ? null : 1;
  const p = s.packages.P02;
  p.phaseIdx = PACKAGES.P02.phases.indexOf(phase);
  p.startDay = 1;
  p.prog = 10;
  p.wuDone = 100;
  p.qSum = 0;
  if (phase === 'FA') s.crews.finish.n = 5;
  else s.crews.structure.n = 5;
  if (phase === 'ST') s.cranes.n = 4;
  return s;
}

test('prod/prodPkg/crane/mat/acc 修正实际进入每日模拟', () => {
  const base = producingState(12);
  const modified = producingState(12);
  for (const text of ['prod structure ×0.5 1d', 'prodPkg P02 ×0.5 1d', 'prod crane ×0.5 1d', 'mat ×1.2 1d', 'acc ×1000000 1d']) {
    applyEffect(modified, parseEffect(text));
  }
  stepDay(base);
  const outputs = stepDay(modified);
  assert.ok(Math.abs(modified.packages.P02.prog - (10 + (base.packages.P02.prog - 10) * 0.125)) < 1e-9);
  const baseUnitCost = base.spent.material / (base.packages.P02.prog - 10);
  const modifiedUnitCost = modified.spent.material / (modified.packages.P02.prog - 10);
  assert.ok(Math.abs(modifiedUnitCost / baseUnitCost - 1.2) < 1e-9);
  assert.ok(outputs.some((o) => o.type === 'accident'), '高倍率事故修正应参与判定');
});

test('生产与天气持续效果按标注天数失效', () => {
  const s = producingState(13);
  applyEffect(s, parseEffect('prod structure ×0.5 2d'));
  applyEffect(s, parseEffect('weather sunny 2d'));
  assert.equal(s.prodModifiers[0].until, s.day + 1);
  assert.equal(s.weatherOverride.at(-1).until, s.day + 1);
  stepDay(s);
  stepDay(s);
  assert.equal(s.prodModifiers.length, 1);
  assert.equal(s.weatherOverride.length, 1);
  stepDay(s);
  assert.equal(s.prodModifiers.length, 0);
  assert.equal(s.weatherOverride.length, 0);
});

test('限时政策到期恢复，欠薪天数递增且恢复足额时补发', () => {
  const s = createState(13);
  applyEffect(s, parseEffect('policy shift=overtime 2d'));
  stepDay(s);
  assert.equal(s.policies.shift, 'overtime');
  stepDay(s);
  assert.equal(s.policies.shift, 'overtime');
  stepDay(s);
  assert.equal(s.policies.shift, 'normal');

  const wages = createState(14);
  wages.crews.earth.n = 1;
  wages.policies.wages = 'delay';
  stepDay(wages);
  assert.equal(wages.wagesOwedDays, 1);
  assert.ok(wages.wagesOwed > 0);
  const owed = wages.wagesOwed;
  wages.policies.wages = 'ontime';
  stepDay(wages);
  assert.equal(wages.wagesOwed, 0);
  assert.equal(wages.wagesOwedDays, 0);
  assert.ok(wages.spent.labor >= owed);
});

test('防暑、除湿和寒潮保温按 03 改变效率及质量', () => {
  const heat = producingState(15, 500, 'ST');
  const heatProtected = producingState(15, 500, 'ST');
  heatProtected.emergency.heatUntil = 530;
  stepDay(heat);
  stepDay(heatProtected);
  assert.ok(Math.abs((heatProtected.packages.P02.prog - 10) / (heat.packages.P02.prog - 10) - 0.95 / 0.85) < 1e-9);
  assert.ok(heatProtected.metrics.morale - heat.metrics.morale > 3);
  assert.ok(heatProtected.metrics.safety > heat.metrics.safety);

  const humid = producingState(16, 368, 'FA');
  const dehumid = producingState(16, 368, 'FA');
  dehumid.emergency.dehumid = true;
  stepDay(humid);
  stepDay(dehumid);
  assert.ok(Math.abs((dehumid.packages.P02.prog - 10) / (humid.packages.P02.prog - 10) - 0.7) < 1e-9);
  const humidQ = humid.packages.P02.qSum / (humid.packages.P02.prog - 10);
  const dehumidQ = dehumid.packages.P02.qSum / (dehumid.packages.P02.prog - 10);
  assert.ok(Math.abs(dehumidQ - humidQ - 10) < 1e-9);

  const cold = producingState(17, 290, 'ST');
  const cured = producingState(17, 290, 'ST');
  cured.emergency.winterCure = true;
  stepDay(cold);
  stepDay(cured);
  const coldQ = cold.packages.P02.qSum / (cold.packages.P02.prog - 10);
  const curedQ = cured.packages.P02.qSum / (cured.packages.P02.prog - 10);
  assert.ok(Math.abs(curedQ - coldQ - 4) < 1e-9);
});

test('台风只在登陆日结算，全面防台无损失', () => {
  const full = createState(18);
  full.day = 150;
  full.flags.typhoon1 = 'full';
  const fullCash = full.cash;
  const outputs = stepDay(full);
  assert.equal(full.stats.typhoonDamage, 0);
  // 台风本身不扣钱（只剩当天 7.5 的管理费）；如果当天抽中了随机小事，它的费用照常结算
  const autoSpent = Object.keys(full.events.fired).filter((id) => id.startsWith('R')).length ? full.spent.event : 0;
  assert.equal(full.cash, fullCash - 7.5 - autoSpent);
  assert.ok(outputs.some((o) => o.type === 'typhoon' && o.loss === 0));
  assert.equal(full.facts.length, 1);
  assert.ok(!stepDay(full).some((o) => o.type === 'typhoon'));

  const none = createState(18);
  none.day = 150;
  none.flags.typhoon1 = 'none';
  const lossOutputs = stepDay(none);
  const settlement = lossOutputs.find((o) => o.type === 'typhoon');
  assert.ok(settlement.loss >= 300 && settlement.loss <= 800);
  assert.equal(none.stats.typhoonDamage, settlement.loss);
});

test('暴雨塌方可用 pumpUntil 免除', () => {
  const exposed = createState(19);
  const pumped = createState(19);
  for (const s of [exposed, pumped]) {
    s.day = 100;
    for (const [id, p] of Object.entries(s.packages)) p.doneDay = id === 'P02' ? null : 1;
    s.packages.P02.phaseIdx = 0;
    s.packages.P02.prog = 20;
    s.packages.P02.wuDone = 20;
    s.stats.wuDone = 20;
  }
  pumped.emergency.pumpUntil = 999;
  let collapsed = false;
  for (let i = 0; i < 100 && !collapsed; i++) {
    for (const s of [exposed, pumped]) {
      s.events.lastRandomDay = s.day;
      s.weatherOverride = [{ type: 'storm', until: s.day }];
      stepDay(s);
    }
    collapsed = exposed.accidents.light > 0;
  }
  assert.equal(collapsed, true, '测试种子应在暴雨中实际出现一次塌方');
  assert.equal(pumped.accidents.light, 0);
  assert.equal(pumped.packages.P02.prog, 20);
});

test('第 1199 天当天失败且统计日不再偏到 1200', () => {
  const s = createState(20);
  s.day = 1198;
  assert.ok(!stepDay(s).some((o) => o.type === 'failed'));
  assert.equal(s.day, 1199);
  const outputs = stepDay(s);
  assert.equal(s.phase, 'failed');
  assert.equal(s.day, 1199);
  assert.equal(s.acc.days, 2);
  assert.ok(outputs.some((o) => o.type === 'failed' && o.cause === 'overday'));
  assert.equal(computeScore(s).duration, 0);
});

test('室外阶段没有土方队时可由装饰队完成生产', () => {
  const s = createState(21);
  s.day = 800;
  s.events.lastRandomDay = 800;
  s.events.fired.E20 = 700;
  s.events.fired.E21 = 700;
  s.weatherOverride = [{ type: 'sunny', until: 800 }];
  for (const [id, pkg] of Object.entries(s.packages)) pkg.doneDay = id === 'P15' ? null : 1;
  s.flags.E21_done = true;
  s.packages.P15.startDay = 700;
  s.crews.finish.n = 3;
  stepDay(s);
  assert.ok(s.packages.P15.prog > 0);
  assert.ok(s.packages.P15.wuDone > 0);
});

test('生产与完工使用变更后的阶段工作量', () => {
  const s = producingState(21, 100, 'FA');
  s.packages.P02.prog = 640;
  applyEffect(s, parseEffect('wu P02.FA +60'));
  stepDay(s);
  assert.equal(s.packages.P02.doneDay, null);
  assert.ok(s.packages.P02.prog > 640 && s.packages.P02.prog < 695);
  s.packages.P02.prog = 694;
  s.weatherOverride = [{ type: 'sunny', until: s.day }];
  stepDay(s);
  assert.equal(s.packages.P02.doneDay, s.day - 1);
});

test('每日质量重算不重复叠加 qualityAdj', () => {
  const s = createState(22);
  s.packages.P01.wuDone = 1;
  s.packages.P01.qSum = 78;
  s.stats.wuDone = 1;
  applyEffect(s, parseEffect('quality +2'));
  stepDay(s);
  assert.equal(s.metrics.qualityAdj, 2);
  assert.equal(s.metrics.quality, 80);
});

test('weather 效果覆盖剧本天气并进入当日模拟', () => {
  const s = createState(23);
  s.day = 189;
  applyEffect(s, parseEffect('weather sunny 1d'));
  stepDay(s);
  assert.equal(s.weather.today.type, 'sunny');
});

test('竣工验收记录实际通过日，自查和整改不会被跳过', () => {
  function completed(seed, quality, trust = 60) {
    const s = createState(seed);
    s.day = 800;
    s.metrics.trust = trust;
    s.metrics.quality = quality;
    // 完工的包要有真实的工程量和质量账，展示质量才会等于设定值
    for (const pkg of Object.values(s.packages)) { pkg.doneDay = 800; pkg.wuDone = 100; pkg.qSum = quality * 100; }
    s.stats.wuDone = 1600;
    // 第 800 天的工地，M1/M2 早已完成：否则逾期会每天扣信任，干扰验收场景
    s.milestones.M1 = { done: true, day: 300, onTime: true };
    s.milestones.M2 = { done: true, day: 560, onTime: true };
    s.events.active = 'E26';
    return s;
  }
  // 质量和信任都达标：当场通过，竣工日就是验收日
  const clean = completed(29, 70, 80);
  assert.ok(applyChoice(clean, 'E26', 'A').ok);
  assert.equal(clean.flags.E26_passed, true);
  stepDay(clean);
  assert.equal(clean.milestones.M4.day, 800);

  // 质量低于 70：验收不通过，每轮整改把各包质量提高 3 点、扣 300 万，20 天后复核；到 75 才通过
  const rectification = completed(30, 69, 80);
  assert.ok(applyChoice(rectification, 'E26', 'A').ok);
  assert.equal(rectification.flags.E26_passed, false);
  assert.deepEqual(rectification.flags.E26_hold.reasons, ['quality']);
  assert.equal(rectification.flags.E26_passDay, 820);
  assert.equal(rectification.spent.event, 300);
  stepDay(rectification);
  assert.equal(rectification.milestones.M4.done, false, '没到复核日不能竣工');
  rectification.day = 820;
  stepDay(rectification);
  assert.equal(rectification.flags.E26_passed, false, '72 分还没到 75');
  rectification.day = 840;
  stepDay(rectification);
  assert.equal(rectification.flags.E26_passed, true);
  assert.equal(rectification.milestones.M4.day, 840);

  // 信任低于 30：建设方不签字；玩家在 E26R 里连续选"逐项返工"把信任补回来后，那一轮复核才通过
  const untrusted = completed(33, 80, 15);
  assert.ok(applyChoice(untrusted, 'E26', 'A').ok);
  assert.deepEqual(untrusted.flags.E26_hold.reasons, ['trust']);
  stepDay(untrusted);
  assert.equal(untrusted.milestones.M4.done, false);
  assert.equal(untrusted.events.queue.includes('E26R') || untrusted.events.active === 'E26R', true, '验收不通过时给出整改选择');
  // 用规则层自己的入队激活 E26R，和游戏里的路径一致；事件队列里别的待答事件先清掉
  const answerRemedy = (key) => {
    untrusted.events.active = null;
    untrusted.events.queue = untrusted.events.queue.filter((id) => id !== 'E26R');
    enqueue(untrusted, 'E26R');
    untrusted.events.lastDay = untrusted.day - 1;
    return applyChoice(untrusted, 'E26R', key);
  };
  assert.ok(answerRemedy('A').ok);
  assert.equal(untrusted.metrics.trust, 21, '第一次返工 +6');
  untrusted.day = 820;
  stepDay(untrusted);
  assert.equal(untrusted.flags.E26_passed, false, '21 分还不够');
  assert.equal(untrusted.metrics.trust, 21, '复核不会自动加分，信任只能靠自己的选择补回来');
  assert.equal(untrusted.events.queue.includes('E26R') || untrusted.events.active === 'E26R', true, '每一轮复核都再给一次整改选择');
  // 把问题推给分包：信任丢 10 点，并且打断"连续返工"
  assert.ok(answerRemedy('B').ok);
  assert.equal(untrusted.metrics.trust, 11);
  untrusted.day = 840;
  stepDay(untrusted);
  assert.equal(untrusted.flags.E26_passed, false);
  // 只请李工说明：信任小幅 +3，连续返工的记录不变
  assert.ok(answerRemedy('C').ok);
  assert.equal(untrusted.metrics.trust, 14);
  assert.equal(untrusted.flags._remedyStreak, 0, '说明不打断、也不累计连续返工');
  untrusted.day = 860;
  stepDay(untrusted);
  assert.equal(untrusted.flags.E26_passed, false);
  // 之后连续返工：+6 / +12（连续次数从 0 重新算），到 ≥ 30 的那次复核才通过
  const gained = [];
  for (let round = 0; round < 8 && !untrusted.flags.E26_passed; round++) {
    const before = untrusted.metrics.trust;
    assert.ok(answerRemedy('A').ok);
    gained.push(untrusted.metrics.trust - before);
    untrusted.day += 20;
    stepDay(untrusted);
  }
  assert.deepEqual(gained, [6, 12], '连续返工才涨信任：第二轮比第一轮多');
  assert.equal(untrusted.metrics.trust, 32);
  assert.equal(untrusted.flags.E26_passed, true);

  // 自查一周：先停工 7 天，第 7 天才验收
  const selfCheck = completed(31, 80, 80);
  assert.ok(applyChoice(selfCheck, 'E26', 'B').ok);
  assert.equal(selfCheck.flags.E26_passDay, 807);
  selfCheck.day = 806;
  stepDay(selfCheck);
  assert.equal(selfCheck.milestones.M4.done, false);
  selfCheck.day = 807;
  stepDay(selfCheck);
  assert.equal(selfCheck.milestones.M4.day, 807);
});

test('信任低于 20 时进度款只发一半，回到 20 以上恢复', () => {
  const s = createState(34);
  s.contract = 100000;
  s.received = 0;
  s.npcs.zheng.aff = 0;
  s.metrics.trust = 60;
  assert.equal(progressPayment(s, 1000), 900);
  s.metrics.trust = 30;
  assert.equal(progressPayment(s, 1000), 850, '低于 40 减 5%');
  s.metrics.trust = 19;
  assert.equal(progressPayment(s, 1000), 500, '低于 20 建设方扣下一半');
  s.metrics.trust = 20;
  assert.equal(progressPayment(s, 1000), 850);
});

test('进度款和竣工结算累计不超过合同额 97%', () => {
  const s = createState(32);
  s.contract = 1000;
  s.received = 900;
  s.npcs.zheng.aff = 60;
  const amount = progressPayment(s, 100);
  assert.equal(amount, 70);
  assert.equal(s.received, 970);
  assert.equal(finalSettlement(s), 0);
  assert.equal(s.received, 970);
  s.received = 1050;
  const cash = s.cash;
  assert.equal(finalSettlement(s), -80);
  assert.equal(s.received, 970);
  assert.equal(s.cash, cash - 80);
});

test('已付款返工形成待抵扣产值，不会重复收取进度款', () => {
  const s = createState(33);
  s.day = 30;
  s.flags._unpaidValue = -126;
  const outputs = stepDay(s);
  assert.equal(outputs.find((output) => output.type === 'payment').amount, 0);
  assert.equal(s.flags._unpaidValue, -126);
});

test('导演随机游标不会被日初局部游标覆盖', () => {
  const s = createState(123);
  s.day = 100;
  const before = s.rng;
  stepDay(s);
  assert.notDeepEqual(s.rng, before);
});

test('加餐每 30 天增加阿芳好感，夜班任何事故都会取消零事故旗标', () => {
  const s = createState(34);
  s.day = 30;
  s.policies.meals = 'extra';
  stepDay(s);
  assert.equal(s.npcs.fang.aff, 2);
  s.policies.shift = 'night';
  applyEffect(s, parseEffect('accident light'));
  assert.equal(s.stats.nightAccidentFree, false);
  const normal = createState(35);
  applyEffect(normal, parseEffect('accident light'));
  assert.equal(normal.stats.nightAccidentFree, true);
});
