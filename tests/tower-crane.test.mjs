// 塔吊吊装（E27）：回转、变幅、起升三个动作，钢梁摆动，放稳判定，结果换算
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CRANE_BEAMS, CRANE_TIME_LIMIT, CRANE_SLEW_SPEED, CRANE_TROLLEY_SPEED, CRANE_HOIST_SPEED,
  CRANE_SNAP, CRANE_SLOW, CRANE_CLEAR, CRANE_JIB, CRANE_HEIGHT, CRANE_PICKUP_R, CRANE_PICKUP_ANGLE, CRANE_RESULT,
} from '../src/game/data/config.js';
import {
  startTowerCrane, stepTowerCrane, hookPos, loadPos, polar, craneHint, craneDirection, craneStatus, craneResult, BEAM_TARGETS,
} from '../src/game/tower-crane.js';

const idle = { slewLeft: false, slewRight: false, trolleyOut: false, trolleyIn: false, hoistUp: false, hoistDown: false };
const DT = 1 / 60;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // 把角度差归到 -π..π

// 自动驾驶：每一帧看"离目标还差多少"决定按哪个键，快到时松手让惯性滑到位——和真人的思路一样。
// 回转和变幅都有惯性：松手后还会再走 w²/(2a)，所以要减掉这段再决定按不按。
function keysToward(session, dAngle, dR) {
  const coastA = Math.sign(session.w) * (session.w * session.w) / (2 * 2.2);
  const coastR = Math.sign(session.v) * (session.v * session.v) / (2 * 22);
  const leftA = dAngle - coastA;   // 滑行完之后还差多少角度
  const leftR = dR - coastR;
  return {
    slewLeft: leftA < -0.008, slewRight: leftA > 0.008,
    trolleyIn: leftR < -0.08, trolleyOut: leftR > 0.08,
  };
}
function liftAll({ wind = 0.3, stopAfter = CRANE_BEAMS } = {}) {
  const s = startTowerCrane(wind);
  for (let i = 0; i < CRANE_TIME_LIMIT * 60 + 600 && s.phase !== 'done' && s.placed.length < stopAfter; i++) {
    let keys;
    if (s.phase === 'pickup') {
      // 回到料场上方，降下去吊起
      const dAngle = wrap(CRANE_PICKUP_ANGLE - s.angle), dR = CRANE_PICKUP_R - s.r;
      const overYard = Math.abs(dAngle) < 0.05 && Math.abs(dR) < 0.6;
      keys = { ...idle, ...keysToward(s, dAngle, dR), hoistDown: overYard && s.h > 6 };
    } else {
      // 吊着：先升到比目标高、靠过去；摆动停住之后才降到位
      const t = BEAM_TARGETS[s.placed.length];
      const dAngle = wrap(t.angle - s.angle), dR = t.r - s.r;
      const aligned = Math.abs(dAngle) < 0.05 && Math.abs(dR) < 0.6;
      const steady = Math.hypot(s.sway.vx, s.sway.vz) < CRANE_SLOW * 0.6;
      keys = { ...idle, ...keysToward(s, dAngle, dR) };
      if (!aligned || !steady) keys.hoistUp = s.h < t.h + CRANE_CLEAR + 1.5;
      else keys.hoistDown = s.h > t.h + 0.2;
    }
    stepTowerCrane(s, keys, DT);
  }
  return s;
}

test('开局：空钩悬在料场上方，三个动作都是静止的', () => {
  const s = startTowerCrane(0.3);
  assert.deepEqual([s.angle, s.r, s.h, s.w, s.v, s.carrying, s.phase, s.placed.length, s.bumps], [CRANE_PICKUP_ANGLE, CRANE_PICKUP_R, 20, 0, 0, -1, 'pickup', 0, 0]);
  // 吊钩在料场正上方
  const hook = hookPos(s), yard = polar(CRANE_PICKUP_ANGLE, CRANE_PICKUP_R);
  assert.ok(Math.hypot(hook.x - yard.x, hook.z - yard.z) < 1e-6);
  assert.equal(craneHint(s), 'lowerAtYard', '开局提示先降下去吊起');
});

