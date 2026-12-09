// 基坑抽水（E07 梅雨泡坑）：移动抽水管、抽水、下雨回升、限时、结果换算
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUMP_TIME_LIMIT, PUMP_FIELD, PUMP_PIPE_SPEED, PUMP_PIPE_DAMP, PUMP_RATE, PUMP_RADIUS, PUMP_RAIN_RATE,
  PUMP_SAFE_LEVEL, PUMP_START_LEVEL, PUMP_SPOTS, PUMP_RESULT,
} from '../src/game/data/config.js';
import {
  startPitPump, stepPitPump, spotCenter, rainNow, safeCount, pumpHint, pumpStatus, pumpResult,
} from '../src/game/pit-pump.js';

const idle = { left: false, right: false, pour: false };//* 按键名和游戏主循环一致：pour = 按住出料 / 抽水 */
const DT = 1 / 60;

// 自动驾驶：从左到右逐处抽水——移到那一处的正上方，按住抽水直到它降到安全线以下，再去下一处；
// 抽完一轮后如果还有没到安全线的（雨又把水位抬了上去），再来一轮。
// 不用"每次挑水位最高的那一处"：相邻处会互相影响，目标来回切换，抽水管在两处之间来回跑。
function pumpAll(rain = 1, stopAfter = PUMP_SPOTS) {
  const s = startPitPump(rain);
  const move = (goal) => {
    // 每一步移动 PUMP_PIPE_SPEED / 60 ≈ 0.17 米：贴近目标就吸附到位，否则会在目标两侧来回摆动
    while (Math.abs(s.x - goal) > 0.09 && s.phase !== 'done') {
      const dx = goal - s.x;
      stepPitPump(s, { ...idle, right: dx > 0, left: dx < 0 }, DT);
    }
    s.x = goal;
  };
  let pumped = 0;
  for (let round = 0; round < 4 && s.phase !== 'done'; round++) {
    for (let i = 0; i < PUMP_SPOTS && s.phase !== 'done'; i++) {
      if (s.levels[i] <= PUMP_SAFE_LEVEL || pumped >= stopAfter) continue;
      const goal = spotCenter(i);
      move(goal);
      for (let k = 0; k < 6000 && s.phase !== 'done' && s.levels[i] > PUMP_SAFE_LEVEL; k++) stepPitPump(s, { ...idle, pour: true }, DT);
      pumped++;
    }
  }
  // 需要时继续松手推进时间（等限时结束）
  const run = (keys, seconds) => { for (let i = 0; i < seconds * 60 && s.phase !== 'done'; i++) stepPitPump(s, keys, DT); };
  return { s, run };
}

test('开局：抽水管在基坑正中，每处积水的水位都一样', () => {
  const s = startPitPump(1);
  assert.deepEqual([s.x, s.levels.length, s.phase, s.result, s.pumping, s.rain], [0, PUMP_SPOTS, 'pump', null, false, 1]);
  assert.deepEqual(s.levels, new Array(PUMP_SPOTS).fill(PUMP_START_LEVEL));
  assert.deepEqual(pumpStatus(s), { safe: 0, total: PUMP_SPOTS, left: PUMP_TIME_LIMIT, phase: 'pump', result: null, rain: rainNow(s), levels: s.levels });
  // 雨势倍率限制在 0–2
  assert.equal(startPitPump(5).rain, 2);
  assert.equal(startPitPump(-1).rain, 0);
});

test('积水处从左到右均匀分布在基坑里', () => {
  assert.equal(spotCenter(0), -PUMP_FIELD.x + (PUMP_FIELD.x * 2) / PUMP_SPOTS / 2);
  assert.ok(Math.abs(spotCenter(PUMP_SPOTS - 1) + spotCenter(0)) < 1e-9, '左右对称');
  for (let i = 1; i < PUMP_SPOTS; i++) assert.ok(Math.abs(spotCenter(i) - spotCenter(i - 1) - (PUMP_FIELD.x * 2) / PUMP_SPOTS) < 1e-9);
});

