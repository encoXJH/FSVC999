// 塔吊吊装（E27）：按画面方向移动吊钩、升降、钢梁摆动、支撑面（不穿模）、放稳判定、结果换算、默认机位
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CRANE_BEAMS, CRANE_TIME_LIMIT, CRANE_HOOK_SPEED, CRANE_HOOK_ACCEL, CRANE_HOIST_SPEED, CRANE_HOOK_DROP, CRANE_HOOK_HALF, CRANE_HOOK_REACH, CRANE_HOOK_GAP, CRANE_RIG,
  CRANE_BEAM_H, CRANE_BEAM_W, CRANE_BEAM_LEN, CRANE_SLOT_X, CRANE_YARD_Z, CRANE_YARD_FLOOR, CRANE_ROOF, CRANE_START_HEIGHT, CRANE_SLOW, CRANE_BUMP,
  CRANE_TROLLEY_MIN, CRANE_JIB, CRANE_HEIGHT, CRANE_ANGLE_MIN, CRANE_ANGLE_MAX, CRANE_RESULT, CRANE_SWAY_MAX, CRANE_PLACE_X, CRANE_PLACE_Z, CRANE_PICK_Z,
} from '../src/game/data/config.js';
import {
  startTowerCrane, stepTowerCrane, craneHint, craneAim, craneKeysForView, craneStatus, craneResult, craneTarget, supportTop,
  LANE_X, BUILDING, YARD, AREA, YARD_SEAT, ROOF_SEAT, TRAVEL_HEIGHT,
} from '../src/game/tower-crane.js';
import { fitCraneShot, craneKeyPoints } from '../src/game/tower-crane-shot.js';

const idle = { left: false, right: false, forward: false, back: false, hoistUp: false, hoistDown: false };
const DT = 1 / 60;
const VIEW = { right: { x: 1, z: 0 }, forward: { x: 0, z: -1 } };   // 默认机位：画面右方 = +x，画面前方 = -z（往楼那边）
const HALF_LEN = CRANE_BEAM_LEN / 2, HALF_W = CRANE_BEAM_W / 2, RISE = CRANE_RIG + CRANE_BEAM_H / 2;
const PAD_FLOOR = CRANE_YARD_FLOOR + CRANE_HOOK_DROP + CRANE_HOOK_GAP;   // 空钩落在料场垫木上的高度
// 料场里两根钢梁之间的空隙（1 号料位和 2 号料位的中点）：吊钩在这里降到最低也不会吊起、不会被钢梁挡住
const GAP_X = (LANE_X[0] + LANE_X[1]) / 2;
const RAISE = new Set(['raiseFromYard', 'raiseFirst', 'raiseOverBeam', 'blockedByBuilding', 'blockedByBeam', 'blockedByYard', 'hookBlocked', 'hookResting', 'onPlacedBeam']);

// 照着面板读数按键的自动驾驶：每一步只看 craneAim 给的屏幕键和 craneHint 给的升降——和真人看面板操作一样
function autopilot(s, { maxSteps = CRANE_TIME_LIMIT * 60 + 60, onStep = null, dt = DT } = {}) {
  const perBeam = [];
  let start = 0;
  for (let i = 0; i < maxSteps && s.phase !== 'done'; i++) {
    const aim = craneAim(s, VIEW), hint = craneHint(s);
    const screen = {
      left: aim.side === 'left', right: aim.side === 'right', forward: aim.depth === 'forward', back: aim.depth === 'back',
      hoistUp: RAISE.has(hint), hoistDown: hint === 'lowerAtYard' || hint === 'lowerAtTarget',
    };
    const ev = stepTowerCrane(s, craneKeysForView(screen, VIEW), dt);
    onStep?.(ev, screen, hint);
    if (s.placed.length > perBeam.length) { perBeam.push(s.elapsed - start); start = s.elapsed; }
  }
  return perBeam;
}
const run = (s, keys, seconds, dt = DT) => { for (let i = 0; i < Math.round(seconds / dt); i++) stepTowerCrane(s, { ...idle, ...keys }, dt); };
// 吊具底（空钩）或钢梁底（吊着）离正下方支撑面的高度：测试自己按规则算，不依赖 craneStatus
function clearance(s) {
  const carrying = s.carrying >= 0;
  const x = s.x + (carrying ? s.sway.x : 0), z = s.z + (carrying ? s.sway.z : 0);
  const under = supportTop(s, x, z, carrying ? HALF_W : CRANE_HOOK_HALF, carrying ? HALF_LEN : CRANE_HOOK_REACH);
  return s.h - (carrying ? RISE : CRANE_HOOK_DROP) - under;
}
// 直接摆出一个"吊着第 j 根、已经放稳 placed"的局面
function carryingSession(placed, j, x, z, h) {
  const s = startTowerCrane(0);
  s.phase = 'place'; s.carrying = j; s.used = [...placed, j]; s.placed = [...placed];
  s.x = x; s.z = z; s.h = h;
  s.angle = Math.atan2(z, x); s.r = Math.hypot(x, z);
  return s;
}
function lcg(seed) { let v = seed >>> 0; return () => { v = (Math.imul(v, 1664525) + 1013904223) >>> 0; return v / 4294967296; }; }

