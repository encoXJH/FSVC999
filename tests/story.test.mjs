import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { EVENTS } from '../src/game/data/events.js';
import { QUIZ_EVENTS } from '../src/game/term-cards.js';
import { readFileSync, readdirSync } from 'node:fs';
import { deserializeState } from '../src/game/save.js';
import { skipPastBroadcasts, enqueue, getActiveEvent, applyChoice, settleHandsOn } from '../src/game/events.js';
import { siteMachinery, siteShutdown, yardCleared } from '../src/game/site-machinery.js';
import { trussReport } from '../src/game/data/truss-lift-text.js';
import { weatherFor } from '../src/game/weather.js';
import { trailSceneStatus } from '../src/game/trail-scene.js';
import { talkToNpc } from '../src/game/ai/talk.js';

function scene(id, setup = () => {}) {
  const s = createState(20230301);
  s.day = EVENTS[id]?.trigger?.day || 200;
  s.events.autoDisabled = true;
  s.flags.chen_leave = 'granted2';
  s.npcs.chen.aff = 30;
  s.crews.structure.n = 3;
  s.cranes.n = 2;
  setup(s);
  enqueue(s, id);
  return s;
}

// 每个选项从同一个事件快照独立结算，不让前一选项的结果污染下一选项。
for (const [id, event] of Object.entries({ ...EVENTS, ...QUIZ_EVENTS })) {
  test('剧情逐项结算 ' + id + ' ' + event.title, () => {
    const s = scene(id);
    const active = getActiveEvent(s);
    assert.ok(s.events.fired[id]);
    if (!active) {
      assert.ok(event.hidden, id);
      assert.ok(s.events.replies.length, id);
      return;
    }
    assert.equal(active.id, id);
    assert.ok(active.options.length);
    assert.doesNotMatch(active.text, /undefined|NaN|\{\w+\}/);
    for (const opt of active.options) {
      const copy = structuredClone(s);
      const r = applyChoice(copy, id, opt.key);
      assert.equal(r.ok, !opt.locked, id + opt.key);
      if (!r.ok) continue;
      assert.equal(copy.events.active, null);
      assert.equal(copy.events.lastChoices[id], opt.key);
      assert.ok(Number.isFinite(copy.cash));
      assert.doesNotMatch(r.reply?.text || '', /undefined|NaN|\{\w+\}/);
      if (event.kind) assert.equal(r.quiz.correct, event.options.find(o => o.key === opt.key).correct);
    }
  });
}

test('春节、讨薪、事故自查和篮球赛全场暂停，到期恢复', async () => {
  for (const [id, choice, days] of [['E08','A',15], ['E09','C',3], ['E14','A',3], ['R10','A',1]]) {
    const s = scene(id);
    applyChoice(s, id, choice);
    s.day += days - 1;
    assert.ok(siteShutdown(s));
    assert.match((await talkToNpc(s,'li')).text, /全场停工/);
    s.day++;
    assert.ok(!siteShutdown(s));
  }
});

test('单处基坑停工不影响另一处，故障塔吊检修五天', () => {
  const s = scene('R04');
  applyChoice(s,'R04','A');
  s.packages.P02.pausedUntil = s.day + 5;
  const view = () => siteMachinery(s, {P02:{earth:1},P03:{earth:1,structure:2,cranes:2}}, new Map([['a','P02'],['b','P03']]));
  const v = view();
  assert.equal(v.digging('a'),false);
  assert.equal(v.digging('b'),true);
  assert.equal(v.crane('b:0','b'),'repair');
  assert.equal(v.crane('b:1','b'),'working');
  s.day += 5;
  assert.equal(view().crane('b:0','b'),'working');
});

test('网架锁定方案切换不篡改玩家操作记录', () => {
  const s = scene('E18', s => { s.npcs.chen.aff = 0; });
  const settled = settleHandsOn(s, 'E18', 'C');
  assert.notEqual(settled.key, 'C');
  const report = trussReport({placed:6,total:6,bumps:2,result:'C'},settled.key);
  assert.match(report, /碰撞 2 次/);
  assert.match(report, /改用/);
  assert.doesNotMatch(report, /零碰撞/);
});

test('操场堆场的撤除日期随玩家的方案变化', () => {
  for (const [key,days] of [['A',5],['B',40],['C',0]]) {
    const s = scene('E21');
    applyChoice(s,'E21',key);
    if (days) assert.equal(yardCleared(s),false);
    s.day += days;
    assert.ok(yardCleared(s));
  }
});

test('古井保护、迁移、回填互斥，回填时不立保护牌', () => {
  for (const [key,well] of [['A','protected'],['B','moved'],['C','buried']]) {
    const s = scene('E03');
    applyChoice(s,'E03',key);
    s.flags._wellFollowup = true;
    const t = trailSceneStatus(s);
    assert.equal(t.well,well);
    assert.equal(t.plaque,key !== 'C');
  }
});

