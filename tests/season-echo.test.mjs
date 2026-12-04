import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene } from 'three';
import { createTermGardenView } from '../src/game/term-garden-view.js';
import { createEchoSiteView } from '../src/game/echo-site-view.js';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { execute } from '../src/game/commands.js';
import { deserializeState, serializeState } from '../src/game/save.js';
import { PACKAGES, ACCEPT_WAIT } from '../src/game/data/packages.js';
import { phaseWu } from '../src/game/effects.js';
import { applyChoice, eventById } from '../src/game/events.js';
import { cardOccurrence } from '../src/game/solar-terms.js';
import { getConsequence, recordTermAnswer, rescueSafety, rescueTransplant, rescueForTerm, termConsequenceTick, termChronicleFacts } from '../src/game/term-consequences.js';
import { createEchoTrialState, echoTrialFinished, echoTrialExcerpt } from '../src/game/echo-trial.js';
import { buildEnding } from '../src/game/ending.js';

function nearColdHandoff() {
  const state = createState(7);
  state.day = cardOccurrence('daxue').day;
  const pkg = state.packages.P02;
  state.packages.P01.doneDay = 30;
  pkg.phaseIdx = PACKAGES.P02.phases.indexOf('ST');
  pkg.prog = phaseWu(state, 'P02', 'ST') - 0.25;
  state.crews.structure.n = 4;
  state.weatherOverride = [{ type: 'cold', until: state.day + 1 }];
  return state;
}

test('大雪只改变首批真实低温浇筑的质量及该包验收等待，答错不重复扣质量', () => {
  const outputState = (answer) => {
    const state = nearColdHandoff();
    if (answer !== null) recordTermAnswer(state, 'daxue', answer);
    stepDay(state);
    return state;
  };
  const baseline = outputState(null), good = outputState(true), bad = outputState(false);
  assert.equal(baseline.packages.P02.wait, ACCEPT_WAIT - 1);
  assert.equal(good.packages.P02.wait, ACCEPT_WAIT - 1 + 2);
  assert.equal(bad.packages.P02.wait, ACCEPT_WAIT - 1 + 3);
  assert.ok(Math.abs(good.packages.P02.qSum - baseline.packages.P02.qSum - 1) < 1e-8);
  assert.equal(bad.packages.P02.qSum, baseline.packages.P02.qSum);
  assert.equal(getConsequence(good, 'daxue').pkg, 'P02');
  assert.equal(getConsequence(bad, 'daxue').outcome, 'miss');
  assert.equal(good.accidents.light, bad.accidents.light);
});

test('寒潮预报先预警，清天安排原保温指令也能保护下一批低温浇筑', () => {
  const state = nearColdHandoff();
  recordTermAnswer(state, 'daxue', false);
  state.weather.today = { type: 'sunny', temp: 16 };
  state.weather.forecast = [{ type: 'cold', temp: 5 }];
  const outputs = termConsequenceTick(state, null, { P02: { structure: 1 } });
  assert.equal(outputs[0].outcome, 'risk');
  const cash = state.cash;
  assert.equal(rescueForTerm(state, 'daxue').key, 'winter_cure');
  assert.ok(execute(state, { op: 'emergency', key: 'winter_cure' }).ok);
  assert.equal(state.cash, cash - 40);
  assert.ok(execute(state, { op: 'emergency', key: 'winter_cure' }).ok);
  assert.equal(state.cash, cash - 40, '同一轮保温不因再次下指令而扣第二笔');
  state.emergency.winterCure = false; // 晴天会清除普通应急标志，只保留专项交底。
  stepDay(state);
  assert.equal(getConsequence(state, 'daxue').outcome, 'rescued');
});

test('大雪浇筑后的日数抵扣交接等待，不在几个月后重新算养护', () => {
  const state = nearColdHandoff();
  state.packages.P02.prog -= 12;
  recordTermAnswer(state, 'daxue', true);
  stepDay(state);
  assert.equal(getConsequence(state, 'daxue').outcome, 'ok');
  state.day += 4;
  state.packages.P02.prog = phaseWu(state, 'P02', 'ST') - 0.25;
  stepDay(state);
  assert.equal(state.packages.P02.wait, ACCEPT_WAIT - 1);
  assert.equal(getConsequence(state, 'daxue').handoffExtra, 0);
});

