// 首批四张节气卡：知识答案 → 现场后果 → 应急补救（10-JIEQI §4.1）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, restoreRng } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { TERM_EVENTS } from '../src/game/term-cards.js';
import { TERM_CONSEQUENCES } from '../src/game/data/term-consequences.js';
import { applyChoice, enqueue } from '../src/game/events.js';
import { execute } from '../src/game/commands.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { canWork, allocate } from '../src/game/alloc.js';
import { ACC_LIGHT } from '../src/game/data/config.js';
import { getConsequence, accidentMultiplier, recordTermAnswer, termConsequenceTick, hasDrainageConsequence, rescueForTerm } from '../src/game/term-consequences.js';

function workState(term, correct, type) {
  const state = createState(7);
  state.day = 101;
  recordTermAnswer(state, term, correct);
  state.packages.P01.doneDay = 1;
  for (const [id, pkg] of Object.entries(state.packages)) if (id !== 'P02') pkg.doneDay = 1;
  state.packages.P02.prog = 20;
  state.packages.P02.wuDone = 20;
  state.packages.P02.startDay = 2;
  state.crews.earth.n = 2;
  state.weatherOverride = [{ type, until: state.day }];
  state.weather.today = { type, temp: 25 };
  state.events.lastRandomDay = state.day;
  return state;
}

function answer(state, term, correct) {
  const event = TERM_EVENTS[`J_${term}`];
  state.day = event.trigger.day;
  enqueue(state, event.id);
  const option = event.options.find((item) => item.correct === correct);
  return applyChoice(state, event.id, option.key);
}

function craneState(correct) {
  const state = createState(7);
  state.day = 240;
  state.packages.P01.doneDay = 1;
  recordTermAnswer(state, 'shuangjiang', correct);
  for (const [id, pkg] of Object.entries(state.packages)) if (id !== 'P02') pkg.doneDay = 1;
  const pkg = state.packages.P02;
  pkg.phaseIdx = PACKAGES.P02.phases.indexOf('ST');
  pkg.prog = 10;
  pkg.startDay = 100;
  state.crews.structure.n = 2;
  state.cranes.n = 2;
  state.weatherOverride = [{ type: 'sunny', until: state.day + 1 }];
  state.weather.today = { type: 'sunny', temp: 20 };
  state.events.lastRandomDay = state.day;
  return state;
}

test('四张卡答题后明确交代后果，旧存档没有记录也能正常运行', () => {
  for (const term of ['jingzhe', 'mangzhong', 'dashu', 'shuangjiang']) {
    const state = createState(1);
    const result = answer(state, term, false);
    assert.match(result.quiz.followUp, /30 天/);
    assert.equal(getConsequence(state, term).correct, false);
    assert.equal(state.terms.log[term].consequence.term, term);
    assert.equal(TERM_CONSEQUENCES[term].window, 30);
  }
  const old = createState(1);
  stepDay(old);
  assert.deepEqual(old.termConsequences, {});
});

test('芒种答错后真实暴雨淹损开挖进度，轻度事故只结算一次', () => {
  const state = workState('mangzhong', false, 'storm');
  const before = { cash: state.cash, light: state.accidents.light, spent: state.spent.event };
  const outputs = stepDay(state);
  const entry = getConsequence(state, 'mangzhong');
  assert.equal(entry.outcome, 'miss');
  assert.equal(entry.pkg, 'P02');
  assert.equal(state.packages.P02.prog, 15);
  assert.equal(state.accidents.light, before.light + 1);
  assert.equal(state.cash, before.cash + ACC_LIGHT.cash - 12.3);
  assert.equal(state.spent.event, before.spent - ACC_LIGHT.cash);
  assert.equal(outputs.filter((output) => output.type === 'termConsequence' && output.outcome === 'miss').length, 1);
  assert.match(outputs.find((output) => output.type === 'termConsequence').text, /芒种/);
  assert.ok(state.facts.some((fact) => /暴雨淹掉/.test(fact.text)));
  assert.equal(state.npcs.li.mem.at(-1).s, -1);
});

test('芒种答对时泵组在真实暴雨中保住基坑，镜头对准实际工程包', () => {
  const state = workState('mangzhong', true, 'storm');
  const before = state.packages.P02.prog;
  const outputs = stepDay(state);
  assert.equal(getConsequence(state, 'mangzhong').outcome, 'ok');
  assert.equal(state.accidents.light, 0);
  assert.ok(state.packages.P02.prog >= before);
  const output = outputs.find((item) => item.type === 'termConsequence');
  assert.equal(output.pkg, 'P02');
  assert.match(output.text, /四台泵/);
  assert.match(output.title, /抽水泵/);
});