test('回转、变幅、起升三个动作各管各的，互不影响', () => {
  const s = startTowerCrane(0);
  for (let i = 0; i < 120; i++) stepTowerCrane(s, { ...idle, slewLeft: true }, DT);
  // 按 A（slewLeft）让角度减小
  assert.ok(s.angle < CRANE_PICKUP_ANGLE - 0.3, `按 A 两秒，回转了 ${(CRANE_PICKUP_ANGLE - s.angle).toFixed(2)} 弧度`);
  assert.equal(s.r, CRANE_PICKUP_R, '回转不影响小车距离');
  assert.equal(s.h, 20, '回转不影响吊钩高度');
  const a1 = s.angle, r1 = s.r;
  for (let i = 0; i < 60; i++) stepTowerCrane(s, { ...idle, trolleyIn: true }, DT);
  assert.ok(s.r < r1 - 3, `按 S 一秒，小车收回 ${(r1 - s.r).toFixed(1)} 米`);
  assert.ok(Math.abs(s.angle - a1) < 0.2, '变幅不改变回转角（只因惯性滑行一点点）');
  const h1 = s.h;
  for (let i = 0; i < 60; i++) stepTowerCrane(s, { ...idle, hoistUp: true }, DT);
  assert.ok(Math.abs(s.h - h1 - CRANE_HOIST_SPEED) < 0.01, `按 Q 一秒，吊钩升高 ${CRANE_HOIST_SPEED} 米`);
});

test('回转有惯性：松开后还会再转一小段才停；不会转出范围', () => {
  const s = startTowerCrane(0);
  for (let i = 0; i < 120; i++) stepTowerCrane(s, { ...idle, slewLeft: true }, DT);
  assert.ok(Math.abs(s.w) > CRANE_SLEW_SPEED * 0.9, '两秒后接近额定角速度');
  const a0 = s.angle;
  for (let i = 0; i < 180; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.w, 0, '松手后最终停住');
  assert.ok(Math.abs(s.angle - a0) > 0.05, `松手后又转了 ${Math.abs(s.angle - a0).toFixed(3)} 弧度（惯性）`);
});

test('小车不会滑出大臂两端；吊钩不会升出塔顶或降到地面以下', () => {
  // 每个动作各用一个新会话：一次会话里连做太多动作，120 秒的限时就到了
  const out = startTowerCrane(0);
  for (let i = 0; i < 600; i++) stepTowerCrane(out, { ...idle, trolleyOut: true }, DT);
  assert.equal(out.r, CRANE_JIB, '小车停在大臂末端');
  const inn = startTowerCrane(0);
  for (let i = 0; i < 600; i++) stepTowerCrane(inn, { ...idle, trolleyIn: true }, DT);
  assert.equal(inn.r, 6, '小车停在最里面');
  const up = startTowerCrane(0);
  up.angle = 0;   // 转离料场：否则降到 6 米以下会吊起钢梁
  for (let i = 0; i < 600; i++) stepTowerCrane(up, { ...idle, hoistUp: true }, DT);
  assert.equal(up.h, CRANE_HEIGHT, '吊钩升到顶');
  const down = startTowerCrane(0);
  down.angle = 0;
  for (let i = 0; i < 600; i++) stepTowerCrane(down, { ...idle, hoistDown: true }, DT);
  assert.equal(down.h, 2, '吊钩降到底');
});

test('在料场降下去就吊起；位置不对或高度不够不算', () => {
  const s = startTowerCrane(0);
  s.angle = 0;   // 转离料场
  for (let i = 0; i < 400 && s.h > 6; i++) stepTowerCrane(s, { ...idle, hoistDown: true }, DT);
  for (let i = 0; i < 30; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.phase, 'pickup', '不在料场上方：吊不起来');
  s.angle = CRANE_PICKUP_ANGLE;
  s.h = 12;
  for (let i = 0; i < 10; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.phase, 'pickup', '还悬在半空：不算');
  s.h = 5.5;
  const ev = stepTowerCrane(s, idle, DT);
  assert.equal(ev.picked, true);
  assert.deepEqual([s.phase, s.carrying], ['place', 0]);
});