test('开局：空钩悬在 1 号钢梁上方，提示先降下去吊起', () => {
  const s = startTowerCrane(0.3);
  assert.deepEqual([s.x, s.z, s.h, s.vx, s.vz, s.carrying, s.phase, s.placed.length, s.used.length, s.bumps], [LANE_X[0], CRANE_YARD_Z, CRANE_START_HEIGHT, 0, 0, -1, 'pickup', 0, 0, 0]);
  assert.equal(craneHint(s), 'lowerAtYard');
  assert.equal(craneTarget(s).kind, 'lane');
  // 布局：5 个料位、5 个落点一一对应，料位比落点靠近塔身
  assert.equal(LANE_X.length, CRANE_BEAMS);
  assert.deepEqual([...LANE_X], CRANE_SLOT_X.map((x) => x - 4));
  assert.ok(YARD.z0 > BUILDING.z1, '料场紧挨着楼的南侧');
  assert.ok(CRANE_SLOT_X.at(-1) < CRANE_JIB && Math.hypot(LANE_X[0], CRANE_YARD_Z) > CRANE_TROLLEY_MIN, '料位和落点都在大臂够得着的范围内');
});

test('三个动作各管各的：左右、前后、升降互不影响', () => {
  const s = startTowerCrane(0);
  s.x = GAP_X;   // 两根钢梁之间：降到最低也不会吊起
  run(s, { right: true }, 1);
  assert.ok(s.x - GAP_X > CRANE_HOOK_SPEED * 0.85 && s.x - GAP_X <= CRANE_HOOK_SPEED, `按 D 一秒，吊钩右移 ${(s.x - GAP_X).toFixed(2)} 米（扣掉起步的加速段）`);
  assert.ok(Math.abs(s.z - CRANE_YARD_Z) < 1e-9, `左右不影响前后（z = ${s.z}）`);
  assert.equal(s.h, CRANE_START_HEIGHT, '左右不影响高度');
  const x1 = s.x;
  run(s, { forward: true }, 0.5);
  assert.ok(s.z < CRANE_YARD_Z - 2, `按 W 半秒，吊钩前移 ${(CRANE_YARD_Z - s.z).toFixed(2)} 米（扣掉起步的加速段）`);
  assert.ok(Math.abs(s.x - x1) < 0.8, '前后不影响左右（只因惯性滑行一点点）');
  run(s, {}, 0.5);   // 等惯性停住
  const z1 = s.z;
  run(s, { hoistUp: true }, 0.5);
  assert.ok(Math.abs(s.h - CRANE_START_HEIGHT - CRANE_HOIST_SPEED * 0.5) < 0.01, '按 Q 半秒，吊钩升高一半的行程');
  assert.ok(Math.abs(s.z - z1) < 1e-9, '升降不影响位置');
});

test('吊钩有惯性：松开后还会再滑一小段才停；斜着走不比直着快', () => {
  const s = startTowerCrane(0);
  s.x = GAP_X;
  run(s, { right: true }, 1);
  assert.ok(s.vx > CRANE_HOOK_SPEED * 0.95, '一秒后接近全速');
  const x0 = s.x;
  run(s, {}, 1);
  assert.equal(s.vx, 0, '松手后最终停住');
  const coast = s.x - x0;
  assert.ok(coast > 0.3 && coast < 1, `松手后又滑了 ${coast.toFixed(2)} 米`);
  const d = startTowerCrane(0);
  d.x = GAP_X;
  run(d, { right: true, forward: true }, 0.6);
  assert.ok(Math.hypot(d.vx, d.vz) <= CRANE_HOOK_SPEED + 1e-9, '斜着走速度不超过全速');
});

