// tests/hands-on-retry.test.mjs — 动手玩法"规定时间内做完了没有"
// 用户定的规则：游戏已经完成就不需要"再试一次"；只有在规定时间内没完成才有这个选项。
// 各玩法的规则层给出"做完了没有"，机会次数（attempts.js）据此决定还能不能重来。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRUSS_SEGMENTS, TRUSS_TIME_LIMIT, CRANE_BEAMS, CRANE_TIME_LIMIT,
  EXC_TRUCKS, EXC_TIME_LIMIT, EXC_DIG_ANGLE, EXC_TRUCK_ANGLE, EXC_SLEW_ACCEL,
  POUR_CELLS, POUR_COLD_SECONDS, PUMP_TIME_LIMIT, PUMP_SPOTS, PUMP_SAFE_LEVEL,
} from '../src/game/data/config.js';
import { startTyphoonPrep, handleTarget, prepLevel, prepCompleted } from '../src/game/typhoon-prep.js';
import { startInspection, findHazard, inspectionResult, inspectionCompleted } from '../src/game/inspection.js';
import { startTrussLift, stepTrussLift, trussResult, trussCompleted, trussCanRetry, slotOf } from '../src/game/truss-lift.js';
import { startConcretePour, stepConcretePour, cellSpan, pourResult, pourCompleted } from '../src/game/concrete-pour.js';
import { startPitPump, stepPitPump, pumpResult, pumpCompleted } from '../src/game/pit-pump.js';
import { startTowerCrane, stepTowerCrane, craneHint, craneAim, craneKeysForView, craneResult, craneCompleted } from '../src/game/tower-crane.js';
import { startExcavator, stepExcavator, excavatorResult, excavatorCompleted } from '../src/game/excavator.js';

const DT = 1 / 60;
const idle = { left: false, right: false, up: false, down: false, lift: false, lower: false };

// 什么都不按，直到限时走完
function runOut(session, step, seconds) {
  for (let i = 0; i < Math.round(seconds / DT) + 5 && session.phase !== 'done'; i++) step(session, idle, DT);
  assert.equal(session.phase, 'done', '限时到了，游戏结束');
}

test('台风抢险：三样都点完算完成；限时到了还漏着不算完成', () => {
  const targets = [{ id: 'crane0', kind: 'crane' }, { id: 'camp0', kind: 'camp' }, { id: 'muster0', kind: 'muster' }];
  const all = startTyphoonPrep(targets);
  assert.equal(prepCompleted(all), false, '还没开始');
  for (const target of targets) handleTarget(all, target.id);
  assert.equal(prepLevel(all), 'full');
  assert.equal(prepCompleted(all), true);

  const part = startTyphoonPrep(targets);
  handleTarget(part, 'crane0');
  handleTarget(part, 'camp0');
  assert.equal(prepLevel(part), 'partial');
  assert.equal(prepCompleted(part), false, '撤人没做：没完成');
  assert.equal(prepCompleted(startTyphoonPrep([])), false, '没有目标时不算完成');
  assert.equal(prepCompleted(null), false);
});

test('安全巡检：隐患全找到算完成；只找到 5 处、限时到了，仍算没完成', () => {
  const targets = Array.from({ length: 6 }, (_, i) => ({ id: `hazard${i}`, kind: 'edge' }));
  const all = startInspection(targets);
  for (let i = 0; i < 6; i++) findHazard(all, `hazard${i}`);
  assert.equal(inspectionResult(all), 'A');
  assert.equal(inspectionCompleted(all), true);

  const five = startInspection(targets);
  for (let i = 0; i < 5; i++) findHazard(five, `hazard${i}`);
  assert.equal(inspectionResult(five), 'A', '找到 5 处已经是最好的结算');
  assert.equal(inspectionCompleted(five), false, '但还有一处没找到：没完成');
  assert.equal(inspectionCompleted(null), false);
});

test('网架吊装：6 段全放稳算完成（碰过也算）；限时到了没放满不算完成', () => {
  // 最后一段：对准最后一个落点、已经降到屋面上
  const done = startTrussLift(0, 1);
  done.phase = 'place';
  done.carrying = TRUSS_SEGMENTS - 1;
  done.placed = Array.from({ length: TRUSS_SEGMENTS - 1 }, (_, i) => i);
  done.bumps = 2;
  const slot = slotOf(TRUSS_SEGMENTS - 1);
  Object.assign(done.hook, { x: slot.x, z: slot.z, y: 0, vx: 0, vz: 0 });
  const events = stepTrussLift(done, idle, DT);
  assert.equal(events.finished, true);
  assert.equal(done.placed.length, TRUSS_SEGMENTS);
  assert.equal(trussResult(done), 'C', '放满了但碰过');
  assert.equal(trussCompleted(done), true);
  assert.equal(trussCanRetry(done), false, '做完了：没有"再试一次"（还有一次机会也不用）');

  const late = startTrussLift(0, 1);
  late.placed = [0];
  runOut(late, stepTrussLift, TRUSS_TIME_LIMIT);
  assert.equal(trussResult(late), 'B');
  assert.equal(trussCompleted(late), false);
  assert.equal(trussCanRetry(late), true, '没放满：可以再试一次');
});