test('钢梁会摆动：吊着的时候突然停住回转，钢梁甩出去；等一会儿自己稳住', () => {
  const s = startTowerCrane(0);
  s.h = 5; stepTowerCrane(s, idle, DT);     // 吊起
  assert.equal(s.carrying, 0);
  s.h = 30;
  for (let i = 0; i < 120; i++) stepTowerCrane(s, { ...idle, slewLeft: true }, DT);
  // 松手后回转速度要 0.34 秒才降到 0，这段时间里钢梁被甩出去：取过程中的最大摆幅
  let swung = 0;
  for (let i = 0; i < 120; i++) { stepTowerCrane(s, idle, DT); swung = Math.max(swung, Math.hypot(s.sway.x, s.sway.z)); }
  assert.ok(swung > 0.3, `急停后钢梁甩出去 ${swung.toFixed(2)} 米`);
  for (let i = 0; i < 900; i++) stepTowerCrane(s, idle, DT);
  const settled = Math.hypot(s.sway.x, s.sway.z);
  assert.ok(settled < 0.05, `等 15 秒后稳住（偏移 ${settled.toFixed(3)} 米）`);
  assert.ok(Math.hypot(s.sway.vx, s.sway.vz) < CRANE_SLOW, '摆动速度也降下来了');
  // 摆幅有上限
  const big = startTowerCrane(0);
  big.h = 5; stepTowerCrane(big, idle, DT); big.h = 30;
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 30; i++) stepTowerCrane(big, { ...idle, slewLeft: true }, DT); for (let i = 0; i < 30; i++) stepTowerCrane(big, { ...idle, slewRight: true }, DT); }
  assert.ok(Math.hypot(big.sway.x, big.sway.z) <= 4.0001, '摆幅不会超过 4 米');
});

test('放稳要同时满足三个条件：对准、高度到位、摆动够小', () => {
  const s = startTowerCrane(0);
  s.h = 5; stepTowerCrane(s, idle, DT);
  const t = BEAM_TARGETS[0];
  const tp = polar(t.angle, t.r);
  // 对准但还悬在高空：不算
  s.angle = t.angle; s.r = t.r; s.h = t.h + 5;
  for (let i = 0; i < 30; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.placed.length, 0, '高度没到位');
  // 高度到位但没对准：不算
  s.h = t.h; s.angle = t.angle + 0.3;
  for (let i = 0; i < 30; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.placed.length, 0, '没对准');
  // 对准、高度到位、但摆动还很大：不算
  s.angle = t.angle; s.r = t.r; s.h = t.h;
  s.sway = { x: 2.5, z: 0, vx: 3, vz: 0 };
  for (let i = 0; i < 5; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.placed.length, 0, '摆动太大');
  // 三个条件都满足
  s.sway = { x: 0, z: 0, vx: 0, vz: 0 };
  s.angle = t.angle; s.r = t.r; s.h = t.h;
  const ev = stepTowerCrane(s, idle, DT);
  assert.equal(ev.placed, true);
  assert.deepEqual([s.placed, s.carrying, s.phase], [[0], -1, 'pickup']);
  void tp;
});

test('5 根全部放稳、没有碰撞：吊装班组得力（A）；限时要够用', () => {
  const s = liftAll();
  assert.equal(s.placed.length, CRANE_BEAMS, `放稳 ${s.placed.length}/${CRANE_BEAMS}`);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, CRANE_RESULT.clean);
  assert.equal(craneResult(s), 'A');
  const ratio = s.elapsed / CRANE_TIME_LIMIT;
  console.log(`  自动驾驶吊完 5 根用了 ${s.elapsed.toFixed(1)} 秒（限时 ${CRANE_TIME_LIMIT} 秒，占 ${(ratio * 100).toFixed(0)}%）`);
  assert.ok(ratio < 0.7, `完美操作用了 ${s.elapsed.toFixed(1)} 秒，要给真人留余量`);
  assert.ok(ratio > 0.25, '也不能太轻松');
});

test('没吊完就到时间：改用汽车吊（C）；只吊 2 根也是 C', () => {
  const s = startTowerCrane(0);
  s.placed = [0, 1];
  for (let i = 0; i < CRANE_TIME_LIMIT * 60 + 30; i++) stepTowerCrane(s, idle, DT);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, CRANE_RESULT.incomplete);
  assert.equal(craneResult(s), 'C');
  assert.equal(craneStatus(s).left, 0);
  const few = liftAll({ stopAfter: 2 });
  for (let i = 0; i < CRANE_TIME_LIMIT * 60 + 30 && few.phase !== 'done'; i++) stepTowerCrane(few, idle, DT);
  assert.equal(few.result, CRANE_RESULT.incomplete);
});

test('吊得低贴着已装好的梁算碰撞；升到安全高度再过不算；同一次接触只记一次', () => {
  const s = startTowerCrane(0);
  s.placed = [0];
  s.carrying = 1; s.phase = 'place';
  const t = BEAM_TARGETS[0];
  s.angle = t.angle; s.r = t.r; s.h = t.h + 0.5;      // 贴着高度
  s.sway = { x: 0, z: 0, vx: 0, vz: 0 };
  let bumped = 0;
  for (let i = 0; i < 60; i++) { const ev = stepTowerCrane(s, idle, DT); if (ev.bumped) bumped++; }
  assert.equal(s.bumps, 1, '贴着不动 1 秒只记 1 次');
  assert.equal(bumped, 1);
  assert.equal(craneResult(s), CRANE_RESULT.incomplete, '没放满时碰撞不影响结果');
  // 升到安全高度以上：不碰
  const high = startTowerCrane(0);
  high.placed = [0]; high.carrying = 1; high.phase = 'place';
  high.angle = t.angle; high.r = t.r; high.h = t.h + CRANE_CLEAR + 1;
  high.sway = { x: 0, z: 0, vx: 0, vz: 0 };
  for (let i = 0; i < 60; i++) stepTowerCrane(high, idle, DT);
  assert.equal(high.bumps, 0, '安全高度以上不碰');
});

