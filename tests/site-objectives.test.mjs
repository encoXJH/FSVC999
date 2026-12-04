import test from 'node:test';
import assert from 'node:assert/strict';
import { siteObjectives } from '../src/game/site-objectives.js';
import { createState } from '../src/game/state.js';
import { applyChoice, enqueue } from '../src/game/events.js';
import { stepDay } from '../src/game/sim.js';
import { deserializeState, serializeState } from '../src/game/save.js';
import { KEY_DAYS } from '../src/game/data/config.js';
import { phaseWu } from '../src/game/effects.js';

test('场平目标以实际工序进度为准，选优先级不冒充已经开工', () => {
  const state = createState(31);
  state.packages.P01.prog = phaseWu(state, 'P01', 'SITE') * 0.51;
  assert.match(siteObjectives(state).summary, /场平 51%/);
  state.day = 40;
  state.packages.P01.doneDay = 38;
  assert.match(siteObjectives(state).summary, /选首批工作面/);
  enqueue(state, 'E02');
  assert.equal(applyChoice(state, 'E02', 'B').ok, true);
  assert.match(siteObjectives(state).summary, /跟进开工 · 宿舍或食堂/);
  state.packages.P02.startDay = 41;
  assert.match(siteObjectives(state).summary, /跟进开工/);
  state.packages.P09.startDay = 39;
  state.packages.P06.startDay = 46;
  const serialized = serializeState(state);
  const report = siteObjectives(state);
  assert.equal(report.items[0].starts.length, 1);
  assert.equal(report.items[0].starts[0].id, 'P09');
  assert.equal(report.items[0].starts[0].earlier, true);
  assert.match(report.items[0].starts[0].text, /第 39 天 · 食堂开工/);
  assert.match(report.summary, /跟进首个基坑开挖/);
  assert.equal(serializeState(state), serialized);
  state.packages.P09.excavatedDay = 49;
  assert.match(siteObjectives(state).summary, /第 49 天 · 食堂完成开挖/);
});

test('全面铺开需要看到两处真正的建筑工作面，不把室外工程或已排优先级算成开工', () => {
  const state = createState(34);
  state.events.lastChoices.E02 = 'C';
  state.packages.P01.startDay = 5;
  state.packages.P01.doneDay = 20;
  state.packages.P14.priority = 'high';
  state.packages.P16.startDay = 29;
  assert.equal(siteObjectives(state).items[0].starts.length, 0);
  state.packages.P02.startDay = 28;
  assert.match(siteObjectives(state).summary, /跟进/);
  state.packages.P03.startDay = 31;
  assert.match(siteObjectives(state).summary, /已有 2 处建筑工作面/);
});

test('首次防台先等经理、再等真实结算，下一场台风不覆盖本场记录', () => {
  for (const [key, level] of [['A', 'full'], ['B', 'partial'], ['C', 'none']]) {
    const state = createState(20230301);
    state.day = KEY_DAYS.typhoon1 - 3;
    enqueue(state, 'E04');
    assert.match(siteObjectives(state).summary, /待你拍板/);
    assert.equal(applyChoice(state, 'E04', key).ok, true);
    assert.match(siteObjectives(state).summary, /等台风过境/);
    state.day = KEY_DAYS.typhoon1;
    const out = stepDay(state);
    const event = out.find((item) => item.type === 'typhoon');
    assert.equal(event.id, 'typhoon1');
    const record = state.stats.typhoonReports.typhoon1;
    assert.deepEqual(record, { day: KEY_DAYS.typhoon1, level, loss: event.loss,
      severe: out.some((item) => item.type === 'accident' && item.cause === 'typhoon') });
    assert.equal(record.loss, state.stats.typhoonDamage);
    assert.equal(record.loss === 0, key === 'A');
    const restored = deserializeState(serializeState(state));
    const after = siteObjectives(restored);
    assert.match(after.summary, new RegExp(`损失 ${record.loss} 万`));
    assert.ok(after.items[1].lines.includes(record.severe ? '本场台风触发重伤事故。' : '本场台风未触发重伤事故。'));
    restored.day = KEY_DAYS.typhoon2;
    stepDay(restored);
    assert.deepEqual(restored.stats.typhoonReports.typhoon1, record);
    assert.ok(restored.stats.typhoonReports.typhoon2.loss > 0);
    assert.match(siteObjectives(restored).items[1].lines[1], new RegExp(`直接损失 ${record.loss} 万`));
  }
});

test('只有累计损失的旧档不虚构本场损失或事故', () => {
  const state = createState(39);
  state.day = 801;
  state.events.fired.E17 = 510;
  state.flags._typhoon1Settled = true;
  state.stats.typhoonDamage = 330;
  state.flags.E04_choice = 'B';
  const board = siteObjectives(state);
  assert.match(board.summary, /早期记录/);
  assert.match(board.items[1].short, /旧档无单场记录/);
  assert.doesNotMatch(board.items[1].lines.join(''), /330|未触发重伤/);
  assert.match(board.items[1].lines[0], /只降塔吊/);
});


test('开挖阶段在正常生产完成时记实绩日期，读档后保持', () => {
  const state = createState(42);
  state.day = 44;
  state.packages.P01.doneDay = 26;
  state.packages.P02.startDay = 28;
  state.packages.P02.priority = 'high';
  state.packages.P02.prog = phaseWu(state, 'P02', 'EX') - 0.1;
  state.crews.earth.n = 4;
  state.weatherOverride = [{ type: 'sunny', until: 44 }];
  assert.equal(state.packages.P02.excavatedDay, undefined);
  const outputs = stepDay(state);
  assert.ok(outputs.some((item) => item.type === 'phaseDone' && item.pkg === 'P02' && item.phase === 'EX'));
  assert.equal(deserializeState(serializeState(state)).packages.P02.excavatedDay, 44);
});
