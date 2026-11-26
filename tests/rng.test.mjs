// tests/rng.test.mjs — 随机数测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, deriveSeed } from '../src/game/rng.js';

test('same seed produces same sequence', () => {
  const r1 = createRng(42);
  const r2 = createRng(42);
  for (let i = 0; i < 100; i++) {
    assert.equal(r1.next(), r2.next());
  }
});

test('state serialization restores sequence', () => {
  const r1 = createRng(123);
  for (let i = 0; i < 50; i++) r1.next();
  const saved = r1.state;
  const r2 = createRng(999);
  r2.state = saved;
  for (let i = 0; i < 50; i++) {
    assert.equal(r1.next(), r2.next());
  }
});

test('deriveSeed is deterministic and independent', () => {
  const a = deriveSeed(100, 5, 0);
  const b = deriveSeed(100, 5, 0);
  assert.equal(a, b);
  const c = deriveSeed(100, 6, 0);
  assert.notEqual(a, c);
});

test('gauss produces values near mean', () => {
  const rng = createRng(7);
  let sum = 0;
  const N = 1000;
  for (let i = 0; i < N; i++) sum += rng.gauss(10, 2);
  const mean = sum / N;
  assert.ok(Math.abs(mean - 10) < 0.3, `mean ${mean} too far from 10`);
});