test('谷雨等景观实际开工才缓苗；补养与缺株可跨存档继续结算', () => {
  const state = createState(7);
  state.day = cardOccurrence('guyu').day;
  for (const [id, pkg] of Object.entries(state.packages)) if (id !== 'P16') pkg.doneDay = 20;
  state.flags.E21_done = true;
  state.weatherOverride = [{ type: 'sunny', until: state.day + 20 }];
  recordTermAnswer(state, 'guyu', false);
  stepDay(state);
  assert.equal(getConsequence(state, 'guyu').plantedDay, undefined);
  assert.equal(rescueTransplant(state).ok, false);
  state.crews.earth.n = 2;
  assert.equal(stepDay(state).find((item) => item.kind === 'planting')?.outcome, 'risk');
  const entry = getConsequence(state, 'guyu');
  const restored = deserializeState(serializeState(state));
  assert.equal(rescueTransplant(restored).ok, true);
  assert.equal(rescueTransplant(restored).ok, false);
  state.day = restored.day = entry.plantedDay + 7;
  const untreated = termConsequenceTick(state, null, {})[0];
  const treated = termConsequenceTick(restored, null, {})[0];
  assert.equal(untreated.outcome, 'miss');
  assert.equal(treated.outcome, 'rescued');
  assert.deepEqual(restored.accidents, state.accidents);
  assert.equal(restored.packages.P16.prog, state.packages.P16.prog);
  assert.ok(buildEnding(restored).termFacts.some((fact) => fact.term === 'guyu'));
});

test('惊蛰试玩快照可复现；答对、补救与跳过都通过真实推进写入各自的记忆和事实', () => {
  const save = readFileSync('assets/game/demo-saves/term-echo.json', 'utf8');
  assert.equal(save, serializeState(createEchoTrialState()));
  for (const mode of ['ok', 'rescued', 'miss']) {
    const state = deserializeState(save);
    const id = state.events.active;
    const option = eventById(id).options.find((o) => Boolean(o.correct) === (mode === 'ok'));
    assert.ok(applyChoice(state, id, option.key).ok);
    assert.equal(termChronicleFacts(state).length, 0);
    for (let steps = 0; steps < 20 && !echoTrialFinished(state); steps++) {
      const outputs = stepDay(state);
      if (mode === 'rescued' && outputs.some((item) => item.outcome === 'risk' && item.term === 'jingzhe')) {
        assert.ok(rescueSafety(state, 'jingzhe').ok);
      }
    }
    assert.equal(echoTrialFinished(state), true);
    assert.equal(getConsequence(state, 'jingzhe').outcome, mode);
    const { fact, memory, choice } = echoTrialExcerpt(state);
    assert.equal(choice.label, option.label);
    assert.equal(choice.day, 6);
    assert.equal(Boolean(choice.rescueDay), mode === 'rescued');
    assert.ok(fact?.text && memory?.text);
    assert.equal(buildEnding(state).termFacts[0].text, fact.text);
    assert.equal(state.milestones.M4.done, false);
  }
});

test('试栽区只随已种植状态显示，补养长成树冠，错过后保留空树穴', () => {
  const scene = new Scene();
  const view = createTermGardenView(scene);
  const plot = scene.getObjectByName('term-garden');
  view.update(null, 750);
  assert.equal(plot.visible, false);
  const entry = { plantedDay: 760, correct: false };
  view.update(entry, 761);
  const dryScale = plot.children[0].children[2].scale.x;
  assert.equal(plot.visible, true);
  view.update({ ...entry, outcome: 'miss' }, 767);
  assert.equal(plot.children[2].children[0].visible, true);
  assert.equal(plot.children[2].children[2].visible, false);
  view.update({ ...entry, rescue: 'transplant_care', outcome: 'rescued' }, 767);
  assert.equal(plot.children[2].children[2].visible, true);
  assert.ok(plot.children[0].children[2].scale.x > dryScale);
  view.setEnabled(false);
  view.update(entry, 767);
  assert.equal(plot.visible, false);
});

test('短试玩配电点只展示传入的真实结果，补救和事故有不同现场颜色', () => {
  const scene = new Scene();
  const view = createEchoSiteView(scene);
  const model = scene.getObjectByName('echo-power-site');
  assert.equal(model.visible, false);
  view.show('risk');
  assert.equal(model.userData.outcome, 'risk');
  const lamp = model.getObjectByName('echo-power-indicator');
  const warning = lamp.material.color.getHex();
  view.show('rescued');
  assert.equal(model.visible, true);
  assert.equal(model.userData.outcome, 'rescued');
  const corrected = lamp.material.color.getHex();
  assert.notEqual(corrected, warning);
  view.show('miss');
  assert.notEqual(lamp.material.color.getHex(), corrected);
  view.hide();
  assert.equal(model.visible, false);
});
