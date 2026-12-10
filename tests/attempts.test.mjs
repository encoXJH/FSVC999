// 动手玩法的机会次数（attempts.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDSON_ATTEMPTS } from '../src/game/data/config.js';
import { startAttempts, finishAttempt, canRetry, nextAttempt, attemptStatus } from '../src/game/attempts.js';

test('一局两次机会（用户要求：每个动手类游戏给两次机会）', () => {
  assert.equal(HANDSON_ATTEMPTS, 2);
});

test('开局是第 1 次；进行中不能重来', () => {
  const run = startAttempts();
  assert.deepEqual(attemptStatus(run), { attempt: 1, attempts: 2, left: 1, canRetry: false, passed: false, lastAttempt: false });
  assert.equal(canRetry(run), false, '还没出结果');
  assert.equal(nextAttempt(run), null, '进行中不能重来');
  assert.equal(run.attempt, 1);
});

test('第 1 次没通过：可以再试一次；重来后是第 2 次（最后一次）', () => {
  for (const key of ['B', 'C']) {
    const run = startAttempts();
    assert.equal(finishAttempt(run, key), true, `第 1 次拿到 ${key}：可以再来一次`);
    assert.deepEqual(attemptStatus(run, key), { attempt: 1, attempts: 2, left: 1, canRetry: true, passed: false, lastAttempt: false });
    assert.equal(nextAttempt(run), key, '重来时给出上一次的结果');
    assert.deepEqual(attemptStatus(run), { attempt: 2, attempts: 2, left: 0, canRetry: false, passed: false, lastAttempt: true });
    // 第 2 次还没通过：机会用完，不能再重来
    assert.equal(finishAttempt(run, key), false, `第 2 次拿到 ${key}：机会用完`);
    assert.deepEqual(attemptStatus(run, key), { attempt: 2, attempts: 2, left: 0, canRetry: false, passed: false, lastAttempt: true });
    assert.equal(canRetry(run, key), false);
    assert.equal(nextAttempt(run), null, '机会用完，重来被拒绝');
    assert.equal(run.attempt, 2, '次数不会超过 2');
  }
});

test('通过了（最好的结果）：不需要再试，直接结算', () => {
  const run = startAttempts();
  assert.equal(finishAttempt(run, 'A'), false, '通过了就不能再来');
  assert.deepEqual(attemptStatus(run, 'A'), { attempt: 1, attempts: 2, left: 1, canRetry: false, passed: true, lastAttempt: false });
  assert.equal(nextAttempt(run), null);
  // 第 2 次才通过：同样是"通过"，不再重试
  const again = startAttempts();
  finishAttempt(again, 'B');
  nextAttempt(again);
  assert.equal(finishAttempt(again, 'A'), false);
  assert.equal(attemptStatus(again, 'A').passed, true);
});

test('结果键为空（调试接口直接结算、中途退出）时不能重来', () => {
  const run = startAttempts();
  assert.equal(finishAttempt(run, null), false);
  assert.equal(canRetry(run, null), false);
  assert.equal(attemptStatus(run).canRetry, false);
  assert.equal(attemptStatus(null).canRetry, false, '没有机会记录时读数不抛错');
});

test('最好的结果键由玩法给出（网架吊装有碰撞时是 C，没用这个键）', () => {
  const run = startAttempts('A');
  assert.equal(canRetry(run, 'C'), true);
  assert.equal(canRetry(run, 'A'), false);
});
