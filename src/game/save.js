import { BANNED } from './data/text.js';
import { computeScore, ending, grade } from './scoring.js';

export const STONES_KEY = 'campus999.stones';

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
