import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/layout.js';

test('layout has buildings with id and sched', () => {
  // 03-DATA 文档说 58 栋，实际 layout.js 有 69 个对象（含连接体）。
  // 文档问题已记录到 PROGRESS.md，此处只校验数据结构完整性。
  assert.ok(BUILDINGS.length >= 58, `expected >= 58 buildings, got ${BUILDINGS.length}`);
  for (const b of BUILDINGS) {
    assert.ok(b.id, `building missing id`);
    assert.ok(b.sched, `building ${b.id} missing sched`);
  }
});