test('雨势一阵大一阵小，周期固定、可复现；不用随机数', () => {
  const a = startPitPump(1), b = startPitPump(1);
  for (let i = 0; i < 300; i++) { stepPitPump(a, idle, DT); stepPitPump(b, idle, DT); }
  assert.equal(rainNow(a), rainNow(b));
  const s = startPitPump(2);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 600; i++) { const r = rainNow(s); lo = Math.min(lo, r); hi = Math.max(hi, r); stepPitPump(s, idle, DT); }
  assert.ok(lo >= 2 * 0.2 - 1e-9 && hi <= 2 + 1e-9, `雨势在 0.2–1.0 倍之间起伏（实际 ${lo.toFixed(2)}–${hi.toFixed(2)}）`);
  assert.ok(hi - lo > 0.5, '一阵大一阵小，有起伏');
});

test('不抽水时，下雨让水位回升；水位不会超过 1', () => {
  const s = startPitPump(1);
  s.levels[0] = 0.1;
  for (let i = 0; i < 120; i++) stepPitPump(s, idle, DT);
  assert.ok(s.levels[0] > 0.1 + PUMP_RAIN_RATE * 0.6 * 2 * 0.9, `2 秒后回升（实际 ${s.levels[0].toFixed(3)}）`);
  // 限时到了之后玩法结束、状态不再变化，所以这一条只推到限时之前
  for (let i = 0; i < PUMP_TIME_LIMIT * 60 - 125 && s.phase !== 'done'; i++) stepPitPump(s, idle, DT);
  assert.ok(s.levels[0] > 0.2, `不抽水的话，限时内水位一路回升（实际 ${s.levels[0].toFixed(3)}）`);
  assert.ok(s.levels[0] <= 1, '水位不会超过 1');
  // 把水位直接设成接近满，再推进一步：不会超过 1
  const full = startPitPump(2);
  full.levels[0] = 0.999;
  for (let i = 0; i < 60; i++) stepPitPump(full, idle, DT);
  assert.equal(full.levels[0], 1, '最多涨到满');
});

test('抽水：正下方降得最快，两侧按距离衰减，影响半径之外不变', () => {
  const s = startPitPump(0);          // 不下雨，只看抽水
  s.x = spotCenter(2);
  const before = [...s.levels];
  for (let i = 0; i < 60; i++) stepPitPump(s, { ...idle, pour: true }, DT);
  const drops = s.levels.map((l, i) => before[i] - l);
  assert.ok(Math.abs(drops[2] - PUMP_RATE) < 0.01, `正下方 1 秒降 PUMP_RATE（实际 ${drops[2].toFixed(3)}）`);
  // 相邻两处离正下方一个间距
  const gap = (PUMP_FIELD.x * 2) / PUMP_SPOTS;
  assert.ok(gap < PUMP_RADIUS, '相邻的积水处也在影响半径内');
  const expectSide = PUMP_RATE * (1 - gap / PUMP_RADIUS);
  assert.ok(Math.abs(drops[1] - expectSide) < 0.01 && Math.abs(drops[3] - expectSide) < 0.01, `相邻处降 ${expectSide.toFixed(3)}（实际 ${drops[1].toFixed(3)} / ${drops[3].toFixed(3)}）`);
  assert.ok(drops[1] < drops[2] && drops[1] > 0, '相邻处降得慢一些');
  // 离得远的不受影响
  assert.ok(drops[0] < 1e-9, `最远处不受影响（间距 ${gap.toFixed(1)} 米 × 2，影响半径 ${PUMP_RADIUS} 米）`);
  assert.equal(s.pumping, true);
});

