// 节气卡动手题：接线规则与结算（10-JIEQI §4.4）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { TERM_TASKS } from '../src/game/data/term-tasks.js';
import { TERM_EVENTS, termSummary } from '../src/game/term-cards.js';
import { TERM_CARD_RULES } from '../src/game/data/solar-terms.js';
import { applyChoice, applyTask, enqueue, getActiveEvent } from '../src/game/events.js';
import { getConsequence } from '../src/game/term-consequences.js';
import { taskFor, placeTool, removeTool, removeLast, wiringComplete, faultyTools, wiringLabel, judgeWiring } from '../src/game/term-tasks.js';
import { createEchoTrialState, echoTrialChoice, echoTrialFinished, echoTrialExcerpt } from '../src/game/echo-trial.js';
import { deserializeState, serializeState } from '../src/game/save.js';
import { radio } from '../src/game/ai/radio.js';

const task = TERM_TASKS.jingzhe;
const RIGHT = { ground: 'earth', rcd: 'case', mat: 'load' };

function taskState(seed = 3) {
  const state = createState(seed);
  state.day = TERM_EVENTS.J_jingzhe.trigger.day;
  enqueue(state, 'J_jingzhe');
  return state;
}

test('卡面数据不含答案：事件卡面只有器材和端子，规则表才有正确接法', () => {
  const card = TERM_EVENTS.J_jingzhe.card.task;
  assert.deepEqual(Object.keys(card).sort(), ['goal', 'kind', 'terminals', 'tools']);
  assert.equal(taskFor('jingzhe').solution.ground, 'earth');
  assert.equal(taskFor('mangzhong'), null);
  assert.equal(getActiveEvent(taskState()).card.task.terminals.length, 3);
});

test('接线：一个端子只接一样器材，后接的顶掉先接的；可拆最后一根', () => {
  let wiring = placeTool(task, {}, 'ground', 'earth');
  wiring = placeTool(task, wiring, 'rcd', 'case');
  assert.equal(wiringComplete(task, wiring), false);
  wiring = placeTool(task, wiring, 'mat', 'earth');
  assert.deepEqual(wiring, { rcd: 'case', mat: 'earth' }, '接地极被绝缘垫占用后，接地线被顶掉');
  wiring = placeTool(task, wiring, 'ground', 'load');
  assert.equal(wiringComplete(task, wiring), true);
  assert.deepEqual(placeTool(task, wiring, 'nope', 'earth'), wiring, '不存在的器材或端子不改变接线');
  assert.deepEqual(removeTool(wiring, 'rcd'), { ground: 'load', mat: 'earth' });
  assert.deepEqual(removeLast(wiring), { rcd: 'case', mat: 'earth' }, '拆掉的是最后接上的那根');
  assert.deepEqual(removeLast({}), {});
});

test('判定：全对为顺时，错接逐样给出现象，没接完不判定', () => {
  const right = judgeWiring(task, RIGHT);
  assert.deepEqual([right.ok, right.correct, right.faults.length], [true, true, 0]);
  assert.match(right.summary, /三处都接对了/);
  const wrong = judgeWiring(task, { ground: 'case', rcd: 'load', mat: 'earth' });
  assert.deepEqual([wrong.ok, wrong.correct, wrong.faults.map((f) => f.tool)], [true, false, ['ground', 'rcd', 'mat']]);
  assert.match(wrong.summary, /雷电流顺着箱体走/);
  assert.match(wrong.summary, /箱体外壳带电时没人管/);
  assert.match(wrong.summary, /人站在设备前照样踩在湿地上/);
  const partial = judgeWiring(task, { ground: 'earth', rcd: 'case' });
  assert.deepEqual([partial.ok, partial.correct, partial.summary], [false, false, '']);
  // 同一个端子（箱体外壳）被两样器材各接一次：接地线是对的，只有绝缘垫接错
  assert.deepEqual(faultyTools(task, { ground: 'earth', rcd: 'case', mat: 'case' }), ['mat']);
  assert.equal(wiringLabel(task, RIGHT), '接地线→接地极；漏电保护器→箱体外壳；绝缘垫→用电设备');
});

