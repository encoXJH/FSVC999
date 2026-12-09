// 混凝土浇筑（E24 寒潮）：移动布料杆、出料、合格区间、溢出、限时、结果换算
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POUR_CELLS, POUR_TIME_LIMIT, POUR_COLD_SECONDS, POUR_FIELD, POUR_CART_SPEED, POUR_CART_DAMP, POUR_FILL_RATE,
  POUR_MIN, POUR_MAX, POUR_RESULT, POUR_PARTIAL_CELLS, POUR_SPREAD_NEAR,
} from '../src/game/data/config.js';
import {
  startConcretePour, stepConcretePour, cellSpan, cellAt, cellOk, pourHint, pourStatus, pourResult, pourShares,
} from '../src/game/concrete-pour.js';

const idle = { left: false, right: false, pour: false };
const DT = 1 / 60;
const CELL_W = (POUR_FIELD.x * 2) / POUR_CELLS;   // 每格的宽度（米）

// 自动驾驶：从最左格开始，逐格移动到格子中心，按住出料直到浇到 0.9（合格区间中段），再去下一格。
// aim 是每格浇到多高停手（默认 0.9）；stopInMiddle 表示浇到第几格后就不浇了。
function pourAll({ aim = 0.9, stopAfter = POUR_CELLS, cold = false, holdOver = false } = {}) {
  const s = startConcretePour(cold);
  const run = (keys, seconds) => { for (let i = 0; i < seconds * 60 && s.phase !== 'done'; i++) stepConcretePour(s, keys, DT); };
  for (let i = 0; i < Math.min(stopAfter, POUR_CELLS); i++) {
    const target = cellSpan(i).center;
    // 移动到格子中心
    for (let k = 0; k < 600 && Math.abs(s.x - target) > 0.05 && s.phase !== 'done'; k++) {
      const dx = target - s.x;
      stepConcretePour(s, { ...idle, right: dx > 0, left: dx < 0 }, DT);
    }
    // 出料直到浇到 aim
    for (let k = 0; k < 600 && s.cells[i] < aim && s.phase !== 'done'; k++) stepConcretePour(s, { ...idle, pour: true }, DT);
    // 浇过头：只在最后一格多浇半秒（其余格保持合格）
    if (holdOver && i === POUR_CELLS - 1) run({ ...idle, pour: true }, 0.5);
  }
  // 浇完后松手，等它收面结束（规则：所有格子都浇够后，停手 0.6 秒自动收面）
  if (stopAfter >= POUR_CELLS) run(idle, 2);
  return { s, run };
}

test('开局：布料杆在楼板正中，所有格子都是空的', () => {
  const s = startConcretePour(false);
  assert.deepEqual([s.x, s.cells.length, s.phase, s.result, s.spilled, s.cold], [0, POUR_CELLS, 'pour', null, 0, false]);
  assert.deepEqual(pourStatus(s), { good: 0, total: POUR_CELLS, over: 0, left: POUR_TIME_LIMIT, phase: 'pour', result: null, spilled: 0, cell: cellAt(0), fill: 0 });
  assert.equal(startConcretePour(true).cold, true);
});

test('格子从左到右等宽排列，铺满整块楼板', () => {
  assert.equal(cellSpan(0).left, -POUR_FIELD.x);
  assert.equal(cellSpan(POUR_CELLS - 1).right, POUR_FIELD.x);
  for (let i = 1; i < POUR_CELLS; i++) assert.ok(Math.abs(cellSpan(i).left - cellSpan(i - 1).right) < 1e-9, `第 ${i} 格紧挨着前一格`);
  assert.equal(cellAt(-POUR_FIELD.x), 0);
  assert.equal(cellAt(POUR_FIELD.x - 0.001), POUR_CELLS - 1);
  assert.equal(cellAt(POUR_FIELD.x + 1), -1, '楼板外不算任何一格');
  assert.equal(cellAt(-POUR_FIELD.x - 1), -1);
});

