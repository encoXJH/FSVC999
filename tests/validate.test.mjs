// tests/validate.test.mjs — AI 事件校验反例
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { validateAiEvent } from '../src/game/ai/validate.js';
import { createState } from '../src/game/state.js';
import { parseEffect } from '../src/game/effects.js';

function validCard() {
  return {
    title: '一锅热汤', speaker: 'fang', text: '阿芳在食堂门口支起大锅，问大家要不要早点收工。',
    options: [
      { label: '一起喝汤', hint: '士气↑ 资金↓', tag: 'moral', reply: '碗都摆好了！', effects: [{ type: 'morale', value: 5 }, { type: 'cash', value: -20 }] },
      { label: '先干活', hint: '士气↓ 资金↑', tag: 'fast', reply: '我给大家热着。', effects: [{ type: 'morale', value: -2 }, { type: 'cash', value: 20 }] },
    ],
  };
}

describe('AI validate', () => {
  it('合法事件通过并转换效果', () => {
    const r = validateAiEvent(validCard(), createState(1));
    assert.ok(r.ok, r.reason);
    assert.equal(r.card.options[0].effects[0], 'morale 5');
  });
  it('null 选项安全作废而不抛异常', () => {
    const c = validCard(); c.options[0] = null;
    assert.doesNotThrow(() => validateAiEvent(c, createState(1)));
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('越界的 cash 整卡作废', () => {
    const c = validCard(); c.options[0].effects[1].value = -301;
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('白送的选项整卡作废', () => {
    const c = validCard(); c.options[0].effects = [{ type: 'morale', value: 5 }, { type: 'cash', value: 20 }];
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('未知效果 key 整卡作废', () => {
    const c = validCard(); c.options[0].effects[0] = { type: 'hack', value: 1 };
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('超长标题整卡作废', () => {
    const c = validCard(); c.title = '这是一个长度超过十二个字的事件标题';
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('不存在的 npc 整卡作废', () => {
    const c = validCard(); c.speaker = 'nobody';
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('给已完工的包加 delay 整卡作废', () => {
    const s = createState(1); s.packages.P06.startDay = 10; s.packages.P06.doneDay = 100;
    const c = validCard(); c.options[0].effects = [{ type: 'delay', pkg: 'P06', days: 3 }, { type: 'morale', value: 2 }];
    assert.equal(validateAiEvent(c, s).ok, false);
  });
  it('剧本专属主题整卡作废', () => {
    const c = validCard(); c.text = '台风来了，大家喝汤。';
    assert.equal(validateAiEvent(c, createState(1)).ok, false);
  });
  it('效果 type 不能利用对象原型属性绕过白名单', () => {
    for (const type of ['toString', 'constructor', '__proto__']) {
      const c = validCard();
      c.options[0].effects[0] = { type, value: 5 };
      assert.equal(validateAiEvent(c, createState(1)).ok, false, type);
    }
  });
  it('所有通过校验的转换效果都能被规则解释器 parse', () => {
    const s = createState(1);
    s.packages.P02.startDay = 10;
    const c = validCard();
    c.options[0].effects = [
      { type: 'aff', npc: 'fang', value: 5 },
      { type: 'prod', trade: 'structure', mult: 0.9, days: 3 },
      { type: 'delay', pkg: 'P02', days: 2 },
    ];
    const r = validateAiEvent(c, s);
    assert.ok(r.ok, r.reason);
    for (const option of r.card.options) {
      for (const effect of option.effects) assert.doesNotThrow(() => parseEffect(effect), effect);
    }
  });
});
