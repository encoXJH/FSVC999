// tests/commands.test.mjs — 02 §10 指令校验测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { execute, validate } from '../src/game/commands.js';
import { createState } from '../src/game/state.js';
import { TRADES } from '../src/game/data/trades.js';

function freshState() {
  const s = createState(1, '测试');
  s.crews.structure.n = 6;
  s.crews.finish.n = 6;
  s.crews.earth.n = 3;
  s.cranes.n = 8;
  return s;
}

describe('commands', () => {
  it('hire 越界自动截断', () => {
    const s = freshState();
    // structure max 14，当前 6，招 20 → 截断到 8
    const r = execute(s, { op: 'hire', trade: 'structure', n: 20 });
    assert.ok(r.ok);
    assert.ok(r.summary.includes('8'), `应截断到 8，实际: ${r.summary}`);
    assert.equal(s.crews.structure.incoming.reduce((a, i) => a + i.n, 0), 8);
  });

  it('hire 拒绝未知的工种', () => {
    const s = freshState();
    const v = validate(s, { op: 'hire', trade: 'unknown', n: 1 });
    assert.equal(v.ok, false);
    assert.equal(v.code, 'bad_trade');
  });

  it('hire 遵守市场上限', () => {
    const s = freshState();
    s.crews.earth.n = TRADES.earth.max;
    const v = validate(s, { op: 'hire', trade: 'earth', n: 1 });
    assert.equal(v.ok, false);
    assert.equal(v.code, 'max');
  });

  it('set_policy 拒绝非法政策值', () => {
    const s = freshState();
    const v = validate(s, { op: 'set_policy', key: 'shift', value: 'invalid' });
    assert.equal(v.ok, false);
    assert.equal(v.code, 'bad_value');
  });

  it('set_priority 拒绝未知的包', () => {
    const s = freshState();
    const v = validate(s, { op: 'set_priority', pkg: 'P99', level: 'high' });
    assert.equal(v.ok, false);
    assert.equal(v.code, 'bad_pkg');
  });

  it('set_count 换算成 hire/dismiss', () => {
    const s = freshState();
    // 当前 structure 6，set_count 10 → hire 4
    const r = execute(s, { op: 'set_count', trade: 'structure', n: 10 });
    assert.ok(r.ok);
    assert.ok(r.summary.includes('4'), `应招募 4 个，实际: ${r.summary}`);
  });

  it('set_count 换算成 dismiss', () => {
    const s = freshState();
    // 当前 structure 6，set_count 2 → dismiss 4
    const r = execute(s, { op: 'set_count', trade: 'structure', n: 2 });
    assert.ok(r.ok);
    assert.ok(r.summary.includes('4'), `应解散 4 个，实际: ${r.summary}`);
    assert.equal(s.crews.structure.n, 2);
  });

  it('emergency 拒绝未知的应急措施', () => {
    const s = freshState();
    const v = validate(s, { op: 'emergency', key: 'invalid' });
    assert.equal(v.ok, false);
    assert.equal(v.code, 'bad_emergency');
  });

  it('rent_crane 越界自动截断', () => {
    const s = freshState();
    // crane max 18，当前 8，租 20 → 截断到 10
    const r = execute(s, { op: 'rent_crane', n: 20 });
    assert.ok(r.ok);
    assert.ok(r.summary.includes('10'), `应截断到 10，实际: ${r.summary}`);
  });

  it('dismiss 不超过当前数量', () => {
    const s = freshState();
    const r = execute(s, { op: 'dismiss', trade: 'earth', n: 10 });
    assert.ok(r.ok);
    assert.ok(r.summary.includes('3'), `应只撤 3 个，实际: ${r.summary}`);
    assert.equal(s.crews.earth.n, 0);
  });

  it('不认识的 op 被拒绝', () => {
    const s = freshState();
    const v = validate(s, { op: 'hack', n: 1 });
    assert.equal(v.ok, false);
    assert.equal(v.code, 'bad_op');
  });
});
