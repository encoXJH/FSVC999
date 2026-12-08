// 资金状态与负债结算：资金为负后越亏越紧，竣工时按负债分档
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import {
  financeState, interestMult, hireCap, materialsCutOff, debtOutcome,
} from '../src/game/finance.js';
import { getActiveEvent, applyChoice } from '../src/game/events.js';
import {
  FINANCE_TIGHT, FINANCE_CUTOFF, FINANCE_TIGHT_RATE_MULT, FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP,
  FINANCE_DEBT_SPLIT, FINANCE_DEBT_GRADE_MAX, FINANCE_REPAY_PER_MONTH, FINANCE_CUTOFF_WAGE_RATE,
} from '../src/game/data/config.js';

test('资金状态分四档：正常、透支、银行收紧、供应商停供', () => {
  assert.equal(financeState(5000), 'ok');
  assert.equal(financeState(0), 'ok', '刚好为 0 不算透支');
  assert.equal(financeState(-1), 'overdrawn');
  assert.equal(financeState(FINANCE_TIGHT), 'overdrawn', '刚好在线上还不算收紧：和失败线一样，严格低于线才升级');
  assert.equal(financeState(FINANCE_TIGHT - 1), 'tight');
  assert.equal(financeState(FINANCE_CUTOFF), 'tight', '刚好在线上还只是收紧');
  assert.equal(financeState(FINANCE_CUTOFF - 1), 'cutoff');
  assert.ok(FINANCE_TIGHT < 0 && FINANCE_CUTOFF < FINANCE_TIGHT, '收紧线在 0 以下，停供线在收紧线以下');
});

test('银行收紧后透支利息加倍；只是透支时不变', () => {
  assert.equal(interestMult(100), 1);
  assert.equal(interestMult(-1), 1);
  assert.equal(interestMult(FINANCE_TIGHT), 1, '刚好在线上不加倍');
  assert.equal(interestMult(FINANCE_TIGHT - 1), FINANCE_TIGHT_RATE_MULT);
  assert.equal(interestMult(FINANCE_CUTOFF - 1), FINANCE_TIGHT_RATE_MULT);
});

test('招人：正常时没有上限；银行收紧后一次最多招 1 个队，路上的队伍加上这次不超过 2 个', () => {
  const s = createState(1);
  assert.equal(hireCap(s), Infinity, '正常时没有上限');
  s.cash = -1;
  assert.equal(hireCap(s), Infinity, '只是透支（没到收紧线）不限制招人');
  s.cash = FINANCE_TIGHT;
  assert.equal(hireCap(s), Infinity, '刚好在线上还不限制招人');
  s.cash = FINANCE_TIGHT - 1;
  assert.equal(hireCap(s), Math.min(FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP), '银行收紧：路上没有队伍时能招 1 个');
  s.crews.earth.incoming.push({ arrive: 5, n: 1 });
  assert.equal(hireCap(s), Math.min(FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP - 1), '路上已有 1 个队');
  s.crews.structure.incoming.push({ arrive: 5, n: 1 });
  assert.equal(hireCap(s), 0, '路上已有 2 个队：暂时招不了');
  // 已经到工地的队伍不占这个名额
  s.crews.earth.incoming = []; s.crews.structure.incoming = [];
  s.crews.earth.n = 6;
  assert.equal(hireCap(s), Math.min(FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP), '到工地的队伍不受限');
  s.cash = FINANCE_CUTOFF - 1;
  assert.equal(hireCap(s), Math.min(FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP), '停供时同样受限');
  s.cash = 0;
  assert.equal(hireCap(s), Infinity, '资金回到 0 及以上：不再受限');
});

test('供应商停供：资金低于停供线时材料断供，回到线以上复工', () => {
  const s = createState(1);
  assert.equal(materialsCutOff(s), false);
  s.cash = FINANCE_TIGHT - 1;
  assert.equal(materialsCutOff(s), false, '银行收紧还不停供，只是利息加倍、招人受限');
  s.cash = FINANCE_CUTOFF - 0.01;
  assert.equal(materialsCutOff(s), true, '低于停供线：材料断供');
  s.cash = FINANCE_CUTOFF;
  assert.equal(materialsCutOff(s), false, '回到停供线：复工');
});

