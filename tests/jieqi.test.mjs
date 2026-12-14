// 节气历法、节气卡、寻迹线索、托管调度（10-JIEQI）
import test from 'node:test';
import assert from 'node:assert/strict';
import { TERM_CALENDAR, TERMS, TERM_ORDER, TERM_CARD_RULES } from '../src/game/data/solar-terms.js';
import { TRAIL_CLUES } from '../src/game/data/trail.js';
import { TERM_SCHEDULE, CONTRACT_TERMS, termOnDay, currentTerm, nextTerm, cardOccurrence, isCardDay } from '../src/game/solar-terms.js';
import { TERM_EVENTS, TRAIL_EVENTS, QUIZ_EVENTS, termEventId, termSummary, termStatus, passiveTermLine, termSiteReady } from '../src/game/term-cards.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { createState, dateOf } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { parseEffect } from '../src/game/effects.js';
import { enqueue, getActiveEvent, applyChoice, check } from '../src/game/events.js';
import { stewardTick, setSteward, stewardOn } from '../src/game/steward.js';
import { tutorialCheck } from '../src/game/tutorial.js';
import { NPCS } from '../src/game/data/npcs.js';
import { DEADLINE } from '../src/game/data/config.js';
import { runBot } from './helpers/bot.mjs';

// 低精度太阳视黄经（Meeus 第 25 章），误差约 0.01°，相当于十几分钟
function solarLongitude(ms) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const rad = Math.PI / 180;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * rad;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const omega = (125.04 - 1934.136 * T) * rad;
  return (((L0 + C - 0.00569 - 0.00478 * Math.sin(omega)) % 360) + 360) % 360;
}
const signedDiff = (a, b) => ((a - b + 540) % 360) - 180;

test('交节日期表与太阳黄经吻合（北京时间）', () => {
  for (const [key, date] of TERM_CALENDAR) {
    const target = (315 + 15 * TERM_ORDER.indexOf(key)) % 360;
    const start = Date.parse(`${date}T00:00:00+08:00`);
    const before = signedDiff(solarLongitude(start), target);
    const after = signedDiff(solarLongitude(start + 86400000), target);
    assert.ok(before <= 0.02 && after >= -0.02, `${date} ${TERMS[key].name}: 黄经差 ${before.toFixed(3)} → ${after.toFixed(3)}`);
  }
});

test('合同期内有 66 个节气，首个是第 6 天的惊蛰，末个是第 998 天的小雪', () => {
  assert.equal(TERM_ORDER.length, 24);
  assert.equal(Object.keys(TERMS).length, 24);
  assert.equal(CONTRACT_TERMS, 66);
  assert.deepEqual([TERM_SCHEDULE[0].key, TERM_SCHEDULE[0].day, dateOf(TERM_SCHEDULE[0].day)], ['jingzhe', 6, '2023.03.06']);
  assert.deepEqual([TERM_SCHEDULE[65].key, TERM_SCHEDULE[65].day], ['xiaoxue', 998]);
  for (let i = 1; i < TERM_SCHEDULE.length; i++) {
    const gap = TERM_SCHEDULE[i].day - TERM_SCHEDULE[i - 1].day;
    assert.ok(gap >= 14 && gap <= 16, `${TERM_SCHEDULE[i].name} 间隔 ${gap}`);
    const order = TERM_ORDER.indexOf(TERM_SCHEDULE[i].key);
    assert.equal(order, (TERM_ORDER.indexOf(TERM_SCHEDULE[i - 1].key) + 1) % 24, '节气顺序连续');
  }
  assert.ok(TERM_SCHEDULE.at(-1).day >= 1185, '日期表覆盖到逾期上限附近');
});

