import { BANNED } from './data/text.js';
import { computeScore, ending, grade } from './scoring.js';
import { PACKAGES } from './data/packages.js';

export const SAVE_KEY = 'campus999.save.v1';
export const SETTINGS_KEY = 'campus999.settings';
export const STONES_KEY = 'campus999.stones';
export const JUDGE_BOARD_KEY = 'campus999.judgeBoard.v2';
export const SAVE_VERSION = 1;
export const DEFAULT_SETTINGS = Object.freeze({
  difficulty: 'standard', quality: 'mid', master: 1, music: 0.7, sfx: 0.8, voice: 0.8,
  speech: false, skipTutorial: false,
});

export function validateStone(value) {
  const text = String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\x00-\x1F\x7f]/g, '')
    .trim();
  if (!text) return { ok: false, code: 'empty' };
  if ([...text].length > 12) return { ok: false, code: 'length' };
  if (BANNED.some((word) => text.includes(word))) return { ok: false, code: 'banned' };
  return { ok: true, text };
}

export function readStones(storage = globalThis.localStorage) {
  if (!storage) return [];
  try {
    const data = JSON.parse(storage.getItem(STONES_KEY) || '[]');
    return Array.isArray(data) ? data.filter((s) => s && typeof s.text === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

// 评委章节的本机排行榜（T24）：只记总分、星级和结算日，不记任何个人信息。
export function readJudgeBoard(storage = globalThis.localStorage) {
  if (!storage) return [];
  try {
    const data = JSON.parse(storage.getItem(JUDGE_BOARD_KEY) || '[]');
    return Array.isArray(data) ? data.filter((row) => row && Number.isFinite(row.total) && Number.isFinite(row.day)).slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function writeJudgeBoard(board, storage = globalThis.localStorage) {
  if (!storage) return { ok: false, code: 'storage' };
  try {
    storage.setItem(JUDGE_BOARD_KEY, JSON.stringify((board || []).slice(0, 5)));
    return { ok: true };
  } catch {
    return { ok: false, code: 'storage' };
  }
}

export function saveStone(state, value, { storage = globalThis.localStorage, date, content } = {}) {
  const valid = validateStone(value);
  if (!valid.ok) return valid;
  if (!storage) return { ok: false, code: 'storage' };
  const entry = {
    text: valid.text,
    days: state.milestones.M4.day || state.day,
    grade: content?.grade || grade(computeScore(state).total),
    ending: content?.result.id || ending(state).id,
    date: date || new Date().toISOString().slice(0, 10),
  };
  try {
    const stones = [entry, ...readStones(storage).filter((s) => s.text !== entry.text)].slice(0, 12);
    storage.setItem(STONES_KEY, JSON.stringify(stones));
    return { ok: true, entry, stones };
  } catch {
    return { ok: false, code: 'storage' };
  }
}

export function serializeState(state) {
  return JSON.stringify(state);
}

export function deserializeState(text) {
  const state = JSON.parse(text);
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('corrupt');
  if (state.version !== SAVE_VERSION) throw new Error('version');
  const objects = ['packages', 'metrics', 'rng', 'weather', 'crews', 'cranes', 'policies', 'emergency', 'milestones', 'npcs', 'flags', 'events', 'accidents', 'stats', 'acc', 'spent'];
  if (!Number.isFinite(state.day) || objects.some((key) => !state[key] || typeof state[key] !== 'object' || Array.isArray(state[key]))) throw new Error('corrupt');
  if (!Number.isFinite(state.rng.s) || !state.weather.today || typeof state.weather.today !== 'object') throw new Error('corrupt');
  if (!Array.isArray(state.mods) || !Array.isArray(state.facts)) throw new Error('corrupt');
  for (const id of Object.keys(PACKAGES)) {
    const pkg = state.packages[id];
    if (!pkg || !Number.isFinite(pkg.phaseIdx) || !Number.isFinite(pkg.prog) || !Number.isFinite(pkg.wuDone)) throw new Error('corrupt');
  }
  for (const id of ['earth', 'structure', 'finish']) {
    if (!state.crews[id] || !Number.isFinite(state.crews[id].n) || !Array.isArray(state.crews[id].incoming)) throw new Error('corrupt');
  }
  if (!Number.isFinite(state.cranes.n) || !Array.isArray(state.cranes.incoming)) throw new Error('corrupt');
  // 旧档里的联网标记和未生成的请求不影响本地事件队列。
  delete state.aiOnline;
  delete state.pendingAiEvent;
  delete state.lastAiGeneration;
  return state;
}

export function writeSave(state, storage = globalThis.localStorage) {
  if (!storage) return { ok: false, code: 'storage' };
  try {
    storage.setItem(SAVE_KEY, serializeState(state));
    return { ok: true };
  } catch {
    return { ok: false, code: 'storage' };
  }
}

export function readSave(storage = globalThis.localStorage) {
  if (!storage) return { ok: false, reason: 'none' };
  let text;
  try { text = storage.getItem(SAVE_KEY); } catch { return { ok: false, reason: 'storage' }; }
  if (!text) return { ok: false, reason: 'none' };
  try {
    return { ok: true, state: deserializeState(text) };
  } catch (error) {
    return { ok: false, reason: error.message === 'version' ? 'version' : 'corrupt' };
  }
}

export function clearSave(storage = globalThis.localStorage) {
  try { storage?.removeItem(SAVE_KEY); return { ok: true }; } catch { return { ok: false }; }
}

export function clearSaveIfUnchanged(snapshot, storage = globalThis.localStorage) {
  try {
    if (storage?.getItem(SAVE_KEY) !== snapshot) return { ok: true, cleared: false };
    storage.removeItem(SAVE_KEY);
    return { ok: true, cleared: true };
  } catch { return { ok: false, code: 'storage' }; }
}

export function loadSettings(storage = globalThis.localStorage) {
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(SETTINGS_KEY) || '{}'); } catch { /* 损坏设置回默认值 */ }
  const settings = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, value]) => [key, saved?.[key] ?? value]));
  if (!['experience', 'standard', 'challenge'].includes(settings.difficulty)) settings.difficulty = DEFAULT_SETTINGS.difficulty;
  if (!['high', 'mid', 'low'].includes(settings.quality)) settings.quality = DEFAULT_SETTINGS.quality;
  for (const key of ['master', 'music', 'sfx', 'voice']) {
    settings[key] = Number.isFinite(settings[key]) ? Math.max(0, Math.min(1, settings[key])) : DEFAULT_SETTINGS[key];
  }
  settings.speech = settings.speech === true;
  settings.skipTutorial = settings.skipTutorial === true;
  return settings;
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try { storage?.setItem(SETTINGS_KEY, JSON.stringify(settings)); return { ok: !!storage }; } catch { return { ok: false }; }
}