test('左右移动有加减速：按住逐渐提速到全速，松手后滑行一小段停下；不会移出楼板', () => {
  const s = startConcretePour();
  // 刚按下时还没有全速：0.1 秒后速度在 0 和全速之间
  for (let i = 0; i < 6; i++) stepConcretePour(s, { ...idle, right: true }, DT);
  assert.ok(s.vx > 0 && s.vx < POUR_CART_SPEED, `0.1 秒后速度 ${s.vx.toFixed(2)}（全速 ${POUR_CART_SPEED}）`);
  // 持续按住：约 0.5 秒后接近全速
  for (let i = 0; i < 30; i++) stepConcretePour(s, { ...idle, right: true }, DT);
  assert.ok(s.vx > POUR_CART_SPEED * 0.9, `按住 0.6 秒后速度 ${s.vx.toFixed(2)}，接近全速`);
  // 松手：滑行一小段后停下（滑行距离 = 速度 / 阻尼，约 1 米）
  const x0 = s.x;
  for (let i = 0; i < 120; i++) stepConcretePour(s, idle, DT);
  const slid = s.x - x0;
  assert.ok(Math.abs(s.vx) < 0.01, '松手 2 秒后停下');
  assert.ok(slid > 0.5 && slid < 2, `松手后滑行 ${slid.toFixed(2)} 米（全速松手约 ${POUR_CART_SPEED / POUR_CART_DAMP} 米）`);
  // 不会移出楼板
  for (let i = 0; i < 600; i++) stepConcretePour(s, { ...idle, right: true }, DT);
  assert.ok(Math.abs(s.x - POUR_FIELD.x) < 1e-9, '停在楼板右端');
  assert.equal(s.vx, 0, '到了端头速度归零');
  for (let i = 0; i < 1200; i++) stepConcretePour(s, { ...idle, left: true }, DT);
  assert.ok(Math.abs(s.x + POUR_FIELD.x) < 1e-9, '停在楼板左端');
});

test('摊料：对着格子中间浇全部进本格；压着格线浇会摊给旁边那一格，在格线上时两格对半', () => {
  const shares = (x) => Object.fromEntries(pourShares(x).map(([i, k]) => [i, k]));
  // 格子中间：100% 进本格
  assert.deepEqual(shares(cellSpan(3).center), { 3: 1 });
  // 离格线够远：仍然全部进本格
  assert.deepEqual(shares(cellSpan(3).left + CELL_W * (POUR_SPREAD_NEAR + 0.05)), { 3: 1 }, '离格线超过 POUR_SPREAD_NEAR 的格宽时不摊');
  // 靠近格线：摊给旁边那一格，越近摊得越多
  const near = (d) => shares(cellSpan(3).left + CELL_W * d)[3];
  assert.ok(near(0.25) > near(0.1) && near(0.1) > near(0.02), `本格拿到的比例随靠近格线递减：${near(0.25).toFixed(2)} → ${near(0.1).toFixed(2)} → ${near(0.02).toFixed(2)}`);
  // 在格线上：两格对半
  const onLine = shares(cellSpan(3).left);
  assert.ok(Math.abs(onLine[3] - 0.5) < 1e-9 && Math.abs(onLine[2] - 0.5) < 1e-9, `在格线上：${JSON.stringify(onLine)}`);
  // 最边上的格外侧没有格子：摊不出去的部分留在本格
  assert.deepEqual(shares(-POUR_FIELD.x), { 0: 1 }, '最左端');
  assert.deepEqual(shares(POUR_FIELD.x), { [POUR_CELLS - 1]: 1 }, '最右端');
  // 任何位置分到的比例之和都是 1
  for (let x = -POUR_FIELD.x; x <= POUR_FIELD.x; x += 0.13) {
    const sum = pourShares(x).reduce((a, [, k]) => a + k, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `x=${x.toFixed(2)} 时比例之和 ${sum}`);
  }
  assert.deepEqual(pourShares(POUR_FIELD.x + 1), [], '楼板外不出料');
  // 实际出料：在格线上按 1 秒，两格各涨一半
  const s = startConcretePour();
  s.x = cellSpan(3).left;
  stepConcretePour(s, { ...idle, pour: true }, 1);
  assert.ok(Math.abs(s.cells[3] - POUR_FILL_RATE * 0.5) < 0.02 && Math.abs(s.cells[2] - POUR_FILL_RATE * 0.5) < 0.02, `两格各 ${s.cells[3].toFixed(3)} / ${s.cells[2].toFixed(3)}`);
});