test('当前节气与下个节气的查询', () => {
  assert.equal(currentTerm(1), null);
  assert.equal(nextTerm(1).key, 'jingzhe');
  assert.equal(termOnDay(6).key, 'jingzhe');
  assert.equal(termOnDay(7), null);
  assert.equal(currentTerm(20).key, 'jingzhe');
  assert.equal(currentTerm(21).key, 'chunfen');
  assert.deepEqual(termStatus(3), { name: '雨水', no: 0, total: 66, next: { name: '惊蛰', days: 3 } });
  assert.equal(termStatus(998).no, 66);
});

test('24 个节气各有一张互动卡，全部落在合同期内，内容字段齐全', () => {
  const days = new Set();
  for (const key of TERM_ORDER) {
    const term = TERMS[key];
    for (const field of ['name', 'hou', 'saying', 'folk']) assert.ok(term[field], `${key}.${field}`);
    assert.equal(term.hou.split('，').length, 3, `${term.name} 三候`);
    assert.ok(NPCS[term.tip.speaker] && term.tip.text, `${term.name} 工地提示`);
    assert.ok(NPCS[term.card.speaker], `${term.name} 出题人`);
    const when = cardOccurrence(key);
    assert.ok(when && when.day <= 900, `${term.name} 的卡在第 ${when?.day} 天`);
    assert.ok(isCardDay(when.day));
    days.add(when.day);
    const event = TERM_EVENTS[termEventId(key)];
    assert.equal(event.trigger.day, when.day);
    assert.equal(event.options.length, 3);
    assert.equal(event.options.filter((option) => option.correct).length, 1, `${term.name} 只有一个正确项`);
    for (const option of event.options) for (const effect of option.effects) parseEffect(effect);
  }
  assert.equal(days.size, 24);
  assert.equal(Object.keys(QUIZ_EVENTS).length, 24 + TRAIL_CLUES.length);
});

test('正确项永远不排第 1 个按钮，第 2、3 位都有；玩家实际看到的顺序也是这样', () => {
  // 用户要求把节气选项打乱：原来 18 张选择题里 17 张的正确项排在第 1 个（term-cards.js 轮换一次、events.js 又按同一算式轮换一次，互相抵消）。
  // 现在只轮换一次，且正确项只落在第 2 或第 3 位。
  const defined = { A: 0, B: 0, C: 0 };
  const shown = { A: 0, B: 0, C: 0 };
  for (const event of Object.values(TERM_EVENTS)) {
    if (event.card.widget || event.card.task) continue;
    defined[event.options.find((option) => option.correct).key]++;
    // 玩家实际看到的顺序：按规则层的事件系统激活一次
    const state = createState(1);
    state.day = event.trigger.day;
    enqueue(state, event.id);
    const right = event.options.find((option) => option.correct).label;
    const position = getActiveEvent(state).options.findIndex((option) => option.label === right);
    assert.notEqual(position, 0, `${event.id} 的正确项排在了第 1 个`);
    shown['ABC'[position]]++;
  }
  assert.equal(defined.A, 0, JSON.stringify(defined));
  assert.equal(shown.A, 0, JSON.stringify(shown));
  assert.ok(shown.B >= 4 && shown.C >= 4, `第 2、3 位都要有：${JSON.stringify(shown)}`);
  assert.deepEqual(shown, defined, '看到的顺序和定义一致（没有被第二次轮换转回去）');
});

test('滑块题的三个区间首尾相接，正确区间与讲解一致', () => {
  const widgets = Object.values(TERM_EVENTS).filter((event) => event.card.widget);
  assert.equal(widgets.length, 3);
  for (const event of widgets) {
    const { min, max, step, start } = event.card.widget;
    const [low, ok, high] = event.options;
    assert.deepEqual([low.range[0], high.range[1]], [min, max]);
    assert.equal(low.range[1] + step, ok.range[0]);
    assert.equal(ok.range[1] + step, high.range[0]);
    assert.ok(ok.correct && !low.correct && !high.correct);
    assert.ok(start < ok.range[0], '滑块起始位置不能直接落在正确区间');
  }
  assert.deepEqual(TERM_EVENTS.J_mangzhong.options[1].range, [4, 5]);   // 2000 × 0.05 ÷ 30 ≈ 3.3 台
  assert.deepEqual(TERM_EVENTS.J_shuangjiang.options[1].range, [18, 20]); // 80 ÷ 4 = 20 米
  assert.deepEqual(TERM_EVENTS.J_dongzhi.options[1].range, [29, 32]);    // 24 ÷ 0.85 ≈ 28.2 米
});