test('出不了作业范围：平台四周、大臂长度、回转角、高度上下限', () => {
  const within = (s) => {
    assert.ok(s.x >= AREA.x0 - 1e-9 && s.x <= AREA.x1 + 1e-9 && s.z >= AREA.z0 - 1e-9 && s.z <= AREA.z1 + 1e-9, `出了平台 (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`);
    assert.ok(s.r <= CRANE_JIB + 1e-9 && s.r >= CRANE_TROLLEY_MIN - 1e-9, `小车出了大臂 ${s.r.toFixed(2)}`);
    assert.ok(s.angle >= CRANE_ANGLE_MIN - 1e-9 && s.angle <= CRANE_ANGLE_MAX + 1e-9, `回转出了范围 ${s.angle.toFixed(3)}`);
    assert.ok(s.h >= 0 && s.h <= CRANE_HEIGHT, `高度出了范围 ${s.h.toFixed(2)}`);
  };
  const up = startTowerCrane(0);
  run(up, { hoistUp: true }, 4);
  assert.equal(up.h, CRANE_HEIGHT, '吊钩升到顶');
  within(up);
  const left = startTowerCrane(0);
  run(left, { left: true }, 4);
  assert.ok(Math.abs(left.x - AREA.x0) < 1e-6, `吊钩停在平台左沿（x = ${left.x}）`);
  within(left);
  const right = startTowerCrane(0);
  run(right, { right: true, hoistUp: true }, 6);
  within(right);
  const forward = startTowerCrane(0);
  run(forward, { forward: true, hoistUp: true }, 6);
  within(forward);
  const low = startTowerCrane(0);
  low.x = GAP_X;   // 两根钢梁之间
  run(low, { hoistDown: true }, 4);
  assert.ok(Math.abs(low.h - PAD_FLOOR) < 1e-9, `空钩降到底：停在垫木上方（h = ${low.h}）`);
  within(low);
});

test('在料场降下去就吊起；不在钢梁上、不在中间、高度不够都不算', () => {
  const s = startTowerCrane(0);
  run(s, { hoistDown: true }, 2);
  assert.ok(Math.abs(s.h - YARD_SEAT) < 1e-9, `吊具停在钢梁顶面上方 0.1 米（h = ${s.h}）`);
  assert.deepEqual([s.phase, s.carrying, s.used], ['place', 0, [0]]);
  // 不在钢梁上：降到垫木也不会吊起
  const gap = startTowerCrane(0);
  gap.x = GAP_X;
  run(gap, { hoistDown: true }, 2);
  assert.deepEqual([gap.phase, gap.carrying], ['pickup', -1]);
  assert.ok(Math.abs(gap.h - PAD_FLOOR) < 1e-9, '吊具停在垫木上方');
  // 压在钢梁上但不在中间：吊不起来，提示挪到中间
  const end = startTowerCrane(0);
  end.z = CRANE_YARD_Z + 3;
  run(end, { hoistDown: true }, 2);
  assert.ok(Math.abs(end.h - YARD_SEAT) < 1e-9, `吊具搁在钢梁的一端（h = ${end.h}）`);
  assert.equal(end.phase, 'pickup');
  assert.equal(craneHint(end), 'hookResting', '搁在钢梁一端：先升起来');
  end.h = 6;
  assert.equal(craneHint(end), 'toBeamMiddle', '升起来之后：挪到钢梁中间');
  // 悬在半空：不算
  const high = startTowerCrane(0);
  high.h = YARD_SEAT + 1;
  run(high, {}, 0.5);
  assert.equal(high.phase, 'pickup');
});