test('提示事件：某一格刚好浇到合格时报 filled，刚好溢出时报 overflowed', () => {
  const s = startConcretePour();
  s.x = cellSpan(3).center;
  let filledAt = null, overflowAt = null;
  for (let i = 0; i < 200; i++) {
    const ev = stepConcretePour(s, { ...idle, pour: true }, DT);
    if (ev.filled && filledAt === null) filledAt = s.cells[3];
    if (ev.overflowed && overflowAt === null) overflowAt = s.cells[3];
  }
  assert.ok(filledAt !== null && Math.abs(filledAt - POUR_MIN) < 0.02, `刚浇够时报 filled（当时 ${filledAt?.toFixed(3)}）`);
  assert.ok(overflowAt !== null && overflowAt > POUR_MAX, `刚溢出时报 overflowed（当时 ${overflowAt?.toFixed(3)}）`);
  // 只报一次：继续浇不再报
  const again = stepConcretePour(s, { ...idle, pour: true }, DT);
  assert.equal(again.filled, false);
});

test('出料：正下方那一格升高；不按空格就不升；浇过头会溢出并记下溢出量', () => {
  const s = startConcretePour();
  const x0 = cellSpan(3).center;   // 对准第 4 格的中心（不是格线）
  s.x = x0;
  stepConcretePour(s, { ...idle, pour: true }, 0.5);
  assert.ok(Math.abs(s.cells[cellAt(x0)] - POUR_FILL_RATE * 0.5) < 1e-9, '半秒升高 = 速度 × 时间');
  assert.equal(s.cells.filter((c) => c > 0).length, 1, '对准格子中心时只有这一格升高');
  const filled = s.cells[cellAt(x0)];
  stepConcretePour(s, idle, 0.5);
  assert.equal(s.cells[cellAt(x0)], filled, '松开空格就不再升高');
  // 浇过头：一直按到上限
  for (let i = 0; i < 200 && s.cells[cellAt(x0)] <= POUR_MAX; i++) stepConcretePour(s, { ...idle, pour: true }, DT);
  const justOver = s.cells[cellAt(x0)];
  assert.ok(justOver > POUR_MAX, '超过了合格上限');
  assert.ok(s.spilled > 0, '记下了溢出量');
  assert.ok(Math.abs(s.spilled - (justOver - POUR_MAX)) < 1e-9, '溢出量 = 超出上限的部分');
  assert.equal(cellOk(justOver), false, '超过上限的格子不合格');
  assert.equal(cellOk(POUR_MIN), true, '刚好到下限合格');
  assert.equal(cellOk(POUR_MAX), true, '刚好到上限合格');
  assert.equal(cellOk(POUR_MIN - 0.01), false, '浇不够不合格');
});

test('8 格全部浇到合格区间、没有溢出：保温养护（A）', () => {
  const { s } = pourAll();
  assert.equal(s.phase, 'done', '浇完所有格子后自动收面结束');
  assert.deepEqual(s.cells.map((c) => cellOk(c)), new Array(POUR_CELLS).fill(true));
  assert.equal(s.spilled, 0);
  assert.equal(s.result, POUR_RESULT.clean);
  assert.equal(pourResult(s), 'A');
  assert.equal(pourStatus(s).good, POUR_CELLS);
});

test('寒潮天的限时要合适：完美操作能在限时内完成，并且要占限时的一半左右（不能太轻松，也不能来不及）', () => {
  // 实际玩法用的是寒潮天的会话。限时的依据就是这里量出来的用时（见 config.js 的 POUR_COLD_SECONDS）。
  const { s } = pourAll({ cold: true });
  assert.equal(s.result, POUR_RESULT.clean, '完美操作拿到最好的结果');
  const ratio = s.elapsed / POUR_COLD_SECONDS;
  assert.ok(ratio < 0.75, `完美操作用了 ${s.elapsed.toFixed(1)} 秒，占限时 ${POUR_COLD_SECONDS} 秒的 ${(ratio * 100).toFixed(0)}%：要给真人留出余量`);
  assert.ok(ratio > 0.3, `完美操作用了 ${s.elapsed.toFixed(1)} 秒，占限时的 ${(ratio * 100).toFixed(0)}%：不能太轻松`);
});

test('浇完所有格子但停手后要等片刻才收面', () => {
  const { s } = pourAll();
  assert.ok(s.elapsed > 0);
  // 没有溢出、全部合格时，收面前的状态：阶段还是 pour，提示当前格已浇好
  const t = startConcretePour();
  for (let i = 0; i < POUR_CELLS; i++) t.cells[i] = 0.9;
  stepConcretePour(t, idle, 0.1);
  assert.equal(t.phase, 'pour', '刚停手 0.1 秒：还没收面');
  for (let i = 0; i < 60; i++) stepConcretePour(t, idle, 0.02);
  assert.equal(t.phase, 'done', '停手够久后收面结束');
});

