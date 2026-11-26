// tests/events.test.mjs — 事件系统测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { EVENTS } from '../src/game/data/events.js';
import { check, applyChoice, getActiveEvent } from '../src/game/events.js';
import { createState } from '../src/game/state.js';
import { radio } from '../src/game/ai/radio.js';
import { setAiMode } from '../src/game/ai/llm.js';

describe('events', () => {
  it('遍历每个事件的每个选项，不抛错', () => {
    let eventCount = 0;
    let optionCount = 0;
    for (const [id, event] of Object.entries(EVENTS)) {
      if (event.hidden) continue;
      eventCount++;
      for (const opt of event.options || []) {
        optionCount++;
        const s = createState(1, '测试');
        s.day = event.trigger?.day || event.trigger?.dayMin || 100;
        // 模拟一些前置条件
        s.packages.P07.progress = 0.5;
        s.packages.P07.phase = 'EX';
        s.npcs.chen.aff = 30;
        // 激活事件
        s.events.active = id;
        // 执行选项
        const r = applyChoice(s, id, opt.key);
        assert.ok(r.ok !== undefined, `${id}.${opt.key} 应返回结果`);
      }
    }
    console.log(`已测试 ${eventCount} 个事件、${optionCount} 个选项`);
    assert.ok(eventCount > 0);
  });

  it('E04 第 147 天触发', () => {
    const s = createState(1, '测试');
    s.day = 147;
    check(s);
    assert.equal(s.events.active, 'E04');
    const active = getActiveEvent(s);
    assert.equal(active.title, '台风"杜苏芮"');
    assert.equal(active.options.length, 3);
  });

  it('E04 选 A 后写入旗标和记忆', () => {
    const s = createState(1, '测试');
    s.day = 147;
    s.events.active = 'E04';
    const r = applyChoice(s, 'E04', 'A');
    assert.ok(r.ok);
    assert.equal(s.flags.typhoon1, 'full');
    assert.ok(s.npcs.chen.mem.length > 0);
    assert.ok(s.npcs.chen.mem.some((m) => m.text.includes('降了臂')));
  });

  it('E16 选 A 后老陈好感 +30', () => {
    const s = createState(1, '测试');
    s.day = 450;
    s.events.active = 'E16';
    const before = s.npcs.chen.aff || 0;
    const r = applyChoice(s, 'E16', 'A');
    assert.ok(r.ok);
    assert.equal(s.npcs.chen.aff, before + 30);
    assert.equal(s.flags.chen_leave, 'granted5');
  });

  it('对讲的 answer_event 会结算事件并返回角色回话', async () => {
    const s = createState(1, '测试');
    s.day = 147;
    s.events.active = 'E04';
    s.events.activeSpeaker = 'zhou';
    setAiMode('offline');
    const result = await radio(s, '全面防台，塔吊全部降臂，停工两天');
    assert.equal(s.events.active, null);
    assert.equal(s.flags.typhoon1, 'full');
    assert.equal(result.speaker, 'chen');
    assert.ok(result.text.includes('一台一台降'));
  });

  it('E20 封顶致辞写入本局事实并过滤 HTML', () => {
    const s = createState(1, '测试');
    s.events.active = 'E20';
    const result = applyChoice(s, 'E20', 'A', '谢谢大家，<b>这楼有你们的名字</b>');
    assert.ok(result.ok);
    assert.equal(s.facts.at(-1).text, "封顶时你说：'谢谢大家，这楼有你们的名字'");
    assert.equal(s.facts.at(-1).w, 5);
  });

  it('同一天最多弹 1 个事件', () => {
    const s = createState(1, '测试');
    s.day = 147;
    // E04 和 E05 都在 147 天附近
    check(s);
    assert.ok(s.events.active);
    const first = s.events.active;
    // 再 check 一次，不应该弹第二个
    check(s);
    assert.equal(s.events.active, first);
  });

  it('chain 链式事件在 N 天后触发', () => {
    const s = createState(1, '测试');
    s.day = 100;
    s.pendingEvents = [{ eventId: 'E16b', at: 105, prob: 1 }];
    s.day = 105;
    check(s);
    assert.equal(s.events.active, 'E16b');
    assert.equal(getActiveEvent(s).options.length, 1);
    assert.equal(applyChoice(s, 'E16b', 'A').ok, true);
  });
});
