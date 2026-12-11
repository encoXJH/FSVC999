// 网架吊装（T24）：吊钩惯性、落位、碰撞、结果换算
import test from 'node:test';
import assert from 'node:assert/strict';
import * as config from '../src/game/data/config.js';
import {
  TRUSS_SEGMENTS, TRUSS_TIME_LIMIT, TRUSS_RESULT, TRUSS_SNAP, TRUSS_SLOW, TRUSS_SWAY, TRUSS_SPEED,
  TRUSS_YARD, TRUSS_SLOT_Z0, TRUSS_SLOT_GAP, TRUSS_START_HEIGHT, TRUSS_CLEAR_HEIGHT, TRUSS_FIELD, TRUSS_ATTEMPTS,
} from '../src/game/data/config.js';
import { startTrussLift, stepTrussLift, trussResult, trussStatus, slotOf, trussCanRetry } from '../src/game/truss-lift.js';

const idle = { left: false, right: false, up: false, down: false, lift: false, lower: false };
// trussStatus 里关于"机会次数"的字段（其余是原有的进度字段）
const TRUSS_ATTEMPT_FIELDS = { attempt: 1, attempts: 1, retriesLeft: 1, canRetry: 1 };

// 自动驾驶：按"预计滑行距离"提前松手，接近后降钩。
// 落地后不能主动平移（规则如此），所以要先升到 1 米高再平移，接近目标再降下来——和玩家的操作顺序一致。
const CARRY_Y = 1;
function drive(session, target, maxSteps = 3000) {
  for (let i = 0; i < maxSteps && session.phase !== 'done'; i++) {
    const h = session.hook;
    const dx = target.x - h.x, dz = target.z - h.z;
    const dist = Math.hypot(dx, dz);
    const stop = Math.hypot(h.vx, h.vz) / TRUSS_SWAY;   // 松手后还会滑多远
    const go = dist > stop + 0.3;
    const keys = go
      ? { ...idle, right: dx > 0.3, left: dx < -0.3, down: dz > 0.3, up: dz < -0.3, lift: h.y < CARRY_Y }
      : { ...idle, lower: h.y > 0 };
    const ev = stepTrussLift(session, keys, 1 / 60);
    if (ev.picked || ev.placed) return true;
  }
  return false;
}

function liftAll(wind = 0) {
  const s = startTrussLift(wind);
  for (let i = 0; i < TRUSS_SEGMENTS; i++) {
    assert.ok(drive(s, TRUSS_YARD), `第 ${i + 1} 段：吊起`);
    assert.ok(drive(s, slotOf(i)), `第 ${i + 1} 段：放稳`);
  }
  return s;
}

test('开局：空钩悬在料场上方，还没吊起任何一段', () => {
  const s = startTrussLift(0.5);
  assert.deepEqual([s.phase, s.carrying, s.placed.length, s.bumps, s.wind], ['pickup', -1, 0, 0, 0.5]);
  assert.deepEqual([s.hook.x, s.hook.z, s.hook.y], [TRUSS_YARD.x, TRUSS_YARD.z, TRUSS_START_HEIGHT]);
  const status = trussStatus(s);
  // 原有的进度字段逐项核对（整个对象比较会连带后面新增的机会次数字段）
  assert.deepEqual(Object.fromEntries(Object.entries(status).filter(([k]) => !(k in TRUSS_ATTEMPT_FIELDS))), { placed: 0, total: TRUSS_SEGMENTS, bumps: 0, left: TRUSS_TIME_LIMIT, phase: 'pickup', carrying: -1, result: null });
  // 机会次数字段：开局是第 1 次
  assert.deepEqual(Object.fromEntries(Object.entries(status).filter(([k]) => k in TRUSS_ATTEMPT_FIELDS)), { attempt: 1, attempts: TRUSS_ATTEMPTS, retriesLeft: TRUSS_ATTEMPTS - 1, canRetry: false });
  // 落点从远到近排开，离料场足够远
  assert.ok(slotOf(0).z < slotOf(TRUSS_SEGMENTS - 1).z);
  assert.ok(TRUSS_YARD.z - slotOf(TRUSS_SEGMENTS - 1).z > TRUSS_SNAP * 2, '最后一个落点不能贴着料场');
  assert.equal(slotOf(1).z - slotOf(0).z, TRUSS_SLOT_GAP);
});

test('吊钩有惯性：全速松手后还会滑行约 3 米', () => {
  const s = startTrussLift(0);
  for (let i = 0; i < 90; i++) stepTrussLift(s, { ...idle, right: true }, 1 / 60);
  const x0 = s.hook.x;
  for (let i = 0; i < 240; i++) stepTrussLift(s, idle, 1 / 60);
  const slid = s.hook.x - x0;
  assert.ok(slid > 2 && slid < 4.5, `滑行 ${slid.toFixed(2)} 米`);
  assert.ok(Math.abs(TRUSS_SPEED / TRUSS_SWAY - 3) < 0.5, '理论滑行距离 = 速度 / 阻尼');
});

