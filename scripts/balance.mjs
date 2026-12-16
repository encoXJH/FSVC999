// 固定种子，对照第 210 天的施工和答题策略。小游戏按事件选项结算。
import { directWork } from '../src/game/dispatch.js';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { stewardTick, setSteward } from '../src/game/steward.js';
import { applyChoice, getActiveEvent } from '../src/game/events.js';
import { judgeScore } from '../src/game/judge-chapter.js';
import { execute } from '../src/game/commands.js';

function run(seed, strategy) {
  const s = createState(seed);
  setSteward(s, strategy === 2 || strategy === 3);
  while (s.day < 210 && s.phase === 'play') {
    if (s.events.active) {
      const e = getActiveEvent(s);
      const chosen =
        e.kind === 'term' && strategy >= 2
          ? s.events.activeOptions.find((o) => o.correct === (strategy >= 3))
          : e.options.find((o) => !o.locked);
      assert.ok(applyChoice(s, e.id, chosen.key).ok);
      if (e.id === 'E01' && (strategy === 1 || strategy >= 4)) execute(s, { op: 'hire', trade: 'earth', n: 4 });
    } else {
      if (strategy >= 4) {
        if (strategy === 5 && s.day % 10 === 0) directWork(s);
        if (s.day === 22) execute(s,{op:'hire',trade:'structure',n:6});
        if (s.day === 60) execute(s,{op:'rent_crane',trade:'crane',n:4});
      }
      if (s.day > 1) stewardTick(s);
      stepDay(s);
    }
  }
  return judgeScore(s);
}
const names = ['不派工', '仅派土方', '托管节气全错', '托管节气全对','手动分批调度节气全对','分批调度并每十天指派'];
const results = names.map((_, strategy) => Array.from({ length: 20 }, (_, idx) => run(20230301 + idx, strategy)));
console.table(
  results.map((rows, i) => ({
    方案: names[i],
    平均分: rows.reduce((s, r) => s + r.total, 0) / rows.length,
    一星: rows.filter((r) => r.stars === 1).length,
    二星: rows.filter((r) => r.stars === 2).length,
    三星: rows.filter((r) => r.stars === 3).length,
  }))
);
for (let i = 0; i < 20; i++) {
  const [idle, earth, bad, good, manual] = results.map((rows) => rows[i]);
  assert.equal(idle.total, 0);
  assert.ok(earth.total > idle.total && bad.total > earth.total && good.total > bad.total);
  assert.ok(good.total <= 1000);
  assert.ok(manual.total > earth.total && manual.total <= 1000);
}
