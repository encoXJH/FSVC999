import test from 'node:test';
import assert from 'node:assert/strict';
import * as cfg from '../src/game/data/config.js';
import { startExcavator, stepExcavator } from '../src/game/excavator.js';
import { startTowerCrane, stepTowerCrane } from '../src/game/tower-crane.js';
import { startTrussLift, stepTrussLift } from '../src/game/truss-lift.js';
import { startConcretePour, stepConcretePour } from '../src/game/concrete-pour.js';
import { startPitPump, stepPitPump } from '../src/game/pit-pump.js';

for (const [start, step, limit] of [
  [startExcavator, stepExcavator, cfg.EXC_TIME_LIMIT],
  [startTowerCrane, stepTowerCrane, cfg.CRANE_TIME_LIMIT],
  [startTrussLift, stepTrussLift, cfg.TRUSS_TIME_LIMIT],
  [startConcretePour, stepConcretePour, cfg.POUR_TIME_LIMIT],
  [() => startConcretePour(true), stepConcretePour, cfg.POUR_COLD_SECONDS],
  [startPitPump, stepPitPump, cfg.PUMP_TIME_LIMIT],
]) {
  test(step.name + ' 在 ' + limit + ' 秒准时结算且只结算一次', () => {
    for (const fps of [10, 30, 60, 120]) {
      const s = start();
      for (let i = 1; i < fps * limit; i++) step(s, {}, 1 / fps);
      assert.notEqual(s.phase, 'done');
      assert.equal(step(s, {}, 1 / fps).finished, true);
      assert.equal(s.elapsed, limit);
      assert.equal(step(s, {}, 1 / fps).finished, false);
    }
  });
}

test('最后只剩 1 毫秒时不能利用低帧率多翻斗卸土', () => {
  const s = { ...startExcavator(), phase: 'haul', angle: cfg.EXC_TRUCK_ANGLE,
    load: 1, bucket: 0.7, trucks: 1, truck: 2 / 3, elapsed: cfg.EXC_TIME_LIMIT - 0.001 };
  const ev = stepExcavator(s, { bucketOpen: true }, 0.1);
  assert.equal(ev.finished, true);
  assert.equal(ev.dumped, false);
  assert.equal(s.result, 'B');
});