test('有溢出或有不合格的格子：寒潮期间停止浇筑（B）', () => {
  // 浇过头：只有最后一格多浇了半秒（溢出），其余 7 格合格
  const over = pourAll({ holdOver: true });
  assert.equal(over.s.phase, 'done');
  assert.equal(over.s.result, POUR_RESULT.partial, '有溢出时不是最好的结果');
  assert.equal(pourResult(over.s), 'B');
  // 有不合格的格子：最后两格没浇
  const partial = pourAll({ stopAfter: POUR_CELLS - 2 });
  for (let i = 0; i < POUR_TIME_LIMIT * 60 + 30 && partial.s.phase !== 'done'; i++) stepConcretePour(partial.s, idle, DT);
  assert.equal(partial.s.phase, 'done', '限时到了结束');
  assert.equal(partial.s.result, POUR_RESULT.partial, `合格 ${POUR_CELLS - 2} 格（达到 ${POUR_PARTIAL_CELLS} 格）是中等`);
  assert.ok(partial.s.elapsed >= POUR_TIME_LIMIT - 0.02);
});

test('合格不到 5 格：照常浇筑（C，最差）', () => {
  const few = pourAll({ stopAfter: 3 });
  for (let i = 0; i < POUR_TIME_LIMIT * 60 + 30 && few.s.phase !== 'done'; i++) stepConcretePour(few.s, idle, DT);
  assert.equal(few.s.phase, 'done');
  assert.equal(few.s.result, POUR_RESULT.poor);
  assert.equal(pourResult(few.s), 'C');
});

test('限时：平时 60 秒，寒潮天 40 秒；时间到了就结束', () => {
  const warm = startConcretePour(false);
  for (let i = 0; i < POUR_TIME_LIMIT * 60 - 5; i++) stepConcretePour(warm, idle, DT);
  assert.equal(warm.phase, 'pour');
  for (let i = 0; i < 20 && warm.phase !== 'done'; i++) stepConcretePour(warm, idle, DT);
  assert.equal(warm.phase, 'done');
  assert.ok(Math.abs(warm.elapsed - POUR_TIME_LIMIT) < 0.02, `平时 ${POUR_TIME_LIMIT} 秒结束`);
  const cold = startConcretePour(true);
  for (let i = 0; i < POUR_COLD_SECONDS * 60 + 30 && cold.phase !== 'done'; i++) stepConcretePour(cold, idle, DT);
  assert.ok(Math.abs(cold.elapsed - POUR_COLD_SECONDS) < 0.02, `寒潮天 ${POUR_COLD_SECONDS} 秒结束`);
  assert.equal(pourStatus(cold).left, 0);
  assert.equal(pourStatus(startConcretePour(true)).left, POUR_COLD_SECONDS, '寒潮天倒计时从 40 秒起');
});

test('当前步骤：楼板外、待浇、正在浇、这一格浇好、浇过头', () => {
  const s = startConcretePour();
  s.x = POUR_FIELD.x + 3;
  assert.equal(pourHint(s), 'moveToSlab');
  s.x = 0;
  assert.equal(pourHint(s), 'pourHere');
  s.pouring = true;
  assert.equal(pourHint(s), 'keepPouring');
  s.pouring = false;
  s.cells[cellAt(0)] = 0.9;
  assert.equal(pourHint(s), 'cellDone');
  s.cells[cellAt(0)] = POUR_MAX + 0.05;
  assert.equal(pourHint(s), 'overfilled');
  s.phase = 'done';
  assert.equal(pourHint(s), null);
});

test('同输入得到同结果；结束后不再推进', () => {
  const run = () => { const s = startConcretePour(true); for (let i = 0; i < 900; i++) stepConcretePour(s, { ...idle, pour: i % 30 < 20, right: i % 120 < 60 }, DT); return JSON.stringify(s); };
  assert.equal(run(), run());
  const done = pourAll().s;
  const before = JSON.stringify(done);
  stepConcretePour(done, { ...idle, pour: true, right: true }, DT);
  assert.equal(JSON.stringify(done), before, '结束后状态不变');
});
