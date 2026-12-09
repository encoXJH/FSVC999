// 塔吊吊装（E27）：回转、变幅、起升三个动作，钢梁摆动，放稳判定，结果换算
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CRANE_BEAMS, CRANE_TIME_LIMIT, CRANE_SLEW_SPEED, CRANE_TROLLEY_SPEED, CRANE_HOIST_SPEED,
  CRANE_SNAP, CRANE_SLOW, CRANE_CLEAR, CRANE_JIB, CRANE_HEIGHT, CRANE_PICKUP_R, CRANE_PICKUP_ANGLE, CRANE_RESULT,
} from '../src/game/data/config.js';
import {
  startTowerCrane, stepTowerCrane, hookPos, loadPos, polar, craneHint, craneDirection, craneStatus, craneResult, buildingFootprint, BEAM_TARGETS,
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
    // blockedByBuilding：钢梁低空闯进楼的范围被挡回来，要先升到楼顶以上
    if (hint === 'raiseFirst' || hint === 'raiseAtTarget' || hint === 'blockedByBuilding') keys.hoistUp = true;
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

test('读数带剩余量：craneDirection 给出还差多少弧度、多少米', () => {
  const s = startTowerCrane(0);
  s.phase = 'place'; s.carrying = 0;
  const t = BEAM_TARGETS[0];
  s.angle = t.angle - 0.5; s.r = t.r + 4;
  const d = craneDirection(s);
  assert.equal(d.slew, 'right', '角度比目标小：往右转');
  assert.equal(d.trolley, 'in', '小车比目标远：收回');
  assert.ok(Math.abs(d.dAngle - 0.5) < 1e-9, `还差 ${d.dAngle} 弧度`);
  assert.ok(Math.abs(d.dR + 4) < 1e-9, `小车还差 ${d.dR} 米（负数表示要收回）`);
  // 转过目标：方向反过来，剩余量带符号
  s.angle = t.angle + 0.3; s.r = t.r - 2;
  const back = craneDirection(s);
  assert.deepEqual([back.slew, back.trolley, back.dAngle < 0, back.dR > 0], ['left', 'out', true, true]);
  // 料场：目标是料场的位置
  const yard = startTowerCrane(0);
  yard.angle = 0.5;
  const y = craneDirection(yard);
  assert.equal(y.slew, 'right');
  assert.ok(Math.abs(y.dAngle - wrap(CRANE_PICKUP_ANGLE - 0.5)) < 1e-9);
});

test('吊钩已经对准、钢梁还在晃：不再让玩家继续转；高度没到位照常提示升降', () => {
  const s = startTowerCrane(0);
  s.h = 5; stepTowerCrane(s, idle, DT);     // 吊起
  const t = BEAM_TARGETS[0];
  s.angle = t.angle; s.r = t.r; s.h = t.h + 6;
  s.sway = { x: 2.5, z: 0, vx: 0, vz: 0 };   // 钢梁被甩出去 2.5 米：离落点超过 1.8 米，但吊钩在落点正上方
  assert.deepEqual([craneDirection(s).slew, craneDirection(s).trolley], [null, null], '回转和小车都不用再动');
  assert.equal(craneHint(s), 'lowerWhileSwaying', '吊在半空：提示降下来（原来提示"送到落点上方"，读数却写着已对准）');
  s.h = t.h;
  assert.equal(craneHint(s), 'waitSteady', '高度也到位了：等稳住');
  // 吊钩自己没对上：照旧提示转过去
  s.angle = t.angle - 0.4;
  assert.equal(craneHint(s), 'toTarget');
});

test('5 根全部放稳之后，提示和读数都不抛错（面板在结束的那一帧还会刷新一次）', () => {
  // 用户反馈"游戏似乎无法正常操作"。原因之一：吊完第 5 根的那一帧，面板刷新读数时 craneDirection
  // 去取第 6 个落点（不存在）并抛错，整局被错误面板冻住。之前的浏览器验证只测了超时和放稳第 1 根，没撞上。
  const s = liftAll();
  assert.equal(s.phase, 'done');
  assert.equal(s.placed.length, CRANE_BEAMS);
  let error = null;
  try { craneStatus(s); craneHint(s); craneDirection(s); } catch (e) { error = e; }
  assert.equal(error, null, `结束后读数抛错：${error?.message}`);
  assert.deepEqual(craneDirection(s), { slew: null, trolley: null, dAngle: 0, dR: 0 });
});

test('钢梁不能低空进楼：低于楼顶进入楼的范围会被挡回或抬到楼顶，不会穿过楼板和柱子', () => {
  const fp = buildingFootprint();
  assert.ok(fp.roof === Math.min(...BEAM_TARGETS.map((t) => t.h)), '楼顶 = 最低那个落点的高度');
  // 1) 从楼外低空闯进来：被挡回原位，位置不变，并提示先升高
  const t = BEAM_TARGETS[0];
  const s = startTowerCrane(0);
  s.phase = 'place'; s.carrying = 0; s.h = 20;            // 吊着钢梁、高度低于楼顶
  // 先把吊钩放在楼的范围外（角度比落点小 1.2 弧度，离楼还有一段），再往楼的方向转
  s.angle = t.angle - 1.2; s.r = t.r;
  for (let i = 0; i < 600 && !s.blocked; i++) stepTowerCrane(s, { ...idle, slewRight: true }, DT);
  assert.equal(s.blocked, true, '闯进楼的范围时被挡住');
  assert.equal(craneHint(s), 'blockedByBuilding');
  assert.equal(s.phase, 'place', '钢梁还在吊钩上，没有被放下');
  // 挡住之后继续硬转：先让它稳定（头几步在"前进—挡回"之间抖动，约 0.006 弧度），之后位置不再前进
  for (let i = 0; i < 30; i++) stepTowerCrane(s, { ...idle, slewRight: true }, DT);
  const stuck = { angle: s.angle, r: s.r };
  for (let i = 0; i < 300; i++) stepTowerCrane(s, { ...idle, slewRight: true }, DT);
  assert.ok(Math.abs(s.angle - stuck.angle) < 1e-9 && Math.abs(s.r - stuck.r) < 1e-9, `被挡住后位置不再前进（${(s.angle - stuck.angle).toFixed(5)}）`);
  assert.equal(s.w, 0, '被挡住时角速度为 0');
  // 升到楼顶以上：就能转进去
  for (let i = 0; i < 600 && s.h < fp.roof + 1; i++) stepTowerCrane(s, { ...idle, hoistUp: true }, DT);
  for (let i = 0; i < 300; i++) stepTowerCrane(s, { ...idle, slewRight: true }, DT);
  assert.ok(s.angle > stuck.angle + 0.2, '升到楼顶以上之后可以继续转进楼的上方');
  // 2) 已经在楼上方（不在任何落点上方，所以降下去不会放稳）：不能降到楼顶以下
  const over = startTowerCrane(0);
  over.phase = 'place'; over.carrying = 0; over.angle = Math.atan2(26, 28); over.r = Math.hypot(28, 26); over.h = fp.roof + 3;
  // 这个点离 5 个落点都在 7 米以上（放稳要求 1.8 米以内），降下去不会放稳
  for (const target of BEAM_TARGETS) {
    const tp = polar(target.angle, target.r);
    assert.ok(Math.hypot(tp.x - 28, tp.z - 26) > 5, '离落点足够远');
  }
  const pOver = polar(over.angle, over.r);
  assert.ok(pOver.x > fp.x0 && pOver.x < fp.x1 && pOver.z > fp.z0 && pOver.z < fp.z1, '这个位置在楼的范围内');
  for (let i = 0; i < 240; i++) stepTowerCrane(over, { ...idle, hoistDown: true }, DT);
  assert.equal(over.phase, 'place', '钢梁还吊着（没有放稳）');
  assert.ok(Math.abs(over.h - fp.roof) < 1e-9, `吊钩停在楼顶 ${fp.roof} 米（实际 ${over.h.toFixed(2)}）`);
  // 3) 空钩不受限制（空钩没有钢梁）
  const empty = startTowerCrane(0);
  empty.angle = t.angle; empty.r = t.r; empty.h = 20;
  for (let i = 0; i < 60; i++) stepTowerCrane(empty, { ...idle, hoistDown: true }, DT);
  assert.ok(empty.h < fp.roof, '空钩可以降进楼里');
  assert.equal(empty.blocked, false);
});
