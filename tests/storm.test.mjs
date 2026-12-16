import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createState } from '../src/game/state.js';
import { deserializeState } from '../src/game/save.js';
import { applyChoice, getActiveEvent } from '../src/game/events.js';
import { siteMachinery, stormPlan } from '../src/game/site-machinery.js';
import { stepDay } from '../src/game/sim.js';
import { allocate } from '../src/game/alloc.js';
import { talkToNpc } from '../src/game/ai/talk.js';
import { craneIdle, craneShortage } from '../src/game/site-status.js';
import { prepSummary } from '../src/game/typhoon-prep.js';

const owners = new Map([['tower', 'P02']]);
function worksite() {
  const s = createState();
  s.day = 148;
  s.packages.P01.doneDay = 1;
  s.packages.P02.phaseIdx = 2;
  s.crews.structure.n = 4;
  s.cranes.n = 2;
  return s;
}

test('旧台风章节没有塔吊，选项、回话和结算不虚报降臂', () => {
  const s = deserializeState(readFileSync('assets/game/demo-saves/typhoon.json', 'utf8'));
  const e = getActiveEvent(s);
  assert.equal(s.cranes.n, 0);
  assert.doesNotMatch(e.options.map(o => o.label).join(''), /塔吊|降臂/);
  assert.doesNotMatch(applyChoice(s, e.id, 'A').reply.text, /塔吊|一台/);
  assert.equal(stormPlan(s).stopped, true);
  assert.doesNotMatch(prepSummary({ targets: [{ id: 'camp0', kind: 'camp' }], done: ['camp0'] }), /塔吊/);
});

test('老陈区分防台停吊、没租塔吊和日常缺塔吊', async () => {
  const s = worksite();
  assert.ok(craneShortage(s).total > 0);
  s.flags.typhoon1 = 'full';
  assert.equal(craneShortage(s).total, 0);
  assert.equal(craneIdle(s), 0);
  assert.match((await talkToNpc(s, 'chen')).text, /2 台塔吊都停了/);
  s.cranes.n = 0;
  assert.match((await talkToNpc(s, 'chen')).text, /没有塔吊/);
});

test('抢险按机位生效，重试重置，部分防台保留实际操作', () => {
  const s = worksite();
  const prep = { cranes: { crane0: 'tower:0', crane1: 'tower:1' }, done: ['crane1'] };
  const view = () => siteMachinery(s, allocate(s), owners, prep);
  assert.equal(view().crane('tower:0', 'tower'), 'idle');
  assert.equal(view().crane('tower:1', 'tower'), 'secured');
  prep.done = [];
  assert.equal(view().crane('tower:1', 'tower'), 'idle');
  s.flags.typhoon1 = 'partial';
  s.flags.typhoon1Cranes = ['tower:1'];
  const settled = siteMachinery(s, allocate(s), owners);
  assert.equal(settled.crane('tower:0', 'tower'), 'working');
  assert.equal(settled.crane('tower:1', 'tower'), 'secured');
});

for (const [key, day] of [['typhoon1', 150], ['typhoon2', 513]]) {
  test(key + ' 登陆两天冒雨政策不能开工，台风过后按实际派工复工', () => {
    const s = worksite();
    s.day = day;
    s.flags[key] = 'full';
    s.policies.rain = 'continue';
    const mode = () => siteMachinery(s, allocate(s), owners).crane('tower:0', 'tower');
    for (let i = 0; i < 2; i++) {
      stepDay(s);
      assert.equal(s.packages.P02.prog, 0);
      assert.equal(mode(), 'secured');
    }
    stepDay(s);
    assert.ok(s.packages.P02.prog > 0);
    assert.equal(mode(), 'working');
    s.packages.P02.priority = 'paused';
    assert.equal(mode(), 'idle');
  });
}