test('下降取梁不穿模：吊具一直按 E 也停在钢梁上方；吊起后钢梁不会压进垫木或旁边的钢梁', () => {
  // 用户反馈"下降取东西还是会有穿模"。这里逐步检查：吊具底 / 钢梁底始终不低于正下方的支撑面。
  const s = startTowerCrane(0);
  let minGap = Infinity;
  for (let i = 0; i < 240; i++) { stepTowerCrane(s, { ...idle, hoistDown: true }, DT); minGap = Math.min(minGap, clearance(s)); }
  assert.equal(s.carrying, 0);
  assert.ok(minGap >= CRANE_HOOK_GAP - 1e-9, `取梁过程中最低离支撑面 ${minGap.toFixed(4)} 米`);
  // 吊起后继续按 E：钢梁底停在垫木上方
  for (let i = 0; i < 120; i++) { stepTowerCrane(s, { ...idle, hoistDown: true }, DT); minGap = Math.min(minGap, clearance(s)); }
  assert.equal(s.h, CRANE_YARD_FLOOR + RISE + CRANE_HOOK_GAP, '钢梁底离垫木 0.1 米');
  // 贴着垫木时按 D：搁在垫木上的钢梁不能拖着走，位置不变，提示先升起来
  for (let i = 0; i < 180; i++) { stepTowerCrane(s, { ...idle, right: true }, DT); minGap = Math.min(minGap, clearance(s)); }
  assert.ok(Math.abs(s.x - LANE_X[0]) < 1e-9 && Math.abs(s.z - CRANE_YARD_Z) < 1e-9, `搁在垫木上的钢梁不能拖着走（位置 (${s.x}, ${s.z})）`);
  assert.equal(craneHint(s), 'raiseFromYard');
  // 升起来 0.3 米再往旁边推：被 2 号钢梁挡住，过不去
  s.h += 0.3;
  for (let i = 0; i < 180; i++) { stepTowerCrane(s, { ...idle, right: true }, DT); minGap = Math.min(minGap, clearance(s)); }
  assert.ok(s.x <= LANE_X[1] - HALF_W - HALF_W + 1e-9, `被 2 号钢梁挡住（x = ${s.x.toFixed(2)}）`);
  assert.equal(s.blockedBy, 'yard');
  assert.equal(craneHint(s), 'blockedByYard');
  assert.ok(minGap >= CRANE_HOOK_GAP - 1e-9, `全程最低离支撑面 ${minGap.toFixed(4)} 米`);
});

test('钢梁会摆动：吊着的时候突然停住，钢梁甩出去；等一会儿自己稳住；摆幅有上限', () => {
  const s = startTowerCrane(0);
  run(s, { hoistDown: true }, 2);
  run(s, { hoistUp: true }, 2.5);
  run(s, { right: true }, 1);
  let swung = 0;
  for (let i = 0; i < 180; i++) { stepTowerCrane(s, idle, DT); swung = Math.max(swung, Math.hypot(s.sway.x, s.sway.z)); }
  assert.ok(swung > 0.2, `急停后钢梁甩出去 ${swung.toFixed(2)} 米`);
  run(s, {}, 15);
  assert.ok(Math.hypot(s.sway.x, s.sway.z) < 0.05, '等 15 秒后稳住');
  assert.ok(Math.hypot(s.sway.vx, s.sway.vz) < CRANE_SLOW, '摆动速度也降下来了');
  // 摆幅有上限
  const big = carryingSession([], 0, GAP_X, CRANE_YARD_Z, TRAVEL_HEIGHT);
  for (let k = 0; k < 8; k++) { run(big, { right: true }, 0.4); run(big, { left: true }, 0.4); }
  assert.ok(Math.hypot(big.sway.x, big.sway.z) <= CRANE_SWAY_MAX + 1e-9, '摆幅不会超过封顶');
  // 风力越大甩得越远
  const swing = (wind) => { const w = carryingSession([], 0, GAP_X, CRANE_YARD_Z, TRAVEL_HEIGHT); w.wind = wind; run(w, { right: true }, 1); let m = 0; for (let i = 0; i < 180; i++) { stepTowerCrane(w, idle, DT); m = Math.max(m, Math.hypot(w.sway.x, w.sway.z)); } return m; };
  assert.ok(swing(0.9) > swing(0.2), `暴雨天甩得比晴天远（${swing(0.9).toFixed(2)} > ${swing(0.2).toFixed(2)}）`);
});