test('左右移动有加减速：按住逐渐提速到全速，松手后滑行一小段停下；不会移出基坑', () => {
  const s = startPitPump(0);
  for (let i = 0; i < 6; i++) stepPitPump(s, { ...idle, right: true }, DT);
  assert.ok(s.vx > 0 && s.vx < PUMP_PIPE_SPEED, `0.1 秒后速度 ${s.vx.toFixed(2)}（全速 ${PUMP_PIPE_SPEED}）`);
  for (let i = 0; i < 30; i++) stepPitPump(s, { ...idle, right: true }, DT);
  assert.ok(s.vx > PUMP_PIPE_SPEED * 0.9, `按住 0.6 秒后速度 ${s.vx.toFixed(2)}，接近全速`);
  const x0 = s.x;
  for (let i = 0; i < 120; i++) stepPitPump(s, idle, DT);
  const slid = s.x - x0;
  assert.ok(Math.abs(s.vx) < 0.01, '松手 2 秒后停下');
  assert.ok(slid > 0.5 && slid < 2.5, `松手后滑行 ${slid.toFixed(2)} 米（全速松手约 ${(PUMP_PIPE_SPEED / PUMP_PIPE_DAMP).toFixed(1)} 米）`);
  for (let i = 0; i < 600; i++) stepPitPump(s, { ...idle, right: true }, DT);
  assert.ok(Math.abs(s.x - PUMP_FIELD.x) < 1e-9, '停在基坑右端');
  for (let i = 0; i < 1200; i++) stepPitPump(s, { ...idle, left: true }, DT);
  assert.ok(Math.abs(s.x + PUMP_FIELD.x) < 1e-9, '停在基坑左端');
});

test('提示事件：某处积水刚好降到安全线以下时报 cleared，最后一处也降到时报 allSafe 并结束', () => {
  const s = startPitPump(0);
  s.x = spotCenter(0);
  let clearedAt = null;
  for (let i = 0; i < 600; i++) {
    const ev = stepPitPump(s, { ...idle, pour: true }, DT);
    if (ev.cleared) { clearedAt = s.levels[0]; break; }
  }
  assert.ok(clearedAt !== null && clearedAt <= PUMP_SAFE_LEVEL, `刚降到安全线以下时报 cleared（当时 ${clearedAt?.toFixed(3)}）`);
  // 最后一处也降下去：报 allSafe，同时结束
  const last = startPitPump(0);
  last.levels = last.levels.map((l, i) => (i < PUMP_SPOTS - 1 ? 0 : PUMP_SAFE_LEVEL + 0.01));
  last.x = spotCenter(PUMP_SPOTS - 1);
  let ev;
  for (let i = 0; i < 600 && last.phase !== 'done'; i++) ev = stepPitPump(last, { ...idle, pour: true }, DT);
  assert.equal(last.phase, 'done');
  assert.equal(ev.allSafe, true);
  assert.equal(ev.finished, true);
});

test('雨不大时，逐处抽水能在限时内把所有积水抽到安全线以下：抽排加固（A）', () => {
  const { s } = pumpAll(0.5);
  assert.equal(s.phase, 'done', '全部抽到安全线以下，提前结束');
  assert.equal(safeCount(s), PUMP_SPOTS);
  assert.equal(s.result, PUMP_RESULT.full);
  assert.equal(pumpResult(s), 'A');
  assert.ok(s.elapsed < PUMP_TIME_LIMIT, `全自动用了 ${s.elapsed.toFixed(1)} 秒`);
  assert.ok(s.elapsed > PUMP_TIME_LIMIT * 0.3, `全自动也要花些功夫（${s.elapsed.toFixed(1)} 秒）`);
});