test('竣工时的负债分三档：没有欠债、欠债、欠得太多', () => {
  assert.deepEqual(debtOutcome(1000), { level: 'none', debt: 0, months: 0, gradeCapped: false });
  assert.deepEqual(debtOutcome(0), { level: 'none', debt: 0, months: 0, gradeCapped: false });
  // 欠 900 万：结局里写明要还，不降结局
  const small = debtOutcome(-900);
  assert.equal(small.level, 'debt');
  assert.equal(small.debt, 900);
  assert.equal(small.months, Math.ceil(900 / FINANCE_REPAY_PER_MONTH));
  assert.equal(small.gradeCapped, false);
  // 刚好到分界线（欠 10000 万）：还是"欠债"，不降结局
  const edge = debtOutcome(-FINANCE_DEBT_SPLIT);
  assert.equal(edge.level, 'debt');
  assert.equal(edge.debt, FINANCE_DEBT_SPLIT);
  // 超过分界线：结局降为"负债经营"
  const heavy = debtOutcome(-FINANCE_DEBT_SPLIT - 1);
  assert.equal(heavy.level, 'heavy');
  assert.equal(heavy.gradeCapped, true);
  assert.equal(heavy.months, Math.ceil((FINANCE_DEBT_SPLIT + 1) / FINANCE_REPAY_PER_MONTH), '预计还清时间按每月能还的金额算');
  // 负债再多，还清时间也至少 1 个月
  assert.ok(debtOutcome(-1).months >= 1);
  assert.equal(FINANCE_DEBT_GRADE_MAX, 'B');
});

test('评级上限：欠债太多时最多到 B；没有欠债或欠债较少时不限制', async () => {
  const { capGrade } = await import('../src/game/finance.js');
  assert.equal(capGrade('S', -FINANCE_DEBT_SPLIT - 1), FINANCE_DEBT_GRADE_MAX);
  assert.equal(capGrade('A', -FINANCE_DEBT_SPLIT - 1), FINANCE_DEBT_GRADE_MAX);
  assert.equal(capGrade('B', -FINANCE_DEBT_SPLIT - 1), 'B', '本来就到上限：不变');
  assert.equal(capGrade('C', -FINANCE_DEBT_SPLIT - 1), 'C', '比上限更差：保持原评级');
  assert.equal(capGrade('S', -FINANCE_DEBT_SPLIT), 'S', '刚好到分界线还不降结局');
  assert.equal(capGrade('S', -1), 'S');
  assert.equal(capGrade('A', 5000), 'A');
});

test('结局判定：竣工结算后欠债太多时是"负债经营"；欠债较少时结局不变、正文后面接一段还债说明', async () => {
  const { buildEnding } = await import('../src/game/ending.js');
  const { ending } = await import('../src/game/scoring.js');
  const base = createState(1);
  base.milestones.M4 = { done: true, day: 890, onTime: true };
  const at = (cash) => { const s = JSON.parse(JSON.stringify(base)); s.cash = cash; return s; };

  // 没有欠债：结局和正文都不提债
  const rich = buildEnding(at(12000));
  assert.equal(rich.result.id, 'A');
  assert.ok(!/欠|债/.test(rich.text), '没有欠债时正文不提债');

  // 欠债较少：结局不变，正文末尾写明欠了多少、要还多久
  const small = buildEnding(at(-900));
  assert.deepEqual(small.result, { id: 'A' }, '欠债较少时结局不变');
  assert.match(small.text, /账上还欠着 900 万/);
  assert.match(small.text, /要还 \d+ 个月/);
  assert.ok(!small.text.includes('{debt}') && !small.text.includes('{months}'), '占位符全部替换');
  assert.equal(small.grade, 'A', '欠债较少时评级不变');

  // 欠债太多：结局降为"负债经营"，评级最多到 B
  const heavy = buildEnding(at(-FINANCE_DEBT_SPLIT - 1));
  assert.deepEqual(heavy.result, { id: 'B', variant: 'debt' });
  assert.equal(heavy.title, '《债台上的校园》');
  assert.match(heavy.text, /欠着 10,001 万/);
  assert.equal(heavy.grade, FINANCE_DEBT_GRADE_MAX, '评级被压到上限');

  // 受贿和重大事故比负债更严重，仍然优先
  const bribed = at(-FINANCE_DEBT_SPLIT - 1);
  bribed.flags.bribe_exposed = true;
  assert.deepEqual(ending(bribed), { id: 'C', variant: 'bribe' });
  // 失败结局不受资金影响
  const failed = at(-FINANCE_DEBT_SPLIT - 1);
  failed.phase = 'failed'; failed.flags._cashFailDays = 30;
  assert.deepEqual(ending(failed), { id: 'fail', cause: 'cash' });
});

