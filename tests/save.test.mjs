import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { stepDay } from '../src/game/sim.js';
import { serializeState, deserializeState, writeSave, readSave, clearSave, clearSaveIfUnchanged, SAVE_KEY, loadSettings, saveSettings, SETTINGS_KEY } from '../src/game/save.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) || null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    data,
  };
}

test('state 序列化后完全相等，后续同日推进仍确定', () => {
  const state = createState(123);
  for (let i = 0; i < 20; i++) stepDay(state);
  const restored = deserializeState(serializeState(state));
  assert.deepEqual(restored, state);
  stepDay(state);
  stepDay(restored);
  assert.deepEqual(restored, state);
});

test('读档区分旧版本、损坏和正常存档', () => {
  const storage = memoryStorage();
  assert.equal(readSave(storage).reason, 'none');
  const state = createState(9);
  state.day = 200;
  assert.equal(writeSave(state, storage).ok, true);
  assert.equal(readSave(storage).state.day, 200);
  storage.setItem(SAVE_KEY, '{broken');
  assert.equal(readSave(storage).reason, 'corrupt');
  storage.setItem(SAVE_KEY, JSON.stringify({ version: 1, day: 2, packages: {}, metrics: {}, rng: {} }));
  assert.equal(readSave(storage).reason, 'corrupt');
  assert.equal(readSave({ getItem() { throw new Error('denied'); } }).reason, 'storage');
  storage.setItem(SAVE_KEY, JSON.stringify({ ...state, version: 99 }));
  assert.equal(readSave(storage).reason, 'version');
  clearSave(storage);
  assert.equal(readSave(storage).reason, 'none');
});

test('完成结局只删除本局的原始检查点，保留另一局新写入的存档', () => {
  const storage = memoryStorage();
  const state = createState(1);
  state.day = 919;
  state.milestones.M4 = { done: true, day: 919, onTime: true };
  assert.ok(writeSave(state, storage).ok);
  const checkpoint = storage.getItem(SAVE_KEY);
  assert.equal(readSave(storage).state.milestones.M4.done, true);

  assert.ok(writeSave(createState(2), storage).ok);
  assert.deepEqual(clearSaveIfUnchanged(checkpoint, storage), { ok: true, cleared: false });
  assert.equal(readSave(storage).state.seed, 2);

  storage.setItem(SAVE_KEY, checkpoint);
  assert.deepEqual(clearSaveIfUnchanged(checkpoint, storage), { ok: true, cleared: true });
  assert.equal(readSave(storage).reason, 'none');
});

test('设置立即序列化，损坏或越界值回退', () => {
  const storage = memoryStorage();
  const settings = loadSettings(storage);
  settings.quality = 'low';
  settings.master = 0.35;
  settings.voice = 0.25;
  settings.aiMode = 'offline';
  settings.skipTutorial = true;
  assert.equal(saveSettings(settings, storage).ok, true);
  assert.deepEqual(loadSettings(storage), settings);
  storage.setItem(SETTINGS_KEY, '{bad');
  assert.deepEqual(loadSettings(storage), loadSettings(memoryStorage()));
  storage.setItem(SETTINGS_KEY, JSON.stringify({ quality: 'ultra', master: 9, music: -2, aiMode: 'other' }));
  const safe = loadSettings(storage);
  assert.equal(safe.quality, 'mid');
  assert.equal(safe.master, 1);
  assert.equal(safe.music, 0);
  assert.equal(safe.voice, 0.8); // 没有语音音量字段的旧设置。
  storage.setItem(SETTINGS_KEY, JSON.stringify({ voice: -1 }));
  assert.equal(loadSettings(storage).voice, 0);
  assert.equal(safe.aiMode, 'auto');
});
