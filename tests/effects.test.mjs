// tests/effects.test.mjs — 效果解释器测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseEffect, applyEffect, applyEffects, phaseWu, packageWu, packageProgress } from '../src/game/effects.js';
import { canWork } from '../src/game/alloc.js';
import { evalCond } from '../src/game/cond.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { createState } from '../src/game/state.js';

describe('effects', () => {
  it('cash +100', () => {
    const s = createState(1, '测试');
    const e = parseEffect('cash +100');
    assert.deepEqual(e, { type: 'cash', value: 100 });
    const before = s.cash;
    applyEffect(s, e);
    assert.equal(s.cash, before + 100);
    assert.equal(s.otherIncome, 100);
  });

  it('合同变更的预付款计入合同收款，事件支出计入成本', () => {
    const s = createState(1);
    const received = s.received;
    applyEffects(s, ['contract +2400', 'cash +600', 'cash -30'], ['contract +2400', 'cash +600', 'cash -30']);
    assert.equal(s.received, received + 600);
    assert.equal(s.otherIncome, 0);
    assert.equal(s.spent.event, 30);
  });

  it('aff.chen +5', () => {
    const s = createState(1, '测试');
    const e = parseEffect('aff.chen +5');
    assert.deepEqual(e, { type: 'aff', npc: 'chen', value: 5 });
    applyEffect(s, e);
    assert.equal(s.npcs.chen.aff, 5);
  });

  it('aff.all +3', () => {
    const s = createState(1, '测试');
    const e = parseEffect('aff.all +3');
    applyEffect(s, e);
    for (const npc of ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng']) {
      assert.equal(s.npcs[npc].aff, 3);
    }
  });

  it('flag well=protected', () => {
    const s = createState(1, '测试');
    const e = parseEffect('flag well=protected');
    assert.deepEqual(e, { type: 'flag', key: 'well', value: 'protected' });
    applyEffect(s, e);
    assert.equal(s.flags.well, 'protected');
  });

  it('mem chen "测试" w4', () => {
    const s = createState(1, '测试');
    const e = parseEffect('mem chen "测试记忆" w4');
    assert.deepEqual(e, { type: 'mem', npc: 'chen', text: '测试记忆', w: 4 });
    applyEffect(s, e);
    assert.equal(s.npcs.chen.mem.length, 1);
    assert.equal(s.npcs.chen.mem[0].text, '测试记忆');
    assert.equal(s.npcs.chen.mem[0].w, 4);
  });

  it('delay P07 20', () => {
    const s = createState(1, '测试');
    const e = parseEffect('delay P07 20');
    assert.deepEqual(e, { type: 'delay', target: 'P07', days: 20 });
    applyEffect(s, e);
    assert.equal(s.packages.P07.pausedUntil, s.day + 19);
  });

  it('delay 精确停工指定天数且不缩短更长的既有停工', () => {
    const s = createState(1);
    s.day = 10;
    s.packages.P01.doneDay = 1;
    applyEffect(s, parseEffect('delay P07 3'));
    for (const day of [10, 11, 12]) {
      s.day = day;
      assert.equal(canWork(s, 'P07'), false);
    }
    s.day = 13;
    assert.equal(canWork(s, 'P07'), true);
    s.packages.P07.pausedUntil = 30;
    applyEffect(s, parseEffect('delay P07 3'));
    assert.equal(s.packages.P07.pausedUntil, 30);
  });

  it('prod crane ×0.85 9d', () => {
    const s = createState(1, '测试');
    const e = parseEffect('prod crane ×0.85 9d');
    assert.deepEqual(e, { type: 'prod', trade: 'crane', mult: 0.85, days: 9 });
    applyEffect(s, e);
    assert.equal(s.prodModifiers.length, 1);
    assert.equal(s.prodModifiers[0].mult, 0.85);
  });

  it('chain E16b +32d', () => {
    const s = createState(1, '测试');
    const e = parseEffect('chain E16b +32d');
    assert.deepEqual(e, { type: 'chain', eventId: 'E16b', days: 32, prob: 1 });
    applyEffect(s, e);
    assert.equal(s.pendingEvents.length, 1);
    assert.equal(s.pendingEvents[0].eventId, 'E16b');
  });

  it('fact "测试事实" w4', () => {
    const s = createState(1, '测试');
    const e = parseEffect('fact "测试事实" w4');
    assert.deepEqual(e, { type: 'fact', text: '测试事实', w: 4 });
    applyEffect(s, e);
    assert.equal(s.facts.length, 1);
    assert.equal(s.facts[0].text, '测试事实');
  });

  it('不认识的记法抛错', () => {
    assert.throws(() => parseEffect('unknown +5'), /不认识的效果记法/);
  });

  it('emergency typhoon_prep', () => {
    const s = createState(1, '测试');
    const e = parseEffect('emergency typhoon_prep');
    assert.deepEqual(e, { type: 'emergency', key: 'typhoon_prep' });
    const before = s.cash;
    applyEffect(s, e);
    assert.ok(s.cash < before, '应急措施应扣费');
    assert.equal(s.emergency.typhoonPrepFor, s.day);
  });

  it('crew structure +2', () => {
    const s = createState(1, '测试');
    const e = parseEffect('crew structure +2');
    applyEffect(s, e);
    assert.equal(s.crews.structure.incoming.length, 1);
    assert.equal(s.crews.structure.incoming[0].n, 2);
  });

  it('payWages 实际补发现金支出并清零欠薪天数', () => {
    const s = createState(1, '测试');
    s.wagesOwed = 100;
    s.wagesOwedDays = 30;
    s.policies.wages = 'delay';
    const before = s.cash;
    applyEffect(s, parseEffect('payWages'));
    assert.equal(s.cash, before - 100);
    assert.equal(s.spent.labor, 100);
    assert.equal(s.wagesOwed, 0);
    assert.equal(s.wagesOwedDays, 0);
    assert.equal(s.policies.wages, 'ontime');
  });

  it('E09 半额付薪同时扣款并减半欠薪', () => {
    const s = createState(2);
    s.wagesOwed = 120;
    const before = s.cash;
    applyEffect(s, parseEffect('cash -{owed/2}'));
    assert.equal(s.cash, before - 60);
    assert.equal(s.spent.labor, 60);
    assert.equal(s.wagesOwed, 60);
    assert.ok(Number.isFinite(s.cash));
  });

  it('wu 只修改阶段总工作量，完成量与进度可从 state 派生', () => {
    const s = createState(3);
    const base = packageWu(s, 'P02');
    const beforeDone = s.packages.P02.wuDone;
    applyEffect(s, parseEffect('wu P02.FA +60'));
    assert.equal(s.packages.P02.wuDone, beforeDone);
    assert.equal(s.packages.P02.wuDelta.FA, 60);
    assert.equal(phaseWu(s, 'P02', 'FA'), PACKAGES.P02.wu.FA + 60);
    assert.equal(packageWu(s, 'P02'), base + 60);
    s.packages.P02.wuDone = 100;
    assert.equal(packageProgress(s, 'P02'), 100 / (base + 60));
  });

  it('chance 只序列化 state.rng，读档后可再次执行且结果确定', () => {
    const original = createState(42);
    const restored = JSON.parse(JSON.stringify(original));
    const effect = parseEffect('chance 1 cash -150 trust -5');
    applyEffect(original, effect);
    applyEffect(restored, effect);
    assert.deepEqual(restored, original);
    assert.equal(original.cash, restored.cash);
    assert.equal(original.metrics.trust, 55);
    assert.equal(Object.hasOwn(original, '_rng'), false);
    const again = JSON.parse(JSON.stringify(original));
    applyEffect(again, effect);
    applyEffect(original, effect);
    assert.deepEqual(again, original);
  });

  it('返工同步冲减质量分子和未付款产值', () => {
    const s = createState(5);
    const pkg = s.packages.P02;
    pkg.prog = 100;
    pkg.wuDone = 100;
    pkg.qSum = 7800;
    s.stats.wuDone = 100;
    s.flags._unpaidValue = 700;
    applyEffect(s, parseEffect('rework P02 20'));
    assert.equal(pkg.qSum, 6240);
    assert.equal(s.flags._unpaidValue, 560);
    s.flags._unpaidValue = 0;
    applyEffect(s, parseEffect('rework P02 20'));
    assert.equal(s.flags._unpaidValue, -140);
  });

  it('qualityAdj 立即生效且 Q 不重复叠加', () => {
    const s = createState(4);
    applyEffect(s, parseEffect('quality +2'));
    assert.equal(s.metrics.quality, 82);
    assert.equal(s.metrics.qualityAdj, 2);
    assert.equal(evalCond(s, 'Q==82'), true);
    assert.equal(evalCond(s, 'Q==84'), false);
  });
});