// 逐格浇到 0.9（合格区间中段）；lastExtra 让最后一格多浇一点（浇过头）
function pourAll(lastExtra = 0) {
  const session = startConcretePour(true);
  for (let i = 0; i < POUR_CELLS && session.phase !== 'done'; i++) {
    const center = cellSpan(i).center;
    for (let k = 0; k < 600 && Math.abs(session.x - center) > 0.05 && session.phase !== 'done'; k++) {
      stepConcretePour(session, { left: center < session.x, right: center > session.x, pour: false }, DT);
    }
    const aim = i === POUR_CELLS - 1 ? 0.9 + lastExtra : 0.9;
    for (let k = 0; k < 900 && session.cells[i] < aim && session.phase !== 'done'; k++) {
      stepConcretePour(session, { left: false, right: false, pour: true }, DT);
    }
  }
  // 松手，等它收面结束
  for (let k = 0; k < 200 && session.phase !== 'done'; k++) stepConcretePour(session, { left: false, right: false, pour: false }, DT);
  return session;
}

test('混凝土浇筑：每一格都浇到下限算完成（浇过头也算）；限时到了还有格子没浇够不算完成', () => {
  const clean = pourAll();
  assert.equal(clean.phase, 'done');
  assert.equal(pourResult(clean), 'A');
  assert.equal(pourCompleted(clean), true);

  const spilled = pourAll(0.3);
  assert.equal(spilled.phase, 'done');
  assert.equal(pourResult(spilled), 'B', '浇够了，但最后一格溢出了');
  assert.equal(pourCompleted(spilled), true, '每一格都浇到了下限：照样算完成');

  const late = startConcretePour(true);
  runOut(late, stepConcretePour, POUR_COLD_SECONDS);
  assert.equal(pourResult(late), 'C');
  assert.equal(pourCompleted(late), false);
  assert.equal(pourCompleted(null), false);
});

test('基坑抽水：所有积水都到安全线以下算完成；限时到了还有没抽到的不算完成', () => {
  const dry = startPitPump(1);
  dry.levels = new Array(PUMP_SPOTS).fill(PUMP_SAFE_LEVEL - 0.05);
  const events = stepPitPump(dry, idle, DT);
  assert.equal(events.finished, true);
  assert.equal(pumpResult(dry), 'A');
  assert.equal(pumpCompleted(dry), true);

  const late = startPitPump(1);
  runOut(late, stepPitPump, PUMP_TIME_LIMIT);
  assert.equal(pumpResult(late), 'C');
  assert.equal(pumpCompleted(late), false);
});

// 塔吊：照着面板读数按键的自动驾驶（和 tests/tower-crane.test.mjs 里的相同）
const VIEW = { right: { x: 1, z: 0 }, forward: { x: 0, z: -1 } };
const RAISE = new Set(['raiseFromYard', 'raiseFirst', 'raiseOverBeam', 'blockedByBuilding', 'blockedByBeam', 'blockedByYard', 'hookBlocked', 'hookResting', 'onPlacedBeam']);
function driveCrane(session) {
  for (let i = 0; i < CRANE_TIME_LIMIT * 60 + 60 && session.phase !== 'done'; i++) {
    const aim = craneAim(session, VIEW), hint = craneHint(session);
    const screen = {
      left: aim.side === 'left', right: aim.side === 'right', forward: aim.depth === 'forward', back: aim.depth === 'back',
      hoistUp: RAISE.has(hint), hoistDown: hint === 'lowerAtYard' || hint === 'lowerAtTarget',
    };
    stepTowerCrane(session, craneKeysForView(screen, VIEW), DT);
  }
  return session;
}

test('塔吊吊装：5 根钢梁全放稳算完成；限时到了没吊完不算完成', () => {
  const done = driveCrane(startTowerCrane(0.2));
  assert.equal(done.phase, 'done');
  assert.equal(done.placed.length, CRANE_BEAMS);
  assert.equal(craneResult(done), 'A');
  assert.equal(craneCompleted(done), true);

  const late = startTowerCrane(0.2);
  runOut(late, stepTowerCrane, CRANE_TIME_LIMIT);
  assert.equal(craneResult(late), 'C');
  assert.equal(craneCompleted(late), false);
  assert.equal(craneCompleted(null), false);
});

// 挖掘机：自动驾驶（和 tests/excavator.test.mjs 里的相同）
const excIdle = { slewLeft: false, slewRight: false, boomDown: false, boomUp: false, bucketOpen: false, bucketClose: false };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function slewKeys(session, dAngle) {
  const left = dAngle - Math.sign(session.w) * (session.w * session.w) / (2 * EXC_SLEW_ACCEL);
  return { slewLeft: left < -0.01, slewRight: left > 0.01 };
}
function digAll() {
  const session = startExcavator();
  for (let i = 0; i < EXC_TIME_LIMIT * 60 + 600 && session.phase !== 'done'; i++) {
    let keys = excIdle;
    if (session.phase === 'dig') {
      const dAngle = wrap(EXC_DIG_ANGLE - session.angle);
      const facing = Math.abs(dAngle) < 0.12;
      keys = { ...excIdle, ...slewKeys(session, dAngle), boomDown: facing && session.boom < 0.95, bucketClose: session.bucket > 0 };
    } else {
      const dAngle = wrap(EXC_TRUCK_ANGLE - session.angle);
      const facing = Math.abs(dAngle) < 0.08;
      keys = { ...excIdle, ...slewKeys(session, dAngle), boomUp: session.boom > 0.3, bucketOpen: facing && session.boom <= 0.3 };
    }
    stepExcavator(session, keys, DT);
  }
  return session;
}

test('挖掘机出土：要装的车全部装满算完成；限时到了没装满不算完成', () => {
  const done = digAll();
  assert.equal(done.phase, 'done');
  assert.equal(done.trucks, EXC_TRUCKS);
  assert.equal(excavatorResult(done), 'A');
  assert.equal(excavatorCompleted(done), true);

  const late = startExcavator();
  runOut(late, stepExcavator, EXC_TIME_LIMIT);
  assert.equal(excavatorResult(late), 'C');
  assert.equal(excavatorCompleted(late), false);
  assert.equal(excavatorCompleted(null), false);
});