test('接线提交走与选项相同的结算：接对得顺时工效与安全加成，接错得逆时并记下风险', () => {
  const ok = taskState();
  const right = applyTask(ok, 'J_jingzhe', { ...RIGHT });
  assert.equal(right.ok, true);
  assert.equal(right.quiz.correct, true);
  assert.equal(right.quiz.task.faults.length, 0);
  assert.deepEqual(ok.prodModifiers, [{ trade: 'all', mult: TERM_CARD_RULES.okProd, until: ok.day + TERM_CARD_RULES.days - 1 }]);
  assert.equal(ok.metrics.safety, createState(3).metrics.safety + 2, '惊蛰卡的 safety +2 照旧生效');
  assert.equal(getConsequence(ok, 'jingzhe').correct, true);
  assert.equal(ok.termTasks.jingzhe.label, '接地线→接地极；漏电保护器→箱体外壳；绝缘垫→用电设备');
  assert.equal(ok.terms.log.jingzhe.task.correct, true);
  assert.equal(ok.events.active, null);

  const miss = taskState();
  const wrong = applyTask(miss, 'J_jingzhe', { ground: 'case', rcd: 'load', mat: 'earth' });
  assert.equal(wrong.quiz.correct, false);
  assert.deepEqual(miss.prodModifiers, [{ trade: 'all', mult: TERM_CARD_RULES.missProd, until: miss.day + TERM_CARD_RULES.days - 1 }]);
  assert.equal(getConsequence(miss, 'jingzhe').correct, false);
  assert.equal(miss.termTasks.jingzhe.correct, false);
});

test('没接完、题已答过、不是动手题时都不结算，事件保持待答', () => {
  const state = taskState();
  const partial = applyTask(state, 'J_jingzhe', { ground: 'earth' });
  assert.deepEqual([partial.ok, partial.incomplete], [false, true]);
  assert.equal(state.events.active, 'J_jingzhe');
  assert.equal(termSummary(state).answered, 0);
  assert.equal(applyTask(state, 'J_jingzhe', null).ok, false);
  assert.equal(applyTask(state, 'J_jingzhe', 'earth').ok, false);
  assert.equal(applyTask(state, 'J_qingming', RIGHT).ok, false);
  assert.equal(applyTask(state, 'J_jingzhe', RIGHT).ok, true);
  assert.equal(applyTask(state, 'J_jingzhe', RIGHT).ok, false, '答过之后不能重复提交');
  assert.equal(state.terms.answered, 1);
});

test('文字对讲不能代替接线：惊蛰题待答时只收到提示，事件保持待答', async () => {
  const state = taskState();
  for (const text of ['选 A', '给配电箱和高大的机械做好接地，装上漏电保护', '先不补救']) {
    const result = await radio(state, text);
    assert.equal(result.valid, false);
    assert.match(result.text, /亲手做/);
    assert.equal(state.events.active, 'J_jingzhe');
    assert.equal(termSummary(state).answered, 0);
  }
});

test('按选项键作答的调用方不受影响：无人演示与平衡机器人照旧，且不写接线记录', () => {
  const state = taskState();
  const option = TERM_EVENTS.J_jingzhe.options.find((item) => item.correct);
  const result = applyChoice(state, 'J_jingzhe', option.key);
  assert.equal(result.quiz.correct, true);
  assert.equal(state.termTasks, undefined);
  assert.equal(state.terms.log.jingzhe.task, undefined);
});

test('同种子、同接线得到完全一致的结果；读档后接线记录还在', () => {
  const first = taskState(11), second = taskState(11);
  applyTask(first, 'J_jingzhe', { ground: 'case', rcd: 'case', mat: 'load' });
  applyTask(second, 'J_jingzhe', { ground: 'case', rcd: 'case', mat: 'load' });
  assert.deepEqual(first, second);
  const restored = deserializeState(serializeState(first));
  assert.deepEqual(restored.termTasks, first.termTasks);
});

test('惊蛰试玩：接线后雨里的现场回响、小周的记忆和纪念册都按实际接法记录', () => {
  const run = (wiring, rescue) => {
    const state = createEchoTrialState();
    assert.equal(state.events.active, 'J_jingzhe');
    assert.equal(applyTask(state, 'J_jingzhe', wiring).ok, true);
    for (let steps = 0; steps < 20 && !echoTrialFinished(state); steps++) {
      const outputs = stepDay(state);
      if (rescue && outputs.some((item) => item.outcome === 'risk' && item.term === 'jingzhe')) assert.ok(rescue(state));
    }
    return state;
  };
  const ok = run(RIGHT, null);
  assert.equal(getConsequence(ok, 'jingzhe').outcome, 'ok');
  const { fact, memory, choice } = echoTrialExcerpt(ok);
  assert.equal(choice.label, '接地线→接地极；漏电保护器→箱体外壳；绝缘垫→用电设备');
  assert.match(fact.text, /护住了配电箱/);
  assert.match(memory.text, /接地和漏保/);

  const miss = run({ ground: 'case', rcd: 'load', mat: 'earth' }, null);
  assert.equal(getConsequence(miss, 'jingzhe').outcome, 'miss');
  assert.match(echoTrialExcerpt(miss).fact.text, /出了事故/);
  assert.equal(echoTrialChoice(miss).rescueDay, null);
});
