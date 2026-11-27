import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDispatchReminder } from '../src/game/dispatch-reminders.js';
import { createState } from '../src/game/state.js';
import { PACKAGES } from '../src/game/data/packages.js';

function opening() {
  const state = createState(123);
  state.tutorial = { enabled: true, seen: [] };
  state.events.fired.E01 = 1;
  state.day = 2;
  return state;
}

test('开工提醒只在剧情结束后显示，已招和在途一起计数', () => {
  const state = opening();
  state.events.active = 'E01';
  assert.equal(nextDispatchReminder(state), null);
  state.events.active = null;
  state.crews.earth.n = 1;
  state.crews.earth.incoming = [{ n: 2, arrive: 7 }];
  assert.deepEqual(nextDispatchReminder(state), { id: 'earth-start', trade: 'earth', target: 4, missing: 1 });
  state.crews.earth.incoming.push({ n: 1, arrive: 7 });
  assert.equal(nextDispatchReminder(state), null);
  state.tutorial.enabled = false;
  state.crews.earth.incoming = [];
  assert.equal(nextDispatchReminder(state), null);
});

test('场平后提示结构队，到了扩编日期换成对应目标；忽略只影响当前节点', () => {
  const state = opening();
  state.day = 30;
  state.packages.P01.doneDay = 29;
  state.crews.structure.n = 4;
  assert.deepEqual(nextDispatchReminder(state), { id: 'structure-start', trade: 'structure', target: 6, missing: 2 });
  state.tutorial.dispatchDismissed = ['structure-start'];
  assert.equal(nextDispatchReminder(state), null);
  state.day = 200;
  assert.equal(nextDispatchReminder(state).target, 8);
  state.day = 330;
  assert.equal(nextDispatchReminder(state).target, 10);
  state.crews.structure.n = 10;
  assert.deepEqual(nextDispatchReminder(state), { id: 'finish-330', trade: 'finish', target: 8, missing: 8 });
});

test('进入主体才推荐塔吊；临近收尾时最多建议剩余工作面需要的数量', () => {
  const state = opening();
  state.day = 380;
  state.packages.P01.doneDay = 30;
  state.crews.structure.n = 10;
  assert.equal(nextDispatchReminder(state).trade, 'finish');
  state.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('ST');
  assert.deepEqual(nextDispatchReminder(state), { id: 'crane-start', trade: 'crane', target: 10, missing: 10 });
  for (const [id, pkg] of Object.entries(state.packages)) if (id !== 'P02') pkg.doneDay = 378;
  assert.equal(nextDispatchReminder(state).target, 4);
  state.cranes.incoming = [{ n: 4, arrive: 385 }];
  assert.equal(nextDispatchReminder(state).target, PACKAGES.P02.cap.FA);
  state.packages.P02.doneDay = 380;
  assert.equal(nextDispatchReminder(state), null);
});