test('界面拿不到正确答案，答题后才返回讲解', () => {
  const state = createState(7);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  const shown = getActiveEvent(state);
  assert.equal(shown.kind, 'term');
  assert.equal(shown.card.name, '惊蛰');
  assert.ok(shown.options.every((option) => !('correct' in option) && !('effects' in option)));
  const right = TERM_EVENTS.J_jingzhe.options.find((option) => option.correct).key;
  const result = applyChoice(state, 'J_jingzhe', right);
  assert.equal(result.ok, true);
  assert.equal(result.quiz.correct, true);
  assert.equal(result.quiz.verdict, '顺时');
  assert.match(result.quiz.explain, /接地/);
  assert.match(result.quiz.effect, /\+4%.*15 天/);
});

test('顺时加工效、逆时减工效，数值来自规则表', () => {
  const play = (correct) => {
    const state = createState(7);
    state.day = 36;
    enqueue(state, 'J_qingming');
    const option = TERM_EVENTS.J_qingming.options.find((item) => item.correct === correct);
    applyChoice(state, 'J_qingming', option.key);
    return state;
  };
  const ok = play(true);
  assert.deepEqual(ok.prodModifiers, [{ trade: 'all', mult: TERM_CARD_RULES.okProd, until: 36 + TERM_CARD_RULES.days - 1 }]);
  assert.deepEqual(termSummary(ok), { ...termSummary(ok), answered: 1, correct: 1, best: 1, streak: 1 });
  const miss = play(false);
  assert.deepEqual(miss.prodModifiers, [{ trade: 'all', mult: TERM_CARD_RULES.missProd, until: 36 + TERM_CARD_RULES.days - 1 }]);
  assert.equal(miss.terms.log.qingming.ok, false);
  assert.equal(termSummary(miss).streak, 0);
});

test('节气卡不计入“近期事件”，不挤占导演的随机事件', () => {
  const state = createState(7);
  state.day = 6;
  enqueue(state, 'J_jingzhe');
  assert.equal((state.events.recent || []).length, 0);
  enqueue(state, 'E01');
  assert.deepEqual(state.events.queue, ['E01']);
});

test('互动节气当天弹卡，其余节气播报物候；工地提示只在工地上有对应的活时说', () => {
  const state = createState(11);
  const seen = [];
  const tips = [];
  let cards = 0;
  while (state.day <= 60) {
    const outputs = stepDay(state);
    for (const output of outputs) {
      if (output.type === 'term') seen.push([state.day - 1, output.name]);
      if (output.type === 'termTip') tips.push([state.day - 1, output.term, output.speaker]);
    }
    while (state.events.active) {
      const event = getActiveEvent(state);
      if (event.kind === 'term') cards++;
      applyChoice(state, event.id, event.options.find((option) => !option.locked).key);
    }
  }
  assert.equal(cards, 2, '惊蛰（第 6 天）和清明（第 36 天）');
  // 物候每次交节都播报；这一局没有队伍、没有塔吊，所以只有不挑工地的谷雨有人说话
  assert.deepEqual(seen, [[21, '春分'], [51, '谷雨']]);
  assert.deepEqual(tips, [[51, 'guyu', 'fang']], '春分那句说的是抢主体，场上没楼在盖主体就不说');
  assert.equal(passiveTermLine(6), null);
  const passive = TERM_SCHEDULE.filter((item) => item.day <= DEADLINE && passiveTermLine(item.day));
  assert.equal(passive.length, 66 - 24);
});

