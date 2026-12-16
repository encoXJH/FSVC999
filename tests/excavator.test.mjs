// 挖掘机出土（E28）：回转、大臂、铲斗三个动作，挖土、卸土、装车，结果换算
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXC_TRUCKS, EXC_TIME_LIMIT, EXC_SLEW_ACCEL, EXC_SLEW_SPEED, EXC_BOOM_SPEED, EXC_BUCKET_SPEED, EXC_LOAD,
  EXC_DUMP_MIN_HEIGHT, EXC_DIG_ANGLE, EXC_TRUCK_ANGLE, EXC_RESULT, EXC_PARTIAL_TRUCKS,
} from '../src/game/data/config.js';
import {
  startExcavator, stepExcavator, bucketPos, excavatorHint, excavatorStatus, excavatorResult,
} from '../src/game/excavator.js';

const idle = { slewLeft: false, slewRight: false, boomDown: false, boomUp: false, bucketOpen: false, bucketClose: false };
const DT = 1 / 60;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// 回转有惯性：松手后还要转 w²/(2a)
function slewKeys(session, dAngle) {
  const left = dAngle - Math.sign(session.w) * (session.w * session.w) / (2 * EXC_SLEW_ACCEL);
  return { slewLeft: left < -0.01, slewRight: left > 0.01 };
}
// 自动驾驶：和真人一样的流程——转到土堆上方、放下大臂挖一斗、抬起来转到卡车、翻斗卸土、收斗回去。
function digAll({ stopAfter = EXC_TRUCKS } = {}) {
  const s = startExcavator();
  for (let i = 0; i < EXC_TIME_LIMIT * 60 + 600 && s.phase !== 'done' && s.trucks < stopAfter; i++) {
    let keys = idle;
    if (s.phase === 'dig') {
      const dAngle = wrap(EXC_DIG_ANGLE - s.angle);
      const facing = Math.abs(dAngle) < 0.12;
      keys = {
        ...idle, ...slewKeys(s, dAngle),
        boomDown: facing && s.boom < 0.95,           // 对准了才放下大臂
        bucketClose: s.bucket > 0,                   // 铲斗收着才能挖
      };
    } else {
      const dAngle = wrap(EXC_TRUCK_ANGLE - s.angle);
      const facing = Math.abs(dAngle) < 0.08;
      keys = {
        ...idle, ...slewKeys(s, dAngle),
        boomUp: s.boom > 0.3,                        // 先把大臂抬起来（带着土）
        bucketOpen: facing && s.boom <= 0.3,         // 转到车斗上方才翻斗
      };
    }
    stepExcavator(s, keys, DT);
  }
  return s;
}

test('开局：空斗收起，朝向土堆一侧但仍需回转', () => {
  const s = startExcavator();
  assert.deepEqual([s.angle, s.w, s.boom, s.bucket, s.load, s.truck, s.trucks, s.phase, s.result], [2.34, 0, 0.25, 0, 0, 0, 0, 'dig', null]);
  assert.equal(excavatorHint(s), 'slewToPile', '开局提示先转到土堆');
});

test('三个动作各管各的：回转、大臂、铲斗互不影响', () => {
  const s = startExcavator();
  for (let i = 0; i < 90; i++) stepExcavator(s, { ...idle, slewRight: true }, DT);
  assert.ok(s.angle - startExcavator().angle > 0.5, '按 D 后实际发生回转');
  assert.equal(s.boom, 0.25, '回转不影响大臂');
  assert.equal(s.bucket, 0, '回转不影响铲斗');
  for (let i = 0; i < 60; i++) stepExcavator(s, idle, DT);
  s.angle = 0; // 远离车厢挡板，单独测大臂行程
  const a1 = s.angle;
  for (let i = 0; i < 30; i++) stepExcavator(s, { ...idle, boomDown: true }, DT);
  assert.ok(Math.abs(s.boom - (0.25 + EXC_BOOM_SPEED / 2)) < 1e-9, '按 S 半秒，大臂放低');
  assert.ok(Math.abs(s.angle - a1) < 0.2, '大臂不改变回转角');
  for (let i = 0; i < 30; i++) stepExcavator(s, { ...idle, bucketOpen: true }, DT);
  assert.ok(Math.abs(s.bucket - EXC_BUCKET_SPEED / 2) < 1e-9, '按 E 半秒，铲斗翻开');
  assert.ok(Math.abs(s.boom - (0.25 + EXC_BOOM_SPEED / 2)) < 1e-9, '铲斗不改变大臂');
});