test('限时到了还有积水没抽到安全线：按处数换算', () => {
  // 完全不抽：一处都没到安全线 → 边抽边干（C）
  const none = startPitPump(1);
  for (let i = 0; i < PUMP_TIME_LIMIT * 60 + 20; i++) stepPitPump(none, idle, DT);
  assert.equal(none.phase, 'done');
  assert.equal(safeCount(none), 0);
  assert.equal(none.result, PUMP_RESULT.poor);
  assert.equal(pumpResult(none), 'C');
  assert.equal(pumpStatus(none).left, 0);
  // 抽到 3 处（超过一半）后停手，等到限时结束 → 停工等雨停（B）
  const some = startPitPump(1);
  some.levels = some.levels.map((l, i) => (i < 3 ? 0.01 : 1));
  some.elapsed = PUMP_TIME_LIMIT - 0.01;
  stepPitPump(some, idle, DT);
  assert.equal(some.phase, 'done');
  assert.equal(safeCount(some), 3, '限时到时有 3 处在安全线以下');
  assert.equal(some.result, PUMP_RESULT.partial, '抽到一半以上、但没全部抽完：中等');
  assert.equal(pumpResult(some), 'B');
  // 只抽到 2 处（不到一半）→ 边抽边干（C）
  const few = startPitPump(1);
  few.levels = few.levels.map((l, i) => (i < 2 ? 0.01 : 1));
  few.elapsed = PUMP_TIME_LIMIT - 0.01;
  stepPitPump(few, idle, DT);
  assert.equal(few.result, PUMP_RESULT.poor);
});

test('当前步骤：该往左、该往右、在这里抽、继续抽', () => {
  const s = startPitPump(0);
  s.levels = [1, 0.9, 0.2, 0.2, 0.2];
  s.x = spotCenter(4);
  assert.equal(pumpHint(s), 'goLeft', '最深的一处在左边');
  s.levels = [0.2, 0.2, 0.2, 0.9, 1];
  s.x = spotCenter(0);
  assert.equal(pumpHint(s), 'goRight');
  s.x = spotCenter(4);
  assert.equal(pumpHint(s), 'pumpHere');
  stepPitPump(s, { ...idle, pour: true }, DT);
  assert.equal(pumpHint(s), 'keepPumping');
  s.phase = 'done';
  assert.equal(pumpHint(s), null);
});

test('同输入得到同结果；结束后不再推进', () => {
  const run = () => { const s = startPitPump(1.2); for (let i = 0; i < 900; i++) stepPitPump(s, { ...idle, pump: i % 40 < 25, left: i % 150 < 70, right: i % 150 >= 75 && i % 150 < 120 }, DT); return JSON.stringify(s); };
  assert.equal(run(), run());
  const done = pumpAll(0.5).s;
  const before = JSON.stringify(done);
  stepPitPump(done, { ...idle, pour: true, right: true }, DT);
  assert.equal(JSON.stringify(done), before);
});

test('限时要够用：小、中、大雨（雨势 0.5–1.2）下完美操作都能在限时内抽完；暴雨（雨势 2）抽不完', () => {
  // E07 默认是大雨天（雨势 1.2）。第一版的回升速度是 0.02：雨势 ≥ 1 时连完美操作都超时，最好的结果根本拿不到。
  for (const rain of [0.5, 1, 1.2]) {
    const { s } = pumpAll(rain);
    assert.equal(safeCount(s), PUMP_SPOTS, `雨势 ${rain}：5 处都抽到安全线以下`);
    assert.equal(s.phase, 'done');
    assert.ok(s.elapsed < PUMP_TIME_LIMIT, `雨势 ${rain}：全自动用时 ${s.elapsed.toFixed(1)} 秒，应在限时 ${PUMP_TIME_LIMIT} 秒内`);
    assert.equal(s.result, PUMP_RESULT.full);
    assert.ok(s.elapsed > PUMP_TIME_LIMIT * 0.3, `雨势 ${rain}：全自动也要花些功夫（${s.elapsed.toFixed(1)} 秒）`);
  }
  const storm = pumpAll(2).s;
  // 暴雨下：要么超时，要么很勉强——不能轻松完成
  assert.ok(safeCount(storm) < PUMP_SPOTS || storm.elapsed > PUMP_TIME_LIMIT * 0.7, `暴雨：全自动 ${storm.elapsed.toFixed(1)} 秒，到安全线 ${safeCount(storm)}/${PUMP_SPOTS} 处`);
});