test('风让吊钩自己漂：不动也会被吹动，但漂移速度低于放稳要求', () => {
  const calm = startTrussLift(0), windy = startTrussLift(1);
  for (let i = 0; i < 300; i++) { stepTrussLift(calm, idle, 1 / 60); stepTrussLift(windy, idle, 1 / 60); }
  assert.ok(Math.abs(calm.hook.x) < 0.01, '无风时不动');
  assert.ok(Math.abs(windy.hook.vx) < TRUSS_SLOW, '最大风力下漂移速度仍能放稳');
});

test('在料场但不降钩不算吊起；位置不对也不算', () => {
  const s = startTrussLift(0);
  stepTrussLift(s, idle, 1 / 60);
  assert.equal(s.phase, 'pickup', '悬在高处不算');
  s.hook.y = 0; s.hook.x = 8;
  stepTrussLift(s, idle, 1 / 60);
  assert.equal(s.phase, 'pickup', '不在料场不算');
  s.hook.x = TRUSS_YARD.x;
  const ev = stepTrussLift(s, idle, 1 / 60);
  assert.equal(ev.picked, true);
  assert.deepEqual([s.phase, s.carrying], ['place', 0]);
});

test('吊着构件停稳后不放：速度太快不算放稳', () => {
  const s = startTrussLift(0);
  s.hook.y = 0; stepTrussLift(s, idle, 1 / 60);
  assert.equal(s.phase, 'place');
  s.hook.x = slotOf(0).x; s.hook.z = slotOf(0).z; s.hook.vx = 0; s.hook.vz = TRUSS_SLOW * 2;
  stepTrussLift(s, idle, 1 / 60);
  assert.equal(s.placed.length, 0, '速度太快');
  s.hook.vz = 0; s.hook.y = 5;
  stepTrussLift(s, idle, 1 / 60);
  assert.equal(s.placed.length, 0, '没降下来');
  s.hook.y = 0;
  const ev = stepTrussLift(s, idle, 1 / 60);
  assert.equal(ev.placed, true);
  assert.deepEqual(s.placed, [0]);
});

test('6 段全部放稳、没有碰撞：整体提升', () => {
  const s = liftAll(0);
  assert.equal(s.placed.length, TRUSS_SEGMENTS);
  assert.equal(s.bumps, 0);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, TRUSS_RESULT.clean);
  assert.equal(trussResult(s), 'A');
  assert.ok(s.elapsed < TRUSS_TIME_LIMIT, `用时 ${s.elapsed.toFixed(0)} 秒`);
});

test('有风也能放满，结果不变', () => {
  const s = liftAll(1);
  assert.equal(s.placed.length, TRUSS_SEGMENTS);
  assert.equal(s.result, TRUSS_RESULT.clean);
});

test('吊得低经过已装好的段会碰撞；升到安全高度再过不会', () => {
  const low = startTrussLift(0);
  low.placed = [0]; low.carrying = 1; low.phase = 'place';
  low.hook.x = 0; low.hook.z = slotOf(0).z; low.hook.vx = 0; low.hook.vz = 0; low.hook.y = 0;
  const ev = stepTrussLift(low, idle, 1 / 60);
  assert.equal(ev.bumped, true);
  assert.equal(low.bumps, 1);

  const high = startTrussLift(0);
  high.placed = [0]; high.carrying = 1; high.phase = 'place';
  high.hook.x = 0; high.hook.z = slotOf(0).z; high.hook.vx = 0; high.hook.vz = 0; high.hook.y = TRUSS_CLEAR_HEIGHT + 0.5;
  const ev2 = stepTrussLift(high, idle, 1 / 60);
  assert.equal(ev2.bumped, false);
  assert.equal(high.bumps, 0);
});

test('有碰撞但全部放满：分块吊装', () => {
  // 用自动驾驶放满 6 段，但每次都把吊钩压低到碰撞高度，让它经过已装好的段时碰一下
  const s = startTrussLift(0);
  for (let i = 0; i < TRUSS_SEGMENTS; i++) {
    assert.ok(drive(s, TRUSS_YARD), `第 ${i + 1} 段：吊起`);
    // 放稳前把吊钩压到碰撞高度，触发一次碰撞（之后规则会把吊钩推开，再由自动驾驶送到位）
    if (i > 0) { s.hook.y = 0; s.hook.z = slotOf(i - 1).z; stepTrussLift(s, idle, 1 / 60); }
    assert.ok(drive(s, slotOf(i)), `第 ${i + 1} 段：放稳`);
  }
  assert.equal(s.placed.length, TRUSS_SEGMENTS);
  assert.ok(s.bumps >= 1, `碰撞 ${s.bumps} 次`);
  assert.equal(s.result, TRUSS_RESULT.bumped);
  assert.equal(trussResult(s), 'C');
});