test('工地提示：24 个节气各只说一次；提到塔吊、主体、外装的句子要有对应的活才说', () => {
  const ready = (state, key) => termSiteReady(state, key);
  const idle = createState(3);
  assert.equal(ready(idle, 'guyu'), true, '不挑工地的句子：交节当天就说');
  assert.equal(ready(idle, 'chunfen'), false, '没楼在盖主体：不说"正是抢主体的好时候"');
  assert.equal(ready(idle, 'xiazhi'), false, '没有塔吊：不说"驾驶室里像蒸笼"');
  assert.equal(ready(idle, 'hanlu'), false, '没楼在做外装：不说外墙腻子');
  idle.cranes.n = 2;
  assert.equal(ready(idle, 'xiazhi'), true);
  idle.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('ST');
  assert.equal(ready(idle, 'chunfen'), true);
  idle.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('FA');
  assert.equal(ready(idle, 'hanlu'), true);
  // 说过一次就不再重复：同一个节气第二年交节时不再说
  idle.terms = { tips: { guyu: 51 } };
  assert.equal(ready(idle, 'guyu'), false);
  // 标了 needs 的只有 14 个，其余 10 个不挑工地
  const marked = TERM_ORDER.filter((key) => TERMS[key].tip.needs);
  assert.equal(marked.length, 14);
  for (const key of marked) {
    const needs = [TERMS[key].tip.needs].flat();
    assert.ok(needs.every((need) => ['cranes', 'crews', 'structure', 'finish'].includes(need)), `${key} 的 needs 写错了`);
  }
});

test('一整年里每个节气的工地提示最多说一次', () => {
  const state = createState(11);
  const tips = [];
  while (state.day <= 400) {
    for (const output of stepDay(state)) if (output.type === 'termTip') tips.push(output.term);
    while (state.events.active) applyChoice(state, state.events.active, getActiveEvent(state).options[0].key);
  }
  assert.equal(tips.length, new Set(tips).size, `有节气说了不止一次：${tips.join('、')}`);
  assert.ok(tips.length <= 24);
});

test('寻迹：挖出古井后依次出现 5 条线索，答错隔 15 天再问', () => {
  const state = createState(5);
  const pending = (id) => state.events.active === id || state.events.queue.includes(id);
  // 同一天可能排着别的事件：先按第一个可选项答掉，直到轮到这条线索
  const reach = (id) => {
    for (let guard = 0; guard < 10 && state.events.active !== id; guard++) {
      const event = getActiveEvent(state);
      if (event) applyChoice(state, event.id, event.options.find((option) => !option.locked).key);
      state.day++;
      check(state);
    }
    assert.equal(state.events.active, id);
  };
  const answer = (id, correct) => {
    reach(id);
    const option = TRAIL_EVENTS[id].options.find((item) => item.correct === correct);
    return applyChoice(state, id, option.key);
  };
  state.day = 122;
  check(state);
  assert.equal(pending('X1'), false, '没有古井就没有线索');
  state.flags.well = 'protected';
  state.day = 123;
  check(state);
  assert.equal(pending('X1'), true);
  reach('X1');
  assert.equal(getActiveEvent(state).kind, 'trail');
  const askedOn = state.day;
  const miss = answer('X1', false);
  assert.equal(miss.quiz.correct, false);
  assert.equal(miss.quiz.answer, '', '答错不揭晓答案');
  assert.equal(state.flags.trail, undefined);
  state.day = askedOn + 14;
  check(state);
  assert.equal(pending('X1'), false, '冷却期内不重复出现');
  state.day = askedOn + 15;
  check(state);
  assert.equal(pending('X1'), true);
  assert.equal(answer('X1', true).quiz.correct, true);
  assert.equal(state.flags.trail, 'stone');

  const stages = ['wind', 'hull', 'tower', 'done'];
  TRAIL_CLUES.slice(1).forEach((clue, index) => {
    state.day = clue.dayMin - 1;
    check(state);
    assert.equal(pending(clue.id), false, `${clue.id} 不早于第 ${clue.dayMin} 天`);
    state.day = clue.dayMin;
    check(state);
    assert.equal(pending(clue.id), true);
    answer(clue.id, true);
    assert.equal(state.flags.trail, stages[index]);
  });
  assert.deepEqual(state.trail.found, ['X1', 'X2', 'X3', 'X4', 'X5']);
  assert.equal(termSummary(state).trailDone, true);
  assert.ok(state.facts.some((fact) => /压舱石/.test(fact.text)));
  state.day = 900;
  check(state);
  assert.equal(TRAIL_CLUES.some((clue) => pending(clue.id)), false, '线索找齐后不再出现');
});