test('当前步骤：回料场、降下去吊起、先升高、转过去、降到位、等稳住', () => {
  const s = startTowerCrane(0);
  assert.equal(craneHint(s), 'lowerAtYard');
  s.angle = 0.5;
  assert.equal(craneHint(s), 'toYard');
  s.angle = CRANE_PICKUP_ANGLE; s.h = 5;
  assert.equal(craneHint(s), 'waitPickup');
  stepTowerCrane(s, idle, DT);            // 吊起
  assert.equal(craneHint(s), 'raiseFirst', '先升到安全高度');
  s.h = BEAM_TARGETS[0].h + CRANE_CLEAR + 2;
  assert.equal(craneHint(s), 'toTarget');
  const t = BEAM_TARGETS[0];
  s.angle = t.angle; s.r = t.r; s.h = t.h + 3;
  assert.equal(craneHint(s), 'lowerAtTarget');
  s.h = t.h;
  s.sway = { x: 1, z: 0, vx: 2, vz: 0 };
  assert.equal(craneHint(s), 'waitSteady');
  s.phase = 'done';
  assert.equal(craneHint(s), null);
});

test('同输入得到同结果；结束后不再推进', () => {
  const run = () => {
    const s = startTowerCrane(0.5);
    for (let i = 0; i < 1500; i++) stepTowerCrane(s, { ...idle, slewLeft: i % 200 < 90, trolleyOut: i % 150 < 60, hoistUp: i % 300 < 120 }, DT);
    return JSON.stringify(s);
  };
  assert.equal(run(), run());
  const done = startTowerCrane(0);
  done.phase = 'done'; done.result = 'A';
  const before = JSON.stringify(done);
  stepTowerCrane(done, { ...idle, slewLeft: true, hoistUp: true }, DT);
  assert.equal(JSON.stringify(done), before);
});

test('只看面板读数就能通关：照着 craneDirection 和 craneHint 按键，5 根全部放稳', () => {
  // 用户反馈"这个塔吊玩都没法玩"。排查后确认规则层能玩（真实键盘放稳了第 1 根），
  // 真正的问题是读数只显示"离目标多远"、不显示该往哪边转，玩家不知道该按 A 还是 D。
  // 现在 craneDirection 给出方向、craneHint 给出升降的时机，这一条固定住"照着读数就能通关"。
  const s = startTowerCrane(0.3);
  const perBeam = [];
  let start = 0;
  for (let i = 0; i < CRANE_TIME_LIMIT * 60 + 60 && s.phase !== 'done'; i++) {
    const d = craneDirection(s);
    const keys = { ...idle };
    if (d.slew === 'left') keys.slewLeft = true; else if (d.slew === 'right') keys.slewRight = true;
    if (d.trolley === 'in') keys.trolleyIn = true; else if (d.trolley === 'out') keys.trolleyOut = true;
    const hint = craneHint(s);
    if (hint === 'raiseFirst' || hint === 'raiseAtTarget') keys.hoistUp = true;
    if (hint === 'lowerAtYard' || hint === 'lowerAtTarget') keys.hoistDown = true;
    stepTowerCrane(s, keys, DT);
    if (s.placed.length > perBeam.length) { perBeam.push(s.elapsed - start); start = s.elapsed; }
  }
  assert.equal(s.placed.length, CRANE_BEAMS, `放稳 ${s.placed.length}/${CRANE_BEAMS}`);
  assert.equal(s.bumps, 0);
  assert.equal(s.result, CRANE_RESULT.clean);
  // 每根都不该特别难：最慢的一根也不超过 25 秒
  assert.ok(Math.max(...perBeam) < 25, `每根用时 ${perBeam.map((t) => t.toFixed(1)).join('、')} 秒`);
  assert.ok(s.elapsed < CRANE_TIME_LIMIT * 0.7, `照着读数用时 ${s.elapsed.toFixed(1)} 秒，要给真人留余量`);
});
