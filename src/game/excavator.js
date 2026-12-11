// src/game/excavator.js — 挖掘机出土的规则层（E28）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
//
// 挖掘机有三个动作：回转（上车绕履带转）、大臂俯仰（伸多远、多高）、铲斗翻转。
// 铲斗在回转角 θ 方向上、大臂伸出的距离 r 处。
//   挖：铲斗转到土堆上方、放到土里，铲斗就装满一斗土；
//   卸：铲斗转到卡车车斗上方、翻转过来，土倒进车斗；没对准就倒会洒掉一部分。
// 每装满 EXC_LOAD 比例算一车，装满 EXC_TRUCKS 车结束。结果换算成 E28 的三个选项键。
import {
  EXC_TRUCKS, EXC_TIME_LIMIT, EXC_SLEW_SPEED, EXC_SLEW_ACCEL, EXC_BOOM_SPEED, EXC_BUCKET_SPEED,
  EXC_LOAD, EXC_DIG_R, EXC_DUMP_R, EXC_DUMP_MIN_HEIGHT, EXC_DIG_REACH, EXC_DUMP_REACH, EXC_SPILL, EXC_DIG_ANGLE, EXC_TRUCK_ANGLE, EXC_REACH, EXC_RESULT, EXC_PARTIAL_TRUCKS,
} from './data/config.js';

// 铲斗的位置：大臂角度 boom（0 = 抬到最高，1 = 放到最低）决定伸出多远、离地多高
export function bucketPos(session) {
  const boom = session.boom;
  const reach = EXC_REACH * (0.35 + 0.65 * boom);          // 大臂放得越低，伸得越远
  const height = (1 - boom) * 6.5;                         // 放得越低，离地越近
  return { x: Math.cos(session.angle) * reach, z: Math.sin(session.angle) * reach, y: height, reach };
}

export function startExcavator() {
  return {
    angle: 0,                 // 回转角（弧度）
    w: 0,                     // 回转角速度
    boom: 0.25,               // 大臂：0 = 最高，1 = 最低（伸得最远）
    bucket: 0,                // 铲斗翻转：0 = 收着（能装土），1 = 翻过来（倒土）
    load: 0,                  // 铲斗里的土（0..1，1 = 满斗）
    truck: 0,                 // 当前这辆车的装载量（0..1）
    trucks: 0,                // 已装满的车数
    spilled: 0,               // 累计洒掉的土
    elapsed: 0,
    phase: 'dig',             // dig（去挖）→ haul（运到车上）→ done
    result: null,
  };
}

const axis = (keys, positive, negative) => (keys?.[positive] ? 1 : 0) - (keys?.[negative] ? 1 : 0);