test('限时到了还没放满：高空散装', () => {
  const s = startTrussLift(0);
  s.placed = [0, 1];
  for (let i = 0; i < TRUSS_TIME_LIMIT * 60 + 10 && s.phase !== 'done'; i++) stepTrussLift(s, idle, 1 / 60);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, TRUSS_RESULT.incomplete);
  assert.equal(trussStatus(s).left, 0);
  assert.equal(trussResult(s), 'B');
});

test('同输入得到同结果；结束后不再推进', () => {
  const run = () => { const s = startTrussLift(0.7); for (let i = 0; i < 600; i++) stepTrussLift(s, { ...idle, up: i % 120 < 60, left: i % 200 < 50 }, 1 / 60); return JSON.stringify(s); };
  assert.equal(run(), run());
  const done = startTrussLift(0);
  done.phase = 'done'; done.result = 'A';
  const before = JSON.stringify(done);
  stepTrussLift(done, { ...idle, left: true }, 1 / 60);
  assert.equal(JSON.stringify(done), before);
  assert.deepEqual(stepTrussLift(done, idle, 0), { picked: false, placed: false, bumped: false, finished: false });
});

test('机会次数：限时内没放满可以再试，最多用完 TRUSS_ATTEMPTS 次（和其它动手玩法一样是 2 次）', () => {
  assert.equal(TRUSS_ATTEMPTS, 2, '用户要求每个动手类游戏给两次机会（网架吊装原来是 3 次）');
  assert.deepEqual([trussStatus(startTrussLift(0)).attempt, trussStatus(startTrussLift(0)).attempts, trussStatus(startTrussLift(0)).retriesLeft],
    [1, TRUSS_ATTEMPTS, TRUSS_ATTEMPTS - 1], '开局标注：第 1 次，还剩 1 次');
  // 没结束（进行中）时不能重来
  assert.equal(trussCanRetry(startTrussLift(0)), false, '进行中不算');
  assert.equal(trussCanRetry(null), false);
  // 第 1 次：时间到了没放满（B）→ 还能重来一次
  const first = startTrussLift(0, 1);
  first.placed = [0];
  for (let i = 0; i < TRUSS_TIME_LIMIT * 60 + 10 && first.phase !== 'done'; i++) stepTrussLift(first, idle, 1 / 60);
  assert.equal(first.result, TRUSS_RESULT.incomplete);
  assert.equal(trussCanRetry(first), true, '没放满，可以再来一次');
  assert.equal(trussStatus(first).retriesLeft, TRUSS_ATTEMPTS - 1);
  // 第 1 次：放满了但有碰撞（C）→ 已经做完，不再重来（哪怕还有机会）
  const bumped = startTrussLift(0, 1);
  bumped.phase = 'done'; bumped.result = TRUSS_RESULT.bumped; bumped.placed = [0, 1, 2, 3, 4, 5];
  assert.equal(trussCanRetry(bumped), false, '限时内 6 段都放稳了：有碰撞也不再重来');
  // 第 2 次：放满了但有碰撞（C）→ 机会用完，不能再重来
  const second = startTrussLift(0, 2);
  second.phase = 'done'; second.result = TRUSS_RESULT.bumped; second.placed = [0, 1, 2, 3, 4, 5];
  assert.equal(trussCanRetry(second), false, '机会已用完');
  assert.equal(trussStatus(second).retriesLeft, 0);
  assert.equal(trussStatus(second).attempt, 2, '面板标注这是第 2 次');
  // 第 2 次没放满：同样不能再重来
  const secondMiss = startTrussLift(0, 2);
  secondMiss.phase = 'done'; secondMiss.result = TRUSS_RESULT.incomplete;
  assert.equal(trussCanRetry(secondMiss), false, '机会已用完');
  // 拿到最好的结果（A）：不用再来
  const best = startTrussLift(0, 1);
  best.phase = 'done'; best.result = TRUSS_RESULT.clean; best.placed = [0, 1, 2, 3, 4, 5];
  assert.equal(trussCanRetry(best), false, '整体提升已经是最好的结果');
  // 次数超出范围时按边界算，不会标注成第 0 次或第 3 次
  assert.equal(startTrussLift(0, 0).attempt, 1);
  assert.equal(startTrussLift(0, 99).attempt, TRUSS_ATTEMPTS);
  assert.equal(startTrussLift(0.5, 2).wind, 0.5, '重来时当天的风力不变');
});

test('场地边界：出界会反弹，不会飞出场地', () => {
  const s = startTrussLift(0);
  for (let i = 0; i < 600; i++) stepTrussLift(s, { ...idle, right: true }, 1 / 60);
  assert.ok(s.hook.x <= TRUSS_FIELD.x + 1e-9);
  assert.ok(s.hook.x > TRUSS_FIELD.x - 2, '贴着边界');
  assert.ok(TRUSS_SLOT_Z0 >= -TRUSS_FIELD.z, '落点在场地内');
});