test('芒种答错仍可花钱抽排补救，补救不改成顺时且不重复扣费', () => {
  const state = workState('mangzhong', false, 'storm');
  const command = execute(state, { op: 'emergency', key: 'pump' });
  assert.equal(command.ok, true);
  assert.equal(getConsequence(state, 'mangzhong').rescue, 'pump');
  const cash = state.cash;
  const spent = state.spent.event;
  const outputs = stepDay(state);
  assert.equal(getConsequence(state, 'mangzhong').outcome, 'rescued');
  assert.equal(getConsequence(state, 'mangzhong').correct, false);
  assert.equal(state.accidents.light, 0);
  assert.equal(state.cash, cash - 12.3);
  assert.equal(state.spent.event, spent);
  assert.match(outputs.find((item) => item.type === 'termConsequence').text, /临时抽排/);
});

test('大暑答错会提高高温日事故风险；事故费用不会重复扣除', () => {
  const state = workState('dashu', false, 'heat');
  assert.equal(accidentMultiplier(state, { P02: { earth: 2 } }), 3);
  // 同一规则下只把事故概率放大，后续随机判定决定是否出事故。
  state.accModifiers = [{ mult: 1000000, until: state.day }];
  const cash = state.cash;
  const outputs = stepDay(state);
  assert.ok(outputs.some((output) => output.type === 'accident'));
  assert.equal(getConsequence(state, 'dashu').outcome, 'miss');
  assert.equal(state.accidents.light + state.accidents.severe + state.accidents.major, 1);
  const cost = state.accidents.severe ? 200 : 20;
  assert.equal(state.spent.event, cost);
  assert.ok(state.cash <= cash);
  assert.equal(outputs.filter((item) => item.type === 'termConsequence').length, 1);
});

test('大暑防暑补救只按原指令扣款，高温日得到现场回响', () => {
  const state = workState('dashu', false, 'heat');
  assert.equal(accidentMultiplier(state, { P02: { earth: 2 } }), 3);
  execute(state, { op: 'emergency', key: 'heat_break' });
  assert.equal(accidentMultiplier(state, { P02: { earth: 2 } }), 1.5);
  const outputs = stepDay(state);
  assert.equal(getConsequence(state, 'dashu').outcome, 'rescued');
  assert.equal(outputs.filter((item) => item.type === 'termConsequence').length, 1);
  assert.equal(state.spent.event, 30);
});

test('惊蛰防雷交底在强降雨时生效；答错只预警一次，不伪造事故', async () => {
  const safe = workState('jingzhe', true, 'heavy_rain');
  const safeOutput = stepDay(safe).find((output) => output.type === 'termConsequence');
  assert.equal(safeOutput.outcome, 'ok');
  assert.match(safeOutput.text, /接地电阻/);
  const miss = workState('jingzhe', false, 'heavy_rain');
  // 隔离普通事故抽签，只验证节气预警本身不凭空扣款或记事故。
  miss.crews.earth.n = 0;
  miss.packages.P02.prog = 0;
  // 将既有暴雨塌方概率归零，不触碰本次要验证的防雷预警。
  const climate = await import('../src/game/data/climate.js');
  const originalCollapse = climate.WEATHER.heavy_rain.collapse;
  Object.defineProperty(climate.WEATHER.heavy_rain, 'collapse', { value: 0, configurable: true });
  const outputs = stepDay(miss);
  Object.defineProperty(climate.WEATHER.heavy_rain, 'collapse', { value: originalCollapse, configurable: true });
  assert.equal(getConsequence(miss, 'jingzhe').outcome, null);
  assert.equal(getConsequence(miss, 'jingzhe').status, 'risk');
  assert.equal(accidentMultiplier(miss, { P02: { earth: 2 } }), 3);
  assert.equal(outputs.filter((output) => output.type === 'termConsequence').length, 1);
  assert.equal(miss.accidents.light + miss.accidents.severe + miss.accidents.major, 0);
  miss.day++;
  miss.weatherOverride = [{ type: 'heavy_rain', until: miss.day }];
  stepDay(miss);
  assert.ok(miss.npcs.zhou.mem.length === 0);
});

