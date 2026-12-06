// tests/events.test.mjs — 事件系统测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { EVENTS } from '../src/game/data/events.js';
import { check, applyChoice, getActiveEvent, enqueue, enqueueCustom, fireAccidentEvent, settleHandsOn } from '../src/game/events.js';
import { createState } from '../src/game/state.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { radio } from '../src/game/ai/radio.js';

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

  it('动手玩法结算：挣到的选项被锁时改用没被锁的选项，事件不会悬着', () => {
    // 网架吊装"有磕碰"换算成 E18 的 C；C 要求老陈好感 ≥ 20。
    // 老陈好感不够时 C 被锁：若直接放弃，事件没结算，下一帧玩法会重新开始，玩家永远出不去。
    const locked = createState(1, '测试');
    locked.day = 464;
    locked.events.active = 'E18';
    locked.npcs.chen.aff = 10;
    const settled = settleHandsOn(locked, 'E18', 'C');
    assert.ok(settled, '应能结算');
    assert.equal(settled.key, 'A', 'C 被锁，按 A → B → C 找第一个没被锁的');
    assert.equal(locked.events.active, null, '事件已结算');
    assert.equal(locked.flags.E18_done, true);
    assert.equal(locked.events.lastChoices.E18, 'A');

    const open = createState(1, '测试');
    open.day = 464;
    open.events.active = 'E18';
    open.npcs.chen.aff = 30;
    assert.equal(settleHandsOn(open, 'E18', 'C').key, 'C', '没被锁就用挣到的键');

    const unknown = createState(1, '测试');
    unknown.day = 464;
    unknown.events.active = 'E18';
    unknown.npcs.chen.aff = 10;
    assert.equal(settleHandsOn(unknown, 'E18', 'Z'), null, '选项不存在时不结算');
    assert.equal(unknown.events.active, 'E18', '事件保持待答');
  });

  it('对讲的 answer_event 会结算事件并返回角色回话', async () => {
    const s = createState(1, '测试');
    s.day = 147;
    s.events.active = 'E04';
    s.events.activeSpeaker = 'zhou';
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

  it('E09b 事件级变体无选项时自动结算，不留下零按钮事件', () => {
    const paid = createState(1);
    paid.day = 30;
    paid.pendingEvents = [{ eventId: 'E09b', at: 30, prob: 1 }];
    check(paid);
    assert.equal(paid.events.active, null);
    assert.equal(paid.npcs.fang.aff, 3);
    assert.equal(paid.events.fireCounts.E09b, 1);
    assert.equal(paid.events.replies[0].text, '欠薪已结清。');

    const unpaid = createState(2);
    unpaid.day = 30;
    unpaid.policies.wages = 'delay';
    unpaid.wagesOwed = 100;
    unpaid.pendingEvents = [{ eventId: 'E09b', at: 30, prob: 1 }];
    check(unpaid);
    assert.equal(unpaid.events.active, null);
    assert.equal(unpaid.wagesOwed, 0);
    assert.equal(unpaid.policies.wages, 'ontime');
    assert.equal(unpaid.metrics.morale, 60);
    assert.equal(unpaid.npcs.fang.aff, -10);
    assert.ok(Object.values(unpaid.packages).every((pkg) => pkg.pausedUntil === 36));
  });

  it('E09 半额付薪通过完整事件路径扣款并保留另一半欠薪', () => {
    const s = createState(3);
    s.day = 40;
    s.policies.wages = 'delay';
    s.wagesOwed = 120;
    s.wagesOwedDays = 30;
    check(s);
    assert.equal(s.events.active, 'E09');
    assert.ok(s.events.activeText.includes('120 万'));
    const cash = s.cash;
    const result = applyChoice(s, 'E09', 'B');
    assert.ok(result.ok);
    assert.equal(s.cash, cash - 60);
    assert.equal(s.wagesOwed, 60);
    assert.equal(s.spent.labor, 60);
    assert.equal(s.pendingEvents[0].eventId, 'E09b');
  });

  it('重伤事件继承实际事故工程包', () => {
    const s = createState(1);
    s.packages.P02.startDay = 20;
    fireAccidentEvent(s, 'severe', 'P02');
    assert.equal(s.events.active, 'E14');
    assert.equal(s.events.activePkg, 'P02');
    assert.equal(getActiveEvent(s).pkg, 'P02');
    assert.ok(s.events.activeText.includes(PACKAGES.P02.name));
  });

  it('无选项且无效果的自定义事件自动关闭', () => {
    const s = createState(1);
    s.day = 5;
    const id = enqueueCustom(s, { title: '空事件', speaker: 'li', text: '只是通知。', options: [] });
    assert.equal(s.events.active, null);
    assert.equal(s.events.fired[id], 5);
    assert.equal(getActiveEvent(s), null);
  });

  it('事件级 modifyA 合并效果且不修改冻结的剧本定义', () => {
    const s = createState(1);
    s.day = 510;
    s.events.fired.E06 = 220;
    s.flags.typhoon1 = 'full';
    check(s);
    assert.equal(s.events.active, 'E17');
    const effects = s.events.activeOptions.find((option) => option.key === 'A').effects;
    assert.ok(effects.includes('cash -80'));
    assert.ok(effects.includes('morale 2'));
    assert.ok(effects.includes('emergency typhoon_prep free'));
    assert.ok(!EVENTS.E17.options[0].effects.includes('cash -80'));
    const cash = s.cash;
    assert.ok(applyChoice(s, 'E17', 'A').ok);
    assert.equal(s.cash, cash - 80);

    const well = createState(2);
    well.day = 60;
    well.npcs.huang.aff = -30;
    well.packages.P07.prog = 36;
    check(well);
    assert.equal(well.events.active, 'E03');
    const costs = well.events.activeOptions[0].effects.filter((effect) => effect.startsWith('cash '));
    assert.deepEqual(costs, ['cash -200']);
  });

  it('选项级 variants 替换同类效果并保留其他基础效果', () => {
    const s = createState(1);
    s.day = 330;
    s.events.fired.E06 = 220;
    s.policies.meals = 'extra';
    check(s);
    assert.equal(s.events.active, 'E08');
    const cash = s.cash;
    const morale = s.metrics.morale;
    const result = applyChoice(s, 'E08', 'C');
    assert.ok(result.ok);
    assert.equal(s.cash, cash - 250);
    assert.equal(s.metrics.morale, morale + 4);
    assert.equal(s.flags.reunion, true);
    assert.ok(s.prodModifiers.some((mod) => mod.trade === 'all' && mod.mult === 0.9));
    assert.ok(!EVENTS.E08.options[2].effects.includes('flag reunion'));
  });

  it('E07 连续雨日触发并替换正文和克隆选项中的 pkg', () => {
    const s = createState(1);
    s.packages.P07.prog = 10;
    s.packages.P07.startDay = 60;
    for (s.day = 62; s.day <= 64; s.day++) {
      s.weather.today = { type: 'heavy_rain', temp: 20 };
      check(s);
    }
    assert.equal(s.events.active, 'E07');
    assert.equal(s.events.rainStreak, 3);
    assert.equal(s.events.activePkg, 'P07');
    assert.ok(s.events.activeText.includes(PACKAGES.P07.name));
    assert.ok(!s.events.activeText.includes('{pkg}'));
    assert.ok(s.events.activeOptions.find((option) => option.key === 'B').effects.includes('delay P07 6'));
    const day = s.day;
    assert.ok(applyChoice(s, 'E07', 'B').ok);
    assert.equal(s.packages.P07.pausedUntil, day + 5);
    assert.deepEqual(EVENTS.E07.options[1].effects, ['delay {pkg} 6']);
  });

  it('fallback 与 fallbackDay 按备用条件触发并保留目标包', () => {
    const fallback = createState(1);
    fallback.day = 60;
    fallback.packages.P06.prog = 34;
    check(fallback);
    assert.equal(fallback.events.active, 'E03');
    assert.equal(fallback.events.activePkg, 'P06');

    const fallbackDay = createState(2);
    fallbackDay.day = 220;
    check(fallbackDay);
    assert.equal(fallbackDay.events.active, 'E06');
  });

  it('显式日程不受 cooldown 9999 阻断，fireCounts 和 lastChoice 驱动变体', () => {
    const heat = createState(1);
    for (const [index, day] of [140, 500, 870].entries()) {
      heat.day = day;
      if (day >= 220) heat.events.fired.E06 = 220;
      if (index === 1) delete heat.events.fireCounts.E05; // 兼容只有 fired 的旧存档
      check(heat);
      assert.equal(heat.events.active, 'E05');
      assert.equal(heat.events.fireCounts.E05, index + 1);
      if (index === 1) assert.ok(heat.events.activeText.includes('去年那桶绿豆汤'));
      if (index === 2) assert.ok(heat.events.activeText.includes('新种的香樟'));
      assert.ok(applyChoice(heat, 'E05', 'A').ok);
    }

    const checklist = createState(2);
    checklist.day = 200;
    check(checklist);
    assert.equal(checklist.events.active, 'E15');
    assert.ok(applyChoice(checklist, 'E15', 'C').ok);
    checklist.day = 560;
    checklist.events.fired.E06 = 220;
    check(checklist);
    assert.equal(checklist.events.active, 'E15');
    assert.ok(checklist.events.activeText.includes('还有 9 处'));
    assert.equal(checklist.events.lastChoices.E15, 'C');
  });

  it('E12 extraCond 与 extraEvery 独立于固定抽检日触发', () => {
    const s = createState(1);
    s.npcs.zheng.aff = -30;
    s.day = 250;
    s.events.fired.E06 = 220;
    check(s);
    assert.equal(s.events.active, 'E12');
    assert.ok(applyChoice(s, 'E12', 'A').ok);
    assert.equal(s.events.replies.at(-1).text, '抽检合格');
    s.day = 370;
    check(s);
    assert.equal(s.events.active, 'E12');
    assert.equal(s.events.fireCounts.E12, 2);
  });

  it('夜班、落后和防暑条件读取真实状态字段', () => {
    const night = createState(1);
    night.day = 300;
    night.events.fired.E06 = 220;
    night.policies.shift = 'night';
    night.stats.nightDays = 60;
    check(night);
    assert.equal(night.events.active, 'E13');

    const behind = createState(2);
    behind.day = 900;
    behind.events.fired.E06 = 220;
    behind.director.behind = 100;
    check(behind);
    assert.equal(behind.events.active, 'E25');

    const protectedHeat = createState(3);
    protectedHeat.day = 140;
    protectedHeat.emergency.heatUntil = 169;
    check(protectedHeat);
    assert.notEqual(protectedHeat.events.active, 'E05');
  });

  it('链式事件抽签会持久推进 RNG', () => {
    const s = createState(42);
    s.day = 30;
    s.pendingEvents = [{ eventId: 'E16b', at: 30, prob: 1 }];
    const before = s.rng;
    check(s);
    assert.notDeepEqual(s.rng, before);
  });

  it('队列在选择后不在同日激活，次日 check 才激活', () => {
    const s = createState(1);
    s.day = 147;
    check(s);
    enqueue(s, 'E16');
    assert.deepEqual(s.events.queue, ['E16']);
    assert.ok(applyChoice(s, 'E04', 'A').ok);
    assert.equal(s.events.active, null);
    check(s);
    assert.equal(s.events.active, null);
    assert.deepEqual(s.events.queue, ['E16']);
    s.day = 148;
    check(s);
    assert.equal(s.events.active, 'E16');
    assert.deepEqual(s.events.queue, []);
  });

  it('链式塌方继承源事件的 activePkg', () => {
    const s = createState(1);
    s.day = 64;
    s.packages.P07.prog = 10;
    s.events.active = 'E07';
    assert.ok(applyChoice(s, 'E07', 'C').ok);
    assert.equal(s.pendingEvents.length, 1);
    assert.equal(s.pendingEvents[0].pkg, 'P07');
    s.pendingEvents[0].prob = 1;
    s.day = s.pendingEvents[0].at;
    s.weather.today = { type: 'sunny', temp: 25 };
    check(s);
    assert.equal(s.events.active, null);
    assert.equal(s.accidents.light, 1);
    assert.equal(s.packages.P07.prog, 5);
  });

  it('AI 自定义事件定义随活跃和队列状态序列化并可在新注册表恢复', async () => {
    const writer = await import('../src/game/events.js?ai-writer');
    const card = {
      title: '现场协调', speaker: 'li', text: '需要经理定夺。',
      options: [{ label: '协调处理', hint: '资金↓ 士气↑', tag: 'safe', effects: ['cash -10', 'morale +1'], reply: '马上协调。' }],
    };
    const active = createState(11);
    active.day = 100;
    const activeId = writer.enqueueCustom(active, card);
    const restoredActive = JSON.parse(JSON.stringify(active));
    const activeReader = await import('../src/game/events.js?ai-active-reader');
    assert.equal(activeReader.eventById(activeId), undefined);
    assert.equal(activeReader.getActiveEvent(restoredActive).title, '现场协调');
    const cash = restoredActive.cash;
    assert.ok(activeReader.applyChoice(restoredActive, activeId, 'A').ok);
    assert.equal(restoredActive.cash, cash - 10);

    const queued = createState(12);
    queued.day = 147;
    writer.check(queued);
    const queuedId = writer.enqueueCustom(queued, card);
    assert.deepEqual(queued.events.queue, [queuedId]);
    assert.ok(writer.applyChoice(queued, 'E04', 'A').ok);
    const restoredQueued = JSON.parse(JSON.stringify(queued));
    restoredQueued.day = 148;
    const queueReader = await import('../src/game/events.js?ai-queue-reader');
    assert.equal(queueReader.eventById(queuedId), undefined);
    queueReader.check(restoredQueued);
    assert.equal(restoredQueued.events.active, queuedId);
    assert.equal(queueReader.getActiveEvent(restoredQueued).custom, true);
  });
});
