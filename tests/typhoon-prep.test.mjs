// 台风限时抢险（T24）：完成度、三档换算、写入原防台旗标
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { TYPHOON_PREP_FULL, TYPHOON_PREP_PARTIAL, TYPHOON_PREP_WEIGHTS } from '../src/game/data/config.js';
import { startTyphoonPrep, handleTarget, isHandled, prepProgress, prepLevel, settleTyphoonPrep } from '../src/game/typhoon-prep.js';

const targets = (cranes, camps = 1, muster = 1) => [
  ...Array.from({ length: cranes }, (_, i) => ({ id: `crane${i}`, kind: 'crane' })),
  ...Array.from({ length: camps }, (_, i) => ({ id: `camp${i}`, kind: 'camp' })),
  ...Array.from({ length: muster }, (_, i) => ({ id: `muster${i}`, kind: 'muster' })),
];

test('处理一样算一样；重复点不算；不存在的目标无效', () => {
  const s = startTyphoonPrep(targets(2));
  assert.equal(handleTarget(s, 'crane0'), true);
  assert.equal(handleTarget(s, 'crane0'), false, '重复点');
  assert.equal(handleTarget(s, 'nope'), false);
  assert.equal(isHandled(s, 'crane0'), true);
  assert.equal(isHandled(s, 'crane1'), false);
  assert.deepEqual(s.done, ['crane0']);
});

test('完成度按类别等权：每类里看处理了几成', () => {
  const s = startTyphoonPrep(targets(4, 2, 1));
  handleTarget(s, 'crane0'); handleTarget(s, 'crane1'); handleTarget(s, 'crane2');   // 塔吊 3/4
  const p = prepProgress(s);
  assert.deepEqual(p.perKind, { crane: { total: 4, done: 3 }, camp: { total: 2, done: 0 }, muster: { total: 1, done: 0 } });
  // (3/4 + 0 + 0) / 3
  assert.ok(Math.abs(p.ratio - 0.25) < 1e-9);
  assert.deepEqual(TYPHOON_PREP_WEIGHTS, { crane: 1, camp: 1, muster: 1 });
});

test('没有塔吊时（第一次台风）塔吊不占权重，工棚和撤人决定结果', () => {
  const s = startTyphoonPrep(targets(0, 2, 1));
  assert.deepEqual(prepProgress(s).perKind, { camp: { total: 2, done: 0 }, muster: { total: 1, done: 0 } });
  handleTarget(s, 'camp0'); handleTarget(s, 'camp1'); handleTarget(s, 'muster0');
  assert.equal(prepProgress(s).ratio, 1);
  assert.equal(prepLevel(s), 'full');
});

test('三档换算：>= FULL 全面防台，>= PARTIAL 只降塔吊，否则没防', () => {
  const level = (handled, t = targets(4, 2, 1)) => { const s = startTyphoonPrep(t); for (const id of handled) handleTarget(s, id); return prepLevel(s); };
  assert.equal(level(['crane0', 'crane1', 'crane2', 'crane3', 'camp0', 'camp1', 'muster0']), 'full');
  // 按类别等权：塔吊 3/4 = 0.75，工棚 2/2 = 1，撤人 1/1 = 1，平均 0.917，仍是全面防台
  assert.equal(level(['crane0', 'crane1', 'crane2', 'camp0', 'camp1', 'muster0']), 'full', '平均 0.917');
  // 只降了塔吊、工棚和撤人都没做：(1 + 0 + 0) / 3 = 0.33 → 没防
  assert.equal(level(['crane0', 'crane1', 'crane2', 'crane3']), 'none', '平均 0.33');
  // 塔吊全降、工棚加固一半：(1 + 0.5 + 0) / 3 = 0.5 → 只降塔吊
  assert.equal(level(['crane0', 'crane1', 'crane2', 'crane3', 'camp0']), 'partial', '平均 0.5');
  // 塔吊全降、工棚全加固、没撤人：(1 + 1 + 0) / 3 = 0.67 → 只降塔吊
  assert.equal(level(['crane0', 'crane1', 'crane2', 'crane3', 'camp0', 'camp1']), 'partial', '平均 0.67');
  assert.equal(level(['crane0', 'crane1', 'camp0']), 'none');
  assert.equal(level([]), 'none');
  assert.ok(TYPHOON_PREP_FULL > TYPHOON_PREP_PARTIAL && TYPHOON_PREP_PARTIAL > 0);
});

test('结算写入原防台旗标并按档位收费；过境损失按原规则', () => {
  const full = createState(1);
  const s = startTyphoonPrep(targets(2, 1, 1));
  for (const t of s.targets) handleTarget(s, t.id);
  const cash = full.cash;
  const r = settleTyphoonPrep(full, s, 'typhoon1', { cost: 120 });
  assert.deepEqual([r.level, r.cost], ['full', 120]);
  assert.equal(full.flags.typhoon1, 'full');
  assert.equal(full.cash, cash - 120);
  assert.equal(full.spent.event, 120);

  const partial = createState(1);
  const p = startTyphoonPrep(targets(4, 2, 1));
  for (const id of ['crane0', 'crane1', 'crane2', 'crane3', 'camp0']) handleTarget(p, id);   // 平均 0.5
  const pr = settleTyphoonPrep(partial, p, 'typhoon2', { cost: 120 });
  assert.deepEqual([pr.level, pr.cost], ['partial', 40]);
  assert.equal(partial.flags.typhoon2, 'partial');

  const none = createState(1);
  const n = settleTyphoonPrep(none, startTyphoonPrep(targets(1, 1, 1)), 'typhoon1', { cost: 120 });
  assert.deepEqual([n.level, n.cost], ['none', 0]);
  assert.equal(none.cash, createState(1).cash, '没防不收费');

  // 过境结算读的是同一个旗标（第 150 天）：全面防台没有损失，只降塔吊损失一半，没防损失全额
  const settle = (level) => {
    const st = createState(3);
    st.day = 149; st.flags.typhoon1 = level;
    for (let i = 0; i < 5; i++) { const out = stepDay(st).find((o) => o.type === 'typhoon'); if (out) return out; }
    return null;
  };
  const fullOut = settle('full'), partialOut = settle('partial'), noneOut = settle('none');
  assert.equal(fullOut.loss, 0);
  assert.ok(noneOut.loss > 0);
  assert.ok(Math.abs(partialOut.loss - noneOut.loss / 2) < 1, '只降塔吊损失一半');
});

test('空目标清单不崩溃，完成度为 0', () => {
  const s = startTyphoonPrep([]);
  assert.deepEqual(prepProgress(s), { ratio: 0, perKind: {} });
  assert.equal(prepLevel(s), 'none');
  assert.equal(handleTarget(null, 'x'), false);
});