test('样板段检查不播报普通抽检的返工费用和结果', () => {
  const s = scene('E12', s => { s.metrics.quality = 60; });
  applyChoice(s,'E12','B');
  assert.match(s.npcLines.at(-1).text,/样板段/);
  assert.doesNotMatch(JSON.stringify(s.events.replies || []), /整改返工/);
});

test('旧档连晴覆盖不能抹掉剧本台风', () => {
  for (const day of [150,151,513,514]) assert.equal(weatherFor(5,day,[{type:'sunny',until:day+5}]).type,'typhoon');
});

test('九份章节跳过历史广播，不改当前事件、人物记忆与经济状态', () => {
  const root = 'assets/game/demo-saves/';
  for (const f of readdirSync(root).filter(f => f.endsWith('.json'))) {
    const s = deserializeState(readFileSync(root + f, 'utf8'));
    const snapshot = () => structuredClone([getActiveEvent(s),s.npcs,s.cash,s.flags,s.events.lastChoices]);
    const before = snapshot();
    skipPastBroadcasts(s);
    assert.deepEqual(snapshot(),before);
    assert.deepEqual([...s.npcLines,...s.npcUnlocks,...s.events.replies],[]);
    if (f === 'gaokao.json') assert.doesNotMatch(before[0].text,/从塔吊上下来/);
    if (f === 'semester.json') assert.doesNotMatch(before[0].text,/，晴。/);
  }
});

test('老陈获准探亲与留守分别走本校和外省两条支线', () => {
  for (const choice of ['granted2','granted5','denied']) {
    const s = scene('E16b',s => { s.flags.chen_leave = choice; });
    assert.match(getActiveEvent(s).text,choice === 'denied' ? /外省/ : /软件技术/);
    assert.match(getActiveEvent(s).text, { granted5: /五天/, granted2: /两天/, denied: /上回没赶上/ }[choice]);
    applyChoice(s,'E16b','A');
    assert.equal(!!s.flags.xiaoyu_enrolled,choice !== 'denied');
  }
});

test('开学分支不凭日期推断交付或天气', () => {
  for (const onTime of [true,false]) {
    const s = scene('E22',s => {
      s.milestones.M3.onTime = onTime;
      s.weather.today.type = 'storm';
      s.flags.xiaoyu_enrolled = true;
    });
    const e = getActiveEvent(s);
    assert.equal(e.art,onTime ? 'first_students' : null);
    assert.doesNotMatch(e.text,/，晴。/);
    assert.match(e.text,onTime ? /小雨/ : /临时安置/);
    for (const o of e.options) assert.ok(applyChoice(structuredClone(s),e.id,o.key).ok);
  }
});

test('交付前已竣工的楼不提前说学生已经入住', async () => {
  const s = createState();
  s.day = 820;
  s.milestones.M3 = {done:true,onTime:true,day:820};
  assert.doesNotMatch((await talkToNpc(s,'zheng')).text,/住进去了/);
  s.day = 916;
  assert.match((await talkToNpc(s,'zheng')).text,/住进去了/);
});

import { frameAt, recordMark, replayMarks, recordFrame } from '../src/game/timelapse.js';

test('竣工回放按两次登陆日停工，跳过采样日也能还原防台选择', () => {
  const s = createState();
  s.timelapse = { frames: [], marks: [] };
  assert.equal(recordMark(s, 'typhoon', 150), true);
  assert.equal(recordMark(s, 'typhoon', 150), false);
  assert.equal(recordMark(s, 'typhoon', 513), true);
  s.timelapse.marks = [{ kind: 'typhoon', day: 151 }];
  s.stats.typhoonReports = { typhoon1: { day: 150, level: 'full' }, typhoon2: { day: 513, level: 'partial' } };
  s.flags.typhoon2Cranes = ['a'];
  assert.deepEqual(replayMarks(s).map(m => m.day), [150, 513]);
  for (const day of [147, 153, 510, 516]) {
    s.day = day;
    assert.equal(recordFrame(s, {}), true);
  }
  assert.equal(frameAt(s, 4 / 3).machinery.crane('b'), 'secured');
  const second = frameAt(s, 20 / 3);
  assert.ok(second.typhoon);
  assert.equal(second.machinery.crane('a'), 'secured');
  assert.equal(second.machinery.crane('b'), 'idle');
  assert.equal(second.machinery.digging(), false);
  assert.equal(frameAt(s, 8).typhoon, false);
});

test('六位工友连续问话会换说法，存档恢复后接着说',async()=>{
  const {serializeState,deserializeState}=await import('../src/game/save.js');
  for(const id of ['li','chen','zhou','huang','fang','zheng']){
    const s=createState(20230301);
    const first=await talkToNpc(s,id);
    const restored=deserializeState(serializeState(s));
    const next=await talkToNpc(restored,id);
    assert.notEqual(first.text,next.text,id);
    assert.equal(next.affinityDelta,0);
    assert.doesNotMatch(next.text,/\{\w+\}/);
  }
});