test('放稳要同时满足三个条件：对准、落座、摆动够小', () => {
  const t = { x: CRANE_SLOT_X[0], z: 0 };
  const high = carryingSession([], 0, t.x, t.z, ROOF_SEAT + 5);
  run(high, {}, 0.5);
  assert.equal(high.placed.length, 0, '高度没到位');
  const off = carryingSession([], 0, t.x + CRANE_PLACE_X + 0.6, t.z, ROOF_SEAT);
  run(off, {}, 0.5);
  assert.equal(off.placed.length, 0, '没对准');
  const swaying = carryingSession([], 0, t.x, t.z, ROOF_SEAT);
  swaying.sway = { x: 0, z: 0, vx: 3, vz: 0 };
  for (let i = 0; i < 5; i++) stepTowerCrane(swaying, idle, DT);
  assert.equal(swaying.placed.length, 0, '摆动太大');
  const ok = carryingSession([], 0, t.x, t.z, ROOF_SEAT);
  const ev = stepTowerCrane(ok, idle, DT);
  assert.equal(ev.placed, true);
  assert.deepEqual([ok.placed, ok.carrying, ok.phase], [[0], -1, 'pickup']);
  // 已经放稳的落点不能再放
  const again = carryingSession([0], 1, t.x, t.z, ROOF_SEAT);
  run(again, {}, 0.5);
  assert.deepEqual(again.placed, [0], '不会叠在已装好的梁上');
});

test('5 根全部放稳、没有碰撞：吊装班组得力（A）；限时要够用', () => {
  const s = startTowerCrane(0.3);
  const perBeam = autopilot(s);
  assert.equal(s.placed.length, CRANE_BEAMS, `放稳 ${s.placed.length}/${CRANE_BEAMS}`);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, CRANE_RESULT.clean);
  assert.equal(craneResult(s), 'A');
  const ratio = s.elapsed / CRANE_TIME_LIMIT;
  console.log(`  照着读数吊完 5 根用了 ${s.elapsed.toFixed(1)} 秒（限时 ${CRANE_TIME_LIMIT} 秒，占 ${(ratio * 100).toFixed(0)}%），每根 ${perBeam.map((t) => t.toFixed(1)).join('、')} 秒`);
  assert.ok(ratio < 0.3, `完美操作用了 ${s.elapsed.toFixed(1)} 秒，要给真人留出 3 倍以上的余量`);
  assert.ok(ratio > 0.1, '也不能太轻松');
});

test('没吊完就到时间：改用汽车吊（C）；只吊 2 根也是 C', () => {
  const s = startTowerCrane(0);
  s.placed = [0, 1];
  run(s, {}, CRANE_TIME_LIMIT + 1);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, CRANE_RESULT.incomplete);
  assert.equal(craneResult(s), 'C');
  assert.equal(craneStatus(s).left, 0);
  const few = startTowerCrane(0.3);
  for (let i = 0; i < CRANE_TIME_LIMIT * 60 + 60 && few.phase !== 'done' && few.placed.length < 2; i++) {
    const aim = craneAim(few, VIEW), hint = craneHint(few);
    stepTowerCrane(few, craneKeysForView({ left: aim.side === 'left', right: aim.side === 'right', forward: aim.depth === 'forward', back: aim.depth === 'back', hoistUp: RAISE.has(hint), hoistDown: hint === 'lowerAtYard' || hint === 'lowerAtTarget' }, VIEW), DT);
  }
  assert.equal(few.placed.length, 2);
  run(few, {}, CRANE_TIME_LIMIT);
  assert.equal(few.result, CRANE_RESULT.incomplete);
});

test('吊着的钢梁贴着已装好的梁算碰撞；升到它上方再过不算；同一次接触只记一次', () => {
  const near = CRANE_SLOT_X[0] + CRANE_BEAM_W + CRANE_BUMP - 0.1;
  const s = carryingSession([0], 1, near, 0, ROOF_SEAT);
  let bumped = 0;
  for (let i = 0; i < 60; i++) { const ev = stepTowerCrane(s, idle, DT); if (ev.bumped) bumped++; }
  assert.equal(s.bumps, 1, '贴着不动 1 秒只记 1 次');
  assert.equal(bumped, 1);
  assert.equal(craneHint(s), 'onPlacedBeam');
  assert.equal(craneResult(s), CRANE_RESULT.incomplete, '没放满时碰撞不影响结果');
  // 升到它上方：不碰
  const high = carryingSession([0], 1, near, 0, TRAVEL_HEIGHT);
  run(high, {}, 1);
  assert.equal(high.bumps, 0, '从上方过不碰');
  // 离开再回来：算第二次
  run(s, { hoistUp: true }, 1);
  assert.equal(s.touching, false, '升高之后不再贴着');
  run(s, { hoistDown: true }, 1);
  assert.equal(s.bumps, 2, '离开再回来算第二次');
  assert.equal(s.placed.length, 1, '没有放进任何落点');
  // 全部放稳但有碰撞：B
  const b = startTowerCrane(0);
  b.placed = [0, 1, 2, 3, 4]; b.bumps = 1;
  assert.equal(craneResult(b), CRANE_RESULT.bumped);
});