test('模拟里资金跌破停供线时：要材料的阶段停工；停供期间队伍日费减半、利息加倍', async () => {
  const { stepDay } = await import('../src/game/sim.js');
  const { dailyCost } = await import('../src/game/economy.js');
  const { INTEREST_RATE } = await import('../src/game/data/config.js');
  const run = (cash, days) => {
    const s = createState(7);
    s.day = 200;
    s.cash = cash;
    // 一个正在做主体的包（P02 教学主楼）：前置的场地准备已完工，配 2 个结构队和 4 台塔吊
    s.packages.P01.doneDay = 40;
    Object.assign(s.packages.P02, { phaseIdx: 2, prog: 10, startDay: 100 });
    s.crews.structure.n = 2;
    s.cranes.n = 4;
    const before = s.packages.P02.wuDone;
    let cutDays = 0;
    for (let i = 0; i < days; i++) {
      while (s.events.active) { const ev = getActiveEvent(s); applyChoice(s, ev.id, ev.options[0].key); }
      s.cash = cash;   // 固定住资金，只看这一档下的行为
      const outputs = stepDay(s);
      if (outputs.some((o) => o.type === 'materialCutOff')) cutDays++;
    }
    return { gained: s.packages.P02.wuDone - before, cutDays };
  };
  // 资金正常：主体照常推进
  const ok = run(5000, 3);
  assert.ok(ok.gained > 0, `正常时主体有进度（3 天共 ${ok.gained.toFixed(2)}）`);
  assert.equal(ok.cutDays, 0, '正常时没有停供');
  // 供应商停供：主体完全没有进度
  const cut = run(FINANCE_CUTOFF - 1, 3);
  assert.equal(cut.gained, 0, '停供期间要材料的阶段没有进度');
  assert.equal(cut.cutDays, 3, '每天都输出停供');
  // 银行收紧但没停供：主体照常推进
  const tight = run(FINANCE_TIGHT - 1, 3);
  assert.ok(tight.gained > 0, `只是收紧时不停工（3 天共 ${tight.gained.toFixed(2)}）`);
  assert.equal(tight.cutDays, 0);
  // 日费：停供期间队伍只拿一半
  const wages = (cash) => { const s = createState(1); s.cash = cash; s.crews.earth.n = 2; return dailyCost(s).labor; };
  assert.ok(Math.abs(wages(FINANCE_CUTOFF - 1) / wages(FINANCE_TIGHT - 1) - FINANCE_CUTOFF_WAGE_RATE) < 1e-9, '停供期间的日费是收紧时的一半');
  // 利息：利息本身和亏空金额成正比，所以要在同一笔亏空下比较。
  // 把资金固定在收紧线以下 1 万的位置（亏空 8001 万），和"同样亏空、按原利率"的理论值比。
  const interest = (cash) => { const s = createState(1); s.cash = cash; return dailyCost(s).interest; };
  const at = FINANCE_TIGHT - 1, atCutoff = FINANCE_CUTOFF - 1;
  assert.ok(Math.abs(interest(-100) - 100 * INTEREST_RATE) < 0.01, '只是透支：利息按原利率');
  assert.ok(Math.abs(interest(at) - (-at) * INTEREST_RATE * FINANCE_TIGHT_RATE_MULT) < 0.01, '收紧：同一笔亏空的利息加倍');
  assert.ok(Math.abs(interest(atCutoff) - (-atCutoff) * INTEREST_RATE * FINANCE_TIGHT_RATE_MULT) < 0.01, '停供：同样加倍');
});

test('招人指令：银行收紧后一次只招到 1 个队，路上的队伍满了就招不了并说明原因', async () => {
  const { execute } = await import('../src/game/commands.js');
  const s = createState(3);
  // 正常时一次可以招 3 个队
  assert.equal(execute(s, { op: 'hire', trade: 'earth', n: 3 }).ok, true);
  assert.equal(s.crews.earth.incoming.reduce((a, i) => a + i.n, 0), 3);
  s.crews.earth.incoming = [];
  // 银行收紧：要招 3 个，只招到 1 个（返回 ok，并说明被截断）
  s.cash = FINANCE_TIGHT - 1;
  const one = execute(s, { op: 'hire', trade: 'earth', n: 3 });
  assert.equal(one.ok, true);
  assert.equal(one.truncated, true, '执行路径的返回值用布尔值标记"被截断"（原有约定）');
  assert.equal(s.crews.earth.incoming.reduce((a, i) => a + i.n, 0), Math.min(FINANCE_TIGHT_HIRE_MAX, FINANCE_TIGHT_INCOMING_CAP));
  // 再招一个：路上的队伍到了上限，招不了
  const more = execute(s, { op: 'hire', trade: 'structure', n: 1 });
  if (FINANCE_TIGHT_INCOMING_CAP - FINANCE_TIGHT_HIRE_MAX <= 0) {
    assert.equal(more.ok, false);
    assert.equal(more.code, 'finance');
    assert.ok(/银行收紧/.test(more.human), `说明原因："${more.human}"`);
  } else {
    assert.equal(more.ok, true);
    const full = execute(s, { op: 'hire', trade: 'finish', n: 1 });
    assert.equal(full.ok, false);
    assert.equal(full.code, 'finance');
  }
  // 资金回到收紧线以上：不再限制
  s.cash = 100;
  assert.equal(execute(s, { op: 'hire', trade: 'finish', n: 3 }).ok, true);
});
