// 动手玩法的机会次数（attempts.js）：只有规定时间内没完成才有"再试一次"
import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDSON_ATTEMPTS } from '../src/game/data/config.js';
import { startAttempts, finishAttempt, canRetry, nextAttempt, attemptStatus } from '../src/game/attempts.js';

test('一局两次机会（用户要求：每个动手类游戏给两次机会）', () => {
  assert.equal(HANDSON_ATTEMPTS, 2);
});

test('开局是第 1 次；进行中不能重来', () => {
  const run = startAttempts();
  assert.deepEqual(attemptStatus(run), { attempt: 1, attempts: 2, left: 1, canRetry: false, completed: false, lastAttempt: false });
  assert.equal(canRetry(run), false, '还没出结果');
  assert.equal(nextAttempt(run), null, '进行中不能重来');
  assert.equal(run.attempt, 1);
});

test('游戏已经完成（限时内做完）：不需要"再试一次"，直接结算', () => {
  for (const key of ['A', 'B', 'C']) {
    const run = startAttempts();
    assert.equal(finishAttempt(run, key, true), false, `拿到 ${key} 但做完了：不能再来`);
    assert.deepEqual(attemptStatus(run), { attempt: 1, attempts: 2, left: 1, canRetry: false, completed: true, lastAttempt: false });
    assert.equal(nextAttempt(run), null);
  }
  // 第 2 次才做完：同样是"完成"，不再重试
  const again = startAttempts();
  finishAttempt(again, 'B', false);
  nextAttempt(again);
  assert.equal(finishAttempt(again, 'A', true), false);
  assert.equal(attemptStatus(again).completed, true);
  assert.equal(attemptStatus(again).canRetry, false);
});

test('第 1 次限时内没完成：可以再试一次；重来后是第 2 次（最后一次）', () => {
  for (const key of ['B', 'C']) {
    const run = startAttempts();
    assert.equal(finishAttempt(run, key, false), true, `第 1 次拿到 ${key} 且没做完：可以再来一次`);
    assert.deepEqual(attemptStatus(run), { attempt: 1, attempts: 2, left: 1, canRetry: true, completed: false, lastAttempt: false });
    assert.equal(nextAttempt(run), key, '重来时给出上一次的结果');
    assert.deepEqual(attemptStatus(run), { attempt: 2, attempts: 2, left: 0, canRetry: false, completed: false, lastAttempt: true });
    // 第 2 次做完了：机会虽然还有，但已经完成，不给"再试一次"
    assert.equal(finishAttempt(run, key, true), false, '第 2 次做完了：不再重来');
    assert.equal(attemptStatus(run).canRetry, false);
    assert.equal(attemptStatus(run).completed, true);
  }
});

test('第 2 次还是没完成：机会用完，不能再重来', () => {
  const run = startAttempts();
  finishAttempt(run, 'C', false);
  nextAttempt(run);
  assert.equal(finishAttempt(run, 'C', false), false, '机会用完');
  assert.deepEqual(attemptStatus(run), { attempt: 2, attempts: 2, left: 0, canRetry: false, completed: false, lastAttempt: true });
  assert.equal(canRetry(run), false);
  assert.equal(nextAttempt(run), null, '机会用完，重来被拒绝');
  assert.equal(run.attempt, 2, '次数不会超过 2');
});

test('没有机会记录时（调试接口直接结算）读数不抛错，也不能重来', () => {
  assert.equal(finishAttempt(null, 'A', true), false);
  assert.equal(canRetry(null), false);
  assert.equal(nextAttempt(null), null);
  assert.deepEqual(attemptStatus(null), { attempt: 1, attempts: 2, left: 0, canRetry: false, completed: false, lastAttempt: true });
});