test('当前步骤：回料场、挪到中间、降下去吊起、先升高、送到落点、降到位、等稳住', () => {
  const s = startTowerCrane(0);
  assert.equal(craneHint(s), 'lowerAtYard');
  s.x = GAP_X; s.h = 12;
  assert.equal(craneHint(s), 'toYard');
  s.x = LANE_X[0]; s.z = CRANE_YARD_Z + 3; s.h = 6;
  assert.equal(craneHint(s), 'toBeamMiddle');
  s.z = CRANE_YARD_Z; s.h = YARD_SEAT;
  stepTowerCrane(s, idle, DT);
  assert.equal(craneHint(s), 'raiseFromYard', '刚吊起：钢梁贴着垫木，先升起来');
  s.h = TRAVEL_HEIGHT;
  s.h = TRAVEL_HEIGHT;
  assert.equal(craneHint(s), 'toTarget');
  s.x = CRANE_SLOT_X[0]; s.z = 0; s.h = ROOF_SEAT + 2;
  assert.equal(craneHint(s), 'lowerAtTarget');
  s.h = ROOF_SEAT;
  s.sway = { x: 0, z: 0, vx: 2, vz: 0 };
  assert.equal(craneHint(s), 'waitSteady');
  // 落在屋面上、前面有已装好的梁挡着：先升起来
  assert.equal(craneHint(carryingSession([0, 1], 2, CRANE_SLOT_X[0] + 1.4, 0, ROOF_SEAT)), 'raiseFirst');
  // 楼顶上一根梁都没有、低空往楼那边走：提示升到楼顶以上（不能说"前面有已装好的梁挡着"）
  assert.equal(craneHint(carryingSession([], 0, LANE_X[0], CRANE_YARD_Z, 8)), 'blockedByBuilding');
  // 楼顶上有梁挡着、高度不够：提示升到它上方
  assert.equal(craneHint(carryingSession([0, 1], 2, CRANE_SLOT_X[0] + 1.4, 0, ROOF_SEAT + 0.55)), 'raiseOverBeam');
  s.phase = 'done';
  assert.equal(craneHint(s), null);
});

test('同输入得到同结果；结束后不再推进', () => {
  const play = () => {
    const s = startTowerCrane(0.5), rnd = lcg(7);
    let keys = { ...idle };
    for (let i = 0; i < 1500; i++) {
      if (i % 20 === 0) keys = { left: rnd() < 0.3, right: rnd() < 0.3, forward: rnd() < 0.3, back: rnd() < 0.3, hoistUp: rnd() < 0.4, hoistDown: rnd() < 0.3 };
      stepTowerCrane(s, keys, DT);
    }
    return JSON.stringify(s);
  };
  assert.equal(play(), play());
  const done = startTowerCrane(0);
  done.phase = 'done'; done.result = 'A';
  const before = JSON.stringify(done);
  stepTowerCrane(done, { ...idle, left: true, hoistUp: true }, DT);
  assert.equal(JSON.stringify(done), before);
});

test('只看面板读数就能通关：照着 craneAim 和 craneHint 按键，5 根全部放稳', () => {
  // 用户反馈"这个塔吊玩都没法玩"。现在读数直接写"按 A 左移（还差 N 米）"，这一条固定住"照着读数就能通关"。
  const s = startTowerCrane(0.9);
  const perBeam = autopilot(s);
  assert.equal(s.placed.length, CRANE_BEAMS, `放稳 ${s.placed.length}/${CRANE_BEAMS}`);
  assert.equal(s.bumps, 0);
  assert.equal(s.result, CRANE_RESULT.clean);
  assert.ok(Math.max(...perBeam) < 12, `每根用时 ${perBeam.map((t) => t.toFixed(1)).join('、')} 秒`);
  assert.ok(s.elapsed < CRANE_TIME_LIMIT * 0.3, `照着读数用时 ${s.elapsed.toFixed(1)} 秒，要给真人留出 3 倍以上的余量`);
});

