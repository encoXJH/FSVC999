import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { orderConcrete } from '../src/game/concrete.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { CONCRETE_LEAD_DAYS, CONCRETE_ORDER_WU, FINANCE_CUTOFF } from '../src/game/data/config.js';
import { serializeState, deserializeState } from '../src/game/save.js';
import { setSteward, stewardTick } from '../src/game/steward.js';

function site(id = 'P02', phase = 'ST') {
  const s = createState(20230301);
  s.packages.P01.doneDay = 1;
  s.packages[id].phaseIdx = PACKAGES[id].phases.indexOf(phase);
  s.packages[id].locks.structure = 2;
  s.crews.structure.n = 2;
  s.cranes.n = 4;
  s.concrete.stock = 12;
  return s;
}

test('手动派工和托管都按需补料，托管不另行下单或播报', () => {
  for (const on of [false, true]) {
    const s = site();
    setSteward(s, on);
    s.concrete.lastUse = 8;
    const at = s.day + CONCRETE_LEAD_DAYS;
    assert.ok(!stewardTick(s).some(line => line.includes('混凝土')));
    assert.equal(s.concrete.orders.length, 0);
    stepDay(s);
    assert.deepEqual(s.concrete.orders, [{ at, amount: CONCRETE_ORDER_WU }]);
    assert.ok(s.spent.material > 0);
  }
});

test('存档中的在途订单抵扣需求，网架开工后不重复下单', () => {
  const s = site('P12', 'TR');
  s.flags.E18_done = true;
  const manual = orderConcrete(s);
  const loaded = deserializeState(serializeState(s));
  stepDay(loaded);
  assert.ok(loaded.concrete.lastUse > 0);
  assert.deepEqual(loaded.concrete.orders, [{ at: manual.at, amount: manual.amount }]);
});

test('旧档库存见底后自动恢复网架施工，不收加急费', () => {
  const s = site('P12', 'TR');
  s.flags.E18_done = true;
  s.concrete.stock = 0;
  for (let i = 0; i <= CONCRETE_LEAD_DAYS; i++) {
    const outputs = stepDay(s);
    assert.ok(!outputs.some(e => e.type === 'concreteEmergency'));
  }
  assert.ok(s.packages.P12.prog > 0);
  assert.equal(s.concrete.emergencyCost, undefined);
});

test('没有浇筑任务、暂停或资金断供时不自动下单', () => {
  for (const change of [
    s => { s.crews.structure.n = 0; },
    s => { s.packages.P02.priority = 'paused'; },
    s => { s.cash = FINANCE_CUTOFF - 1; },
    s => { s.packages.P02.phaseIdx = PACKAGES.P02.phases.indexOf('FD'); },
  ]) {
    const s = site();
    change(s);
    stepDay(s);
    assert.equal(s.concrete.orders.length, 0);
  }
});