test('回转有惯性；大臂和铲斗有上下限', () => {
  const s = startExcavator();
  for (let i = 0; i < 120; i++) stepExcavator(s, { ...idle, slewRight: true }, DT);
  assert.ok(s.w > EXC_SLEW_SPEED * 0.9, '两秒后接近额定角速度');
  const a0 = s.angle;
  for (let i = 0; i < 180; i++) stepExcavator(s, idle, DT);
  assert.equal(s.w, 0, '松手后最终停住');
  assert.ok(s.angle - a0 > 0.05, `松手后又转了 ${(s.angle - a0).toFixed(3)} 弧度`);
  for (let i = 0; i < 300; i++) stepExcavator(s, { ...idle, boomUp: true }, DT);
  assert.equal(s.boom, 0, '大臂抬到顶');
  for (let i = 0; i < 300; i++) stepExcavator(s, { ...idle, boomDown: true }, DT);
  assert.ok(bucketPos(s).y >= EXC_DUMP_MIN_HEIGHT - 0.15 - 1e-9, '车厢限制大臂下降');
  s.angle = 0;
  for (let i = 0; i < 60; i++) stepExcavator(s, { boomDown: true }, DT);
  assert.equal(s.boom, 1, '大臂放到底');
  for (let i = 0; i < 300; i++) stepExcavator(s, { ...idle, bucketOpen: true }, DT);
  assert.equal(s.bucket, 1, '铲斗翻到底');
});

test('挖土要同时满足三个条件：对准土堆、大臂放下去、铲斗收着', () => {
  const s = startExcavator();
  // 没转到土堆：放到底也不算
  s.boom = 1;
  for (let i = 0; i < 30; i++) stepExcavator(s, idle, DT);
  assert.equal(s.phase, 'dig', '没对准土堆');
  // 对准但大臂还高：不算
  s.angle = EXC_DIG_ANGLE; s.boom = 0.5;
  for (let i = 0; i < 30; i++) stepExcavator(s, idle, DT);
  assert.equal(s.phase, 'dig', '大臂没放下去');
  // 对准、大臂放到底、但铲斗是翻开的：不算
  s.boom = 1; s.bucket = 0.8;
  for (let i = 0; i < 30; i++) stepExcavator(s, idle, DT);
  assert.equal(s.phase, 'dig', '铲斗没收回来');
  // 都满足
  s.bucket = 0;
  const ev = stepExcavator(s, idle, DT);
  assert.equal(ev.dug, true);
  assert.deepEqual([s.phase, s.load], ['haul', 1]);
  assert.equal(excavatorHint(s), 'raiseOverTruck');
});

test('卸土：转到车斗上方翻斗，土进车斗；没对准就倒会洒掉', () => {
  const s = startExcavator();
  s.phase = 'haul'; s.load = 1;
  // 没对准卡车就翻斗：洒掉
  s.angle = 0; s.bucket = 1;
  const ev = stepExcavator(s, idle, DT);
  assert.equal(ev.spilled, true);
  assert.equal(ev.dumped, false);
  assert.ok(s.spilled > 0, '记下洒掉的土');
  assert.deepEqual([s.truck, s.load, s.phase], [0, 0, 'dig']);
  // 对准卡车翻斗：进车斗
  const ok = startExcavator();
  ok.phase = 'haul'; ok.load = 1; ok.angle = EXC_TRUCK_ANGLE; ok.boom = 0.3; ok.bucket = 1;
  const ev2 = stepExcavator(ok, idle, DT);
  assert.equal(ev2.dumped, true);
  assert.equal(ev2.spilled, false);
  assert.ok(Math.abs(ok.truck - EXC_LOAD) < 1e-9, '车斗里的土增加');
  assert.equal(ok.spilled, 0);
});

test('每车 3 斗；装满 2 车：进度提前（A）；限时要够用', () => {
  const s = digAll();
  assert.equal(s.trucks, EXC_TRUCKS, `装满 ${s.trucks}/${EXC_TRUCKS} 车`);
  assert.equal(s.phase, 'done');
  assert.equal(s.result, EXC_RESULT.full);
  assert.equal(excavatorResult(s), 'A');
  assert.equal(EXC_LOAD, 1 / 3);
  assert.equal(s.spilled, 0);
  const ratio = s.elapsed / EXC_TIME_LIMIT;

  assert.ok(ratio < 0.7, `完美操作用了 ${s.elapsed.toFixed(1)} 秒，要给真人留余量`);
  const travel = Math.abs(EXC_DIG_ANGLE - startExcavator().angle) + (2 * EXC_TRUCKS / EXC_LOAD - 1) * Math.PI;
  assert.ok(s.elapsed >= (travel - 2 * EXC_TRUCKS / EXC_LOAD * 0.24) / EXC_SLEW_SPEED, '不能跳过各斗之间的回转行程');
});