test('读数按画面方向：转了视角之后"左"还是画面左边，按键跟着换算', () => {
  const s = startTowerCrane(0);
  s.x = LANE_X[0] + 2;   // 在 1 号钢梁右边 2 米
  const front = craneAim(s, VIEW);
  assert.deepEqual([front.side, front.depth, front.sideMeters], ['left', null, 2]);
  // 镜头转到背面：画面左方变成世界 +x
  const back = { right: { x: -1, z: 0 }, forward: { x: 0, z: 1 } };
  const turned = craneAim(s, back);
  assert.deepEqual([turned.side, turned.depth], ['right', null]);
  assert.deepEqual(craneKeysForView({ ...idle, left: true }, back), { ...idle, right: true }, '转了 180° 之后按 A，吊钩往世界 +x 走');
  assert.deepEqual(craneKeysForView({ ...idle, left: true }, VIEW), { ...idle, left: true });
  // 镜头从侧面看：前后变成世界 x
  const side = { right: { x: 0, z: 1 }, forward: { x: -1, z: 0 } };
  const fromSide = craneAim(s, side);
  assert.deepEqual([fromSide.side, fromSide.depth, fromSide.depthMeters], [null, 'forward', 2]);
  // 对准之后不再提示按键
  const aligned = craneAim(startTowerCrane(0), VIEW);
  assert.deepEqual([aligned.side, aligned.depth, aligned.sideOk, aligned.depthOk], [null, null, true, true]);
  // 吊着钢梁时：容差是放稳的容差
  const carrying = carryingSession([], 0, CRANE_SLOT_X[0] - 1.2, 0, TRAVEL_HEIGHT);
  const aim = craneAim(carrying, VIEW);
  assert.deepEqual([aim.side, aim.sideMeters > 1.1, aim.depth], ['right', true, null]);
  // 镜头正俯视时退回默认方向，不产生 NaN
  const top = craneAim(s, { right: { x: 0, z: 0 }, forward: { x: 0, z: 0 } });
  assert.deepEqual([top.side, top.depth], ['left', null]);
});

test('5 根全部放稳之后，提示和读数都不抛错（面板在结束的那一帧还会刷新一次）', () => {
  // 用户反馈"游戏似乎无法正常操作"。原因之一：吊完第 5 根的那一帧，面板刷新读数时去取第 6 个落点并抛错，整局被错误面板冻住。
  const s = startTowerCrane(0.3);
  autopilot(s);
  assert.equal(s.phase, 'done');
  assert.equal(s.placed.length, CRANE_BEAMS);
  let error = null;
  try { craneStatus(s); craneHint(s); craneAim(s, VIEW); craneTarget(s); craneKeysForView(idle, VIEW); } catch (e) { error = e; }
  assert.equal(error, null, `结束后读数抛错：${error?.message}`);
  assert.deepEqual(craneAim(s, VIEW), { side: null, sideMeters: 0, sideOk: true, depth: null, depthMeters: 0, depthOk: true });
});

test('贴近支撑面时摆动收敛：落座时钢梁在吊钩正下方，不会插进旁边的梁里', () => {
  const s = carryingSession([1], 0, CRANE_SLOT_X[0], 0, ROOF_SEAT + 0.5);
  s.sway = { x: 2.5, z: 0, vx: 3, vz: 0 };
  let minGap = Infinity;
  for (let i = 0; i < 180; i++) { stepTowerCrane(s, idle, DT); minGap = Math.min(minGap, clearance(s)); }
  assert.ok(Math.hypot(s.sway.x, s.sway.z) < 0.05, `离屋面 0.5 米时摆幅收到 ${Math.hypot(s.sway.x, s.sway.z).toFixed(3)} 米`);
  assert.ok(minGap >= CRANE_HOOK_GAP - 1e-9, `钢梁底最低离支撑面 ${minGap.toFixed(4)} 米`);
  // 高空时摆幅不受这个限制
  const free = carryingSession([1], 0, CRANE_SLOT_X[0], 0, TRAVEL_HEIGHT);
  free.sway = { x: 1.5, z: 0, vx: 0, vz: 0 };
  stepTowerCrane(free, idle, DT);
  assert.ok(Math.hypot(free.sway.x, free.sway.z) > 1, '高空时照样摆');
});