// 推进一步。keys 是 { slewLeft, slewRight, boomDown, boomUp, bucketOpen, bucketClose }，dt 是秒。
// 返回这一步发生的事：{ dug, dumped, spilled, truckDone, finished }。
export function stepExcavator(session, keys, dt) {
  const events = { dug: false, dumped: false, spilled: false, truckDone: false, finished: false };
  if (session.phase === 'done' || !(dt > 0)) return events;
  session.elapsed += dt;

  // 回转：有惯性（上车很重，按住逐渐加速、松手后还要转一小段）
  const wantW = axis(keys, 'slewRight', 'slewLeft') * EXC_SLEW_SPEED;
  const maxDw = EXC_SLEW_ACCEL * dt;
  session.w += Math.max(-maxDw, Math.min(maxDw, wantW - session.w));
  session.angle += session.w * dt;
  // 大臂升降：W 抬起（boom 变小），S 放下（boom 变大）
  session.boom = Math.max(0, Math.min(1, session.boom + axis(keys, 'boomDown', 'boomUp') * EXC_BOOM_SPEED * dt));
  // 铲斗翻转：Q 收斗（bucket 变小），E 翻斗（bucket 变大）
  session.bucket = Math.max(0, Math.min(1, session.bucket + axis(keys, 'bucketOpen', 'bucketClose') * EXC_BUCKET_SPEED * dt));

  const p = bucketPos(session);
  // 铲斗离土堆、离卡车车斗有多远：都是"方位要对、伸出的距离也要对"。
  // 距离按"伸出多远"算（不是归一化坐标）：大臂抬起来时铲斗离得近，放下去时伸得远，两种都能对准对应的目标。
  const digDist = Math.hypot(p.x - Math.cos(EXC_DIG_ANGLE) * EXC_DIG_REACH, p.z - Math.sin(EXC_DIG_ANGLE) * EXC_DIG_REACH);
  const dumpDist = Math.hypot(p.x - Math.cos(EXC_TRUCK_ANGLE) * EXC_DUMP_REACH, p.z - Math.sin(EXC_TRUCK_ANGLE) * EXC_DUMP_REACH);

  if (session.phase === 'dig') {
    // 挖：铲斗收着、伸到土堆上方、放到土里（高度低于 1 米）——装满一斗
    if (session.bucket < 0.25 && p.y < 1.0 && digDist < EXC_DIG_R) {
      session.load = 1;
      session.phase = 'haul';
      events.dug = true;
    }
  } else if (session.phase === 'haul') {
    // 卸：铲斗翻过来（bucket > 0.75）就把土倒掉
    if (session.load > 0 && session.bucket > 0.75) {
      // 对准车斗、并且铲斗高于车斗挡板（不然画面上铲斗会穿进车斗），土才倒得进去
      if (dumpDist < EXC_DUMP_R && p.y >= EXC_DUMP_MIN_HEIGHT) {
        session.truck = Math.min(1, session.truck + EXC_LOAD);
        events.dumped = true;
      } else {
        // 没对准或没抬臂：大部分洒在地上
        session.spilled += EXC_LOAD * (1 - EXC_SPILL);
        events.spilled = true;
      }
      session.load = 0;
      session.phase = 'dig';
      if (session.truck >= 0.999) {
        session.trucks++;
        session.truck = 0;
        events.truckDone = true;
        if (session.trucks >= EXC_TRUCKS) { finish(session, events); return events; }
      }
    }
  }
  if (session.phase !== 'done' && session.elapsed >= EXC_TIME_LIMIT) finish(session, events);
  return events;
}

function finish(session, events) {
  session.phase = 'done';
  session.result = excavatorResult(session);
  events.finished = true;
}

// 规定时间内做完了没有：要装的车全部装满
export function excavatorCompleted(session) {
  return !!session && session.trucks >= EXC_TRUCKS;
}

// 现在该做什么（给界面显示当前步骤用）：只读状态。
export function excavatorHint(session) {
  if (session.phase === 'done') return null;
  const p = bucketPos(session);
  if (session.phase === 'dig') {
    if (Math.abs(wrap(EXC_DIG_ANGLE - session.angle)) > 0.2) return 'slewToPile';
    if (p.y >= 1.0) return 'boomDownAtPile';
    if (session.bucket >= 0.25) return 'closeBucket';
    return 'waitDig';
  }
  const dAngle = wrap(EXC_TRUCK_ANGLE - session.angle);
  if (Math.abs(dAngle) > 0.15) return 'slewToTruck';
  if (p.y < EXC_DUMP_MIN_HEIGHT) return 'raiseOverTruck';   // 铲斗还在车斗挡板以下：先抬臂
  if (session.bucket <= 0.75) return 'openBucket';
  return 'waitDump';
}

// 给界面看的读数。
export function excavatorStatus(session) {
  const p = bucketPos(session);
  return {
    trucks: session.trucks, total: EXC_TRUCKS, truckFill: +session.truck.toFixed(2),
    load: +session.load.toFixed(2), spilled: +session.spilled.toFixed(2),
    left: Math.max(0, EXC_TIME_LIMIT - session.elapsed),
    phase: session.phase, result: session.result,
    angle: session.angle, boom: session.boom, bucket: session.bucket,
    bucketPos: p,
  };
}

// 结果换算成 E28 的选项键：装满全部车 → A；装满 EXC_PARTIAL_TRUCKS 车及以上 → B；更少 → C
export function excavatorResult(session) {
  return session.trucks >= EXC_TRUCKS ? EXC_RESULT.full
    : session.trucks >= EXC_PARTIAL_TRUCKS ? EXC_RESULT.partial : EXC_RESULT.poor;
}

function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