test('时间到了按装满的车数换算：装满全部车是 A，装满一半及以上是 B，更少是 C', () => {
  // 用户试玩后要求降难度：时间不变（150 秒），装两车就行。
  // 所以"中等"是装满 1 车（EXC_PARTIAL_TRUCKS = 1），"最好"是装满 2 车。
  assert.equal(EXC_TRUCKS, 2);
  assert.equal(EXC_PARTIAL_TRUCKS, 1, '中等门槛是总车数的一半');
  assert.ok(EXC_PARTIAL_TRUCKS < EXC_TRUCKS, '中等门槛必须低于总车数，否则 B 永远拿不到');
  const none = startExcavator();
  for (let i = 0; i < EXC_TIME_LIMIT * 60 + 30; i++) stepExcavator(none, idle, DT);
  assert.equal(none.phase, 'done');
  assert.equal(none.result, EXC_RESULT.poor);
  assert.equal(excavatorResult(none), 'C');
  assert.equal(excavatorStatus(none).left, 0);
  // 装满 1 车后时间到：中等
  const some = startExcavator();
  some.trucks = EXC_PARTIAL_TRUCKS;
  some.elapsed = EXC_TIME_LIMIT - 0.01;
  stepExcavator(some, idle, DT);
  assert.equal(some.phase, 'done');
  assert.equal(some.result, EXC_RESULT.partial);
  assert.equal(excavatorResult(some), 'B');
  // 装满 2 车后时间到：最好（已经装完）
  const all = startExcavator();
  all.trucks = EXC_TRUCKS;
  all.elapsed = EXC_TIME_LIMIT - 0.01;
  stepExcavator(all, idle, DT);
  assert.equal(all.phase, 'done');
  assert.equal(all.result, EXC_RESULT.full);
  assert.equal(excavatorResult(all), 'A');
});

test('当前步骤：转去土堆、放下大臂、收铲斗、抬臂、转去卡车、翻斗', () => {
  const s = startExcavator();
  assert.equal(excavatorHint(s), 'slewToPile');
  s.angle = EXC_DIG_ANGLE; s.boom = 0.3;
  assert.equal(excavatorHint(s), 'boomDownAtPile');
  s.boom = 1; s.bucket = 0.8;
  assert.equal(excavatorHint(s), 'closeBucket');
  stepExcavator(s, { ...idle, bucketClose: true }, 1);   // 收斗
  assert.equal(s.phase, 'haul');
  assert.equal(excavatorHint(s), 'raiseOverTruck');
  for (let i = 0; i < 38; i++) stepExcavator(s, { boomUp: true }, DT);
  assert.equal(excavatorHint(s), 'slewToTruck');
  // 转到了卡车，但大臂还放着（铲斗低于车斗挡板）：先抬臂，不然画面上铲斗会穿进车斗
  s.angle = EXC_TRUCK_ANGLE; s.bucket = 0.2; s.boom = 0.8;
  assert.equal(excavatorHint(s), 'raiseOverTruck');
  // 抬到铲斗高于车斗（EXC_DUMP_MIN_HEIGHT）之后才提示翻斗
  s.boom = 0.3;
  assert.equal(excavatorHint(s), 'openBucket');
  s.phase = 'done';
  assert.equal(excavatorHint(s), null);
});

test('卸土要求铲斗高于车斗挡板：没抬臂就翻斗，土会洒掉而不是穿进车斗', () => {
  const s = startExcavator();
  s.phase = 'haul'; s.load = 1;
  // 对准了车斗，但大臂还放着（铲斗只有 1.3 米高，低于 3.6 米的门槛）
  s.angle = EXC_TRUCK_ANGLE; s.boom = 0.8; s.bucket = 1;
  const ev = stepExcavator(s, idle, DT);
  assert.equal(ev.dumped, false, '没抬臂：倒不进去');
  assert.equal(ev.spilled, true, '洒掉');
  assert.equal(s.truck, 0);
  // 抬臂之后：倒得进去
  const ok = startExcavator();
  ok.phase = 'haul'; ok.load = 1; ok.angle = EXC_TRUCK_ANGLE; ok.boom = 0.3; ok.bucket = 1;
  const ev2 = stepExcavator(ok, idle, DT);
  assert.equal(ev2.dumped, true);
  assert.ok(Math.abs(ok.truck - EXC_LOAD) < 1e-9);
});

test('同输入得到同结果；结束后不再推进', () => {
  const run = () => {
    const s = startExcavator();
    for (let i = 0; i < 1500; i++) stepExcavator(s, { ...idle, slewRight: i % 240 < 120, boomDown: i % 100 < 50, bucketOpen: i % 60 < 30 }, DT);
    return JSON.stringify(s);
  };
  assert.equal(run(), run());
  const done = startExcavator();
  done.phase = 'done'; done.result = 'A';
  const before = JSON.stringify(done);
  stepExcavator(done, { ...idle, slewRight: true, boomDown: true }, DT);
  assert.equal(JSON.stringify(done), before);
});