test('任何操作都不穿模：乱按 12 局（60 帧和 10 帧每秒两种帧率），吊具底 / 钢梁底始终不低于支撑面', () => {
  let steps = 0, minGap = Infinity;
  for (const dt of [DT, 0.1]) {
    for (let seed = 1; seed <= 12; seed++) {
      const s = startTowerCrane(seed / 12), rnd = lcg(seed * 97 + (dt > 0.05 ? 1 : 0));
      let keys = { ...idle }, hold = 0;
      for (let i = 0; i < CRANE_TIME_LIMIT / dt + 10 && s.phase !== 'done'; i++) {
        if (--hold <= 0) {
          hold = 6 + Math.floor(rnd() * 40);
          keys = { left: rnd() < 0.3, right: rnd() < 0.3, forward: rnd() < 0.3, back: rnd() < 0.3, hoistUp: rnd() < 0.35, hoistDown: rnd() < 0.35 };
        }
        stepTowerCrane(s, keys, dt);
        const gap = clearance(s);
        steps++;
        if (gap < minGap) minGap = gap;
        assert.ok(gap >= CRANE_HOOK_GAP - 1e-6, `第 ${seed} 局（dt ${dt}）第 ${i} 步穿模：离支撑面 ${gap.toFixed(4)} 米，位置 (${s.x.toFixed(2)}, ${s.z.toFixed(2)})，高度 ${s.h.toFixed(2)}，吊着 ${s.carrying}`);
        assert.ok(s.h <= CRANE_HEIGHT + 1e-9 && s.x >= AREA.x0 - 1e-9 && s.x <= AREA.x1 + 1e-9 && s.z >= AREA.z0 - 1e-9 && s.z <= AREA.z1 + 1e-9, '出了作业范围');
      }
    }
  }
  // 照着读数通关的那一局也逐步检查
  const s = startTowerCrane(0.5);
  autopilot(s, { onStep: () => { const gap = clearance(s); steps++; if (gap < minGap) minGap = gap; assert.ok(gap >= CRANE_HOOK_GAP - 1e-6, `通关过程穿模：${gap.toFixed(4)}`); } });
  assert.equal(s.result, 'A');
  console.log(`  共检查 ${steps} 步，最低离支撑面 ${minGap.toFixed(3)} 米（留的空隙 ${CRANE_HOOK_GAP} 米）`);
});

test('默认机位：整个作业面落在面板、顶栏和对讲栏之外（几种窗口尺寸）', () => {
  const inside = (shot, fov, aspect, insets) => {
    const f = { x: shot.target.x - shot.position.x, y: shot.target.y - shot.position.y, z: shot.target.z - shot.position.z };
    const fl = Math.hypot(f.x, f.y, f.z); f.x /= fl; f.y /= fl; f.z /= fl;
    // 相机矩阵：右 = f × 上，上 = 右 × f
    let r = { x: -f.z, y: 0, z: f.x }; const rl = Math.hypot(r.x, r.z); r = { x: r.x / rl, y: 0, z: r.z / rl };
    const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
    const th = Math.tan(fov * Math.PI / 360);
    return craneKeyPoints().every((p) => {
      const d = { x: p.x - shot.position.x, y: p.y - shot.position.y, z: p.z - shot.position.z };
      const depth = d.x * f.x + d.y * f.y + d.z * f.z;
      const nx = (d.x * r.x + d.y * r.y + d.z * r.z) / (depth * th * aspect), ny = (d.x * u.x + d.y * u.y + d.z * u.z) / (depth * th);
      return nx >= -1 + 2 * insets.left - 1e-3 && nx <= 1 - 2 * insets.right + 1e-3 && ny >= -1 + 2 * insets.bottom - 1e-3 && ny <= 1 - 2 * insets.top + 1e-3;
    });
  };
  for (const [w, h] of [[1600, 900], [1417, 976], [1280, 720], [1920, 1080], [2560, 1440]]) {
    // 面板停右上角（宽 420），顶栏 58 高，对讲输入栏 70 高
    const insets = { left: 12 / w, right: 448 / w, top: 58 / h, bottom: 70 / h };
    const shot = fitCraneShot(50, w / h, insets);
    assert.ok(inside(shot, 50, w / h, insets), `${w}×${h}：有关键点落在界面后面（距离 ${shot.distance.toFixed(1)}）`);
    assert.ok(shot.distance > 0 && shot.distance < 120, `${w}×${h}：机位距离 ${shot.distance.toFixed(1)} 不合理`);
  }
});
