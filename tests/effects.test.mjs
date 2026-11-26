// tests/effects.test.mjs — 效果解释器测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseEffect, applyEffect } from '../src/game/effects.js';
import { createState } from '../src/game/state.js';

describe('effects', () => {
  it('cash +100', () => {
    const s = createState(1, '测试');
    const e = parseEffect('cash +100');
    assert.deepEqual(e, { type: 'cash', value: 100 });
    const before = s.cash;
    applyEffect(s, e);
    assert.equal(s.cash, before + 100);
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
    assert.equal(s.packages.P07.pausedUntil, s.day + 20);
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

  it('payWages', () => {
    const s = createState(1, '测试');
    s.wagesOwed = 100;
    s.policies.wages = 'delay';
    const e = parseEffect('payWages');
    applyEffect(s, e);
    assert.equal(s.wagesOwed, 0);
    assert.equal(s.policies.wages, 'ontime');
  });
});
