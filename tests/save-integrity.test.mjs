import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { writeSave, readSave, archiveSave, SAVE_KEY } from '../src/game/save.js';

test('损坏的经营状态不能覆盖当前进度、上日备份或手动档', () => {
  const slots = new Map();
  const storage = { getItem: k => slots.get(k), setItem: (k,v) => slots.set(k,v) };
  const s = createState(42);
  assert.ok(writeSave(s, storage).ok);
  s.day++;
  assert.ok(writeSave(s, storage).ok);
  assert.ok(archiveSave(1, s, storage));
  const before = new Map(slots);
  s.day++;
  for (const damage of [
    x => delete x.cash, x => x.cash = NaN, x => delete x.milestones.M4,
    x => x.events.queue = null, x => delete x.metrics.quality, x => x.weather.today = {},
  ]) {
    const broken = structuredClone(s);
    damage(broken);
    assert.equal(writeSave(broken, storage).code, 'corrupt');
    assert.equal(archiveSave(1, broken, storage), false);
    assert.deepEqual(slots, before);
    slots.set(SAVE_KEY, JSON.stringify(broken));
    assert.equal(readSave(storage).reason, 'corrupt');
    assert.ok(readSave(storage, 'backup').ok);
    slots.set(SAVE_KEY, before.get(SAVE_KEY));
  }
});
