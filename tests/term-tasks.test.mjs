// 节气卡动手题：接线规则与结算（10-JIEQI §4.4）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { TERM_TASKS, TERM_TASK_TEXT } from '../src/game/data/term-tasks.js';
import { TERM_EVENTS, termEventId, termSummary } from '../src/game/term-cards.js';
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
  assert.equal(taskFor('mangzhong'), null, '芒种是滑块题');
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

// ── 2026-12-13：动手题从 1 道加到 6 道（惊蛰接线 + 5 道"配到该去的位置"）──
const MATCH_TERMS = ['qingming', 'xiaoshu', 'liqiu', 'lidong', 'daxue'];

test('6 张卡是动手题：卡面只有 kind / goal / 位置 / 东西，没有答案', () => {
  assert.deepEqual(Object.keys(TERM_TASKS).sort(), ['daxue', 'jingzhe', 'lidong', 'liqiu', 'qingming', 'xiaoshu']);
  for (const term of MATCH_TERMS) {
    const def = TERM_TASKS[term];
    const card = TERM_EVENTS[termEventId(term)].card.task;
    assert.deepEqual(Object.keys(card).sort(), ['goal', 'kind', 'terminals', 'tools'], `${term} 卡面字段`);
    assert.equal(card.kind, 'match');
    assert.equal(card.terminals.length, 3);
    assert.equal(card.tools.length, 3);
    assert.equal('solution' in card, false, `${term} 卡面不带答案`);
    assert.equal('faults' in card, false, `${term} 卡面不带错接说明`);
  }
  // 其余 18 张卡没有 task
  const others = Object.keys(TERM_EVENTS).filter((id) => !TERM_TASKS[TERM_EVENTS[id].card.term]).length;
  assert.equal(others, 18);
});

test('每道配位题：一样东西一个位置，每个错误位置都有说明；界面按类型取文字', () => {
  for (const term of MATCH_TERMS) {
    const def = TERM_TASKS[term];
    const placed = Object.values(def.solution);
    assert.equal(new Set(placed).size, 3, `${term} 三个位置各用一次`);
    for (const tool of def.tools) {
      assert.ok(def.solution[tool.id], `${term} 的 ${tool.label} 有正确位置`);
      for (const terminal of def.terminals) {
        if (def.solution[tool.id] === terminal.id) continue;
        assert.ok(def.faults[tool.id]?.[terminal.id]?.length > 10, `${term}：${tool.label} 放在 ${terminal.label} 要有说明`);
      }
    }
    assert.ok(def.ok.length > 10, `${term} 有全对的说明`);
    assert.equal(TERM_TASK_TEXT.wiring.incomplete, '还有端子空着，先接完再通电。');
    assert.equal(TERM_TASK_TEXT.match.incomplete, '还有位置空着，先配完再提交。');
    assert.equal(TERM_TASK_TEXT.wiring.tools, '器材');
    assert.equal(TERM_TASK_TEXT.match.tools, '要安排的东西');
  }
});

test('配位题的判定和结算与选项完全相同：全对顺时、有错逆时、没配完不结算', () => {
  for (const term of MATCH_TERMS) {
    const def = TERM_TASKS[term];
    const at = (seed) => {
      const state = createState(seed);
      state.day = TERM_EVENTS[termEventId(term)].trigger.day;
      enqueue(state, termEventId(term));
      return state;
    };
    // 全对
    const ok = at(5);
    const right = applyTask(ok, termEventId(term), { ...def.solution });
    assert.equal(right.ok, true, term);
    assert.equal(right.quiz.correct, true, term);
    assert.equal(right.quiz.task.faults.length, 0, term);
    assert.deepEqual(ok.prodModifiers, [{ trade: 'all', mult: TERM_CARD_RULES.okProd, until: ok.day + TERM_CARD_RULES.days - 1 }], term);
    assert.equal(ok.events.active, null, term);
    assert.equal(ok.termTasks[term].correct, true, term);
    assert.match(ok.termTasks[term].label, /→/, term);

    // 有错：把第一样东西和第二样东西的位置对调（仍然每样一个位置）
    const miss = at(5);
    const [a, b] = Object.keys(def.solution);
    const wrong = { ...def.solution, [a]: def.solution[b], [b]: def.solution[a] };
    const bad = applyTask(miss, termEventId(term), wrong);
    assert.equal(bad.ok, true, term);
    assert.equal(bad.quiz.correct, false, term);
    assert.deepEqual(bad.quiz.task.faults.map((f) => f.tool).sort(), [a, b].sort(), term);
    assert.equal(bad.quiz.task.summary, def.faults[a][def.solution[b]] + def.faults[b][def.solution[a]], term);
    assert.deepEqual(miss.prodModifiers, [{ trade: 'all', mult: TERM_CARD_RULES.missProd, until: miss.day + TERM_CARD_RULES.days - 1 }], term);

    // 没配完：不结算，事件保持待答，报错用配位题的说法
    const part = at(5);
    const partial = applyTask(part, termEventId(term), { [a]: def.solution[a] });
    assert.deepEqual([partial.ok, partial.incomplete, partial.error], [false, true, '还有位置空着，先配完再提交。'], term);
    assert.equal(part.events.active, termEventId(term), term);
    assert.equal(termSummary(part).answered, 0, term);

    // 和按选项键作答的结果一致（无人演示、机器人仍按选项走）
    const byOption = at(5);
    const option = TERM_EVENTS[termEventId(term)].options.find((item) => item.correct);
    assert.equal(applyChoice(byOption, termEventId(term), option.key).quiz.correct, true, term);
    assert.equal(byOption.termTasks, undefined, `${term} 按选项作答不写配位记录`);
  }
});

test('文字对讲不能代替配位题：只收到提示，事件保持待答', async () => {
  const state = createState(4);
  state.day = TERM_EVENTS.J_liqiu.trigger.day;
  enqueue(state, 'J_liqiu');
  const result = await radio(state, '选 A');
  assert.equal(result.valid, false);
  assert.match(result.text, /亲手做/);
  assert.match(result.text, /节气卡上/);
  assert.equal(state.events.active, 'J_liqiu');
});