test('寻迹线索的效果都能被规则解释器解析', () => {
  for (const event of Object.values(TRAIL_EVENTS)) {
    assert.equal(event.options.filter((option) => option.correct).length, 1);
    for (const option of event.options) for (const effect of option.effects) parseEffect(effect);
  }
});

test('托管默认关闭；打开后只通过指令招退队伍，同种子结果一致', () => {
  const state = createState(3);
  assert.equal(stewardOn(state), false);
  assert.deepEqual(stewardTick(state), []);
  setSteward(state, true);
  const first = stewardTick(state);
  // 第 1 天只有招土方队这一条经营指令；指派要等有可施工的包才有
  assert.equal(first.filter((line) => !/排到各工作面/.test(line)).length, 1);
  assert.match(first[0], /土方队 ×4/);
  assert.equal(state.crews.earth.incoming.reduce((sum, batch) => sum + batch.n, 0), 4);
  assert.deepEqual(stewardTick(state), [], '同一天不重复招募，也不重复指派');
});

function runSteward(seed) {
  const state = createState(seed);
  setSteward(state, true);
  while (state.day <= 1199 && state.phase === 'play' && !state.milestones.M4.done) {
    stewardTick(state);
    stepDay(state);
    while (state.events.active) {
      const event = getActiveEvent(state);
      const options = event.options.filter((option) => !option.locked);
      const pick = event.kind
        ? options.find((option) => QUIZ_EVENTS[event.id].options.find((item) => item.key === option.key).correct)
        : options.find((option) => option.tag === 'safe') || options[0];
      applyChoice(state, event.id, pick.key);
    }
  }
  return state;
}

test('只答节气卡、排工全交给托管，也能在合同期内竣工', () => {
  // 竣工日之前到期的节气卡必须都答过；竣工提前时，排在竣工之后的卡不再出现
  const dueBefore = (day) => Object.values(QUIZ_EVENTS).filter((event) => event.trigger.day && event.trigger.day < day).length;
  for (const seed of [1, 2, 3]) {
    const state = runSteward(seed);
    const finishDay = state.milestones.M4.day;
    assert.equal(state.milestones.M4.done, true, `seed ${seed} 未竣工`);
    assert.ok(finishDay <= DEADLINE, `seed ${seed} 第 ${finishDay} 天竣工`);
    assert.equal(state.terms.answered, dueBefore(finishDay), `seed ${seed} 答了 ${state.terms.answered} 张卡`);
    assert.equal(state.terms.correct, state.terms.answered);
  }
  const again = runSteward(2);
  assert.equal(JSON.stringify(again), JSON.stringify(runSteward(2)), '同种子同操作结果一致');
});

test('托管开着时的教学改讲节气卡，不再教招人', () => {
  const state = createState(1);
  setSteward(state, true);
  state.events.fired.E01 = 1;
  assert.equal(tutorialCheck(state).id, 'S1');
  state.terms = { answered: 1 };
  assert.equal(tutorialCheck(state).id, 'S2');
});

test('机器人按三题对两题作答节气卡，随机机器人照常能跑完', () => {
  const balanced = runBot('balanced', 20230301);
  assert.equal(balanced.completed, true);
  const random = runBot('random', 4);
  assert.ok(['play', 'failed'].includes(random.phase));
});