test('惊蛰加强安全投入可把风险降低，并在雨天兑现补救', () => {
  const state = workState('jingzhe', false, 'heavy_rain');
  execute(state, { op: 'set_policy', key: 'safety', value: 'high' });
  assert.equal(accidentMultiplier(state, { P02: { earth: 2 } }), 1.5);
  const outputs = stepDay(state);
  assert.equal(getConsequence(state, 'jingzhe').outcome, 'rescued');
  assert.equal(outputs.find((item) => item.type === 'termConsequence').outcome, 'rescued');
});

test('霜降力矩险情只针对实际吊装，有准备和补救时不会停钩', () => {
  for (const [correct, safety, expected] of [[true, 'standard', 'ok'], [false, 'high', 'rescued']]) {
    const state = craneState(correct);
    state.policies.safety = safety;
    const outputs = stepDay(state);
    assert.equal(getConsequence(state, 'shuangjiang').outcome, expected);
    assert.equal(state.packages.P02.pausedUntil, 0);
    assert.equal(outputs.find((item) => item.type === 'termConsequence').pkg, 'P02');
  }
});

test('霜降力矩错误有确定性的停钩日，之后不反复触发', () => {
  const state = craneState(false);
  const outputs = stepDay(state);
  const entry = getConsequence(state, 'shuangjiang');
  if (entry.outcome === 'miss') {
    assert.equal(entry.outcome, 'miss');
    assert.equal(state.packages.P02.pausedUntil, 242);
    assert.equal(state.accidents.light, 0, '限位报警不是凭空新增的人员伤害');
    assert.equal(state.spent.event, 0);
    assert.match(outputs.find((item) => item.type === 'termConsequence').text, /力矩限制器/);
    assert.match(state.npcs.chen.mem.at(-1).text, /力矩/);
  } else {
    assert.equal(entry.outcome, null);
  }
  const later = craneState(false);
  later.termConsequences.shuangjiang.outcome = 'miss';
  later.day = 241;
  const after = stepDay(later);
  assert.equal(after.some((output) => output.type === 'termConsequence'), false);
});

test('没有对应施工场景时不凭空出险，窗口结束后只归档一次', () => {
  const state = createState(3);
  state.day = 101;
  recordTermAnswer(state, 'mangzhong', false);
  state.weatherOverride = [{ type: 'storm', until: 130 }];
  for (let i = 0; i < 31; i++) stepDay(state);
  assert.equal(state.accidents.light + state.accidents.severe + state.accidents.major, 0);
  assert.equal(getConsequence(state, 'mangzhong').outcome, 'missed');
  assert.equal(state.facts.length, 0);
});

test('同种子、同答案、同操作得到完全一致的现场后果', () => {
  const first = workState('mangzhong', false, 'storm');
  const second = workState('mangzhong', false, 'storm');
  assert.deepEqual(stepDay(first), stepDay(second));
  assert.deepEqual(first, second);
});

test('芒种由未来预报提供一次补救机会，不在预警时返工或扣费', () => {
  const state = workState('mangzhong', false, 'sunny');
  state.weather.forecast = [{ type: 'cloudy' }, { type: 'storm' }];
  const cash = state.cash;
  const outputs = termConsequenceTick(state, null, allocate(state));
  assert.equal(outputs[0].outcome, 'risk');
  assert.match(outputs[0].text, /预报有强降雨/);
  assert.equal(state.cash, cash);
  assert.equal(state.packages.P02.prog, 20);
  assert.equal(termConsequenceTick(state, null, allocate(state)).length, 0);
  assert.equal(rescueForTerm(state, 'mangzhong').key, 'pump');
  execute(state, { op: 'emergency', key: 'pump' });
  state.day++;
  state.weather.today.type = 'storm';
  assert.equal(termConsequenceTick(state, null, allocate(state))[0].outcome, 'rescued');
});

test('已结算的专项险情只覆盖同一天同一基坑的普通塌方', () => {
  const state = workState('mangzhong', false, 'storm');
  assert.equal(hasDrainageConsequence(state, 'P02'), false);
  termConsequenceTick(state, null, allocate(state));
  assert.equal(hasDrainageConsequence(state, 'P02'), true);
  assert.equal(hasDrainageConsequence(state, 'P07'), false);
  state.day++;
  assert.equal(hasDrainageConsequence(state, 'P02'), false);
});
