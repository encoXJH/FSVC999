import { BANNED, STONE_CANDIDATES } from '../data/text.js';
import { validateStone } from '../save.js';

const NPC_IDS = ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng'];

function allowedDays(text, state) {
  const days = new Set([1, state.milestones.M4.day || state.day, ...state.facts.map((f) => f.day)]);
  return [...String(text).matchAll(/第\s*(\d+)\s*天/g)].every((m) => days.has(Number(m[1])));
}

function safeText(value, max, state) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
    && !BANNED.some((word) => value.includes(word)) && allowedDays(value, state);
}

export function offlineStoneCandidates(state, content) {
  const keys = [];
  if (state.flags.typhoon1 === 'full' && state.flags.typhoon2 === 'full' && state.stats.typhoonDamage === 0) keys.push('typhoon_x2');
  if (state.accidents.light + state.accidents.severe + state.accidents.major === 0) keys.push('zero_accident');
  if (state.flags.xiaoyu_enrolled) keys.push('xiaoyu_enrolled');
  if (state.flags.well === 'protected' || state.flags.well === 'moved') keys.push('well');
  if (state.flags.apprentice) keys.push('apprentice');
  if (content.result.id === 'S') keys.push('S');
  if (content.result.id === 'fail') keys.push('fail');
  keys.push('general');
  return [...new Set(keys.flatMap((key) => STONE_CANDIDATES[key] || []))].slice(0, 3);
}

function validStones(values, state, content) {
  const result = [];
  for (const value of Array.isArray(values) ? values : []) {
    const valid = validateStone(value);
    if (valid.ok && !result.includes(valid.text)) result.push(valid.text);
  }
  for (const text of offlineStoneCandidates(state, content)) {
    if (result.length >= 3) break;
    if (!result.includes(text)) result.push(text);
  }
  return result.slice(0, 3);
}

export function validateChronicle(data, state, content) {
  const fallback = content.chronicle;
  if (!data || typeof data !== 'object') {
    return { chronicle: fallback, stoneCandidates: offlineStoneCandidates(state, content) };
  }
  const rawTitle = typeof data.title === 'string' ? data.title.replace(/[《》]/g, '').trim() : '';
  const title = safeText(rawTitle, 12, state) ? `《${rawTitle}》` : fallback.title;
  const preface = safeText(data.foreword, 300, state) ? data.foreword : fallback.preface;
  const poem = Array.isArray(data.poem) && data.poem.length >= 4 && data.poem.length <= 8
    && data.poem.every((line) => safeText(line, 16, state)) ? data.poem.join('\n') : fallback.poem;
  const farewells = {};
  for (const npc of NPC_IDS) {
    farewells[npc] = safeText(data.farewells?.[npc], 40, state) ? data.farewells[npc] : fallback.farewells[npc];
  }
  return {
    chronicle: { title, preface, poem, farewells, template: false },
    stoneCandidates: validStones(data.stone, state, content),
  };
}

export async function generateChronicle(state, content) {
  return { chronicle: content.chronicle, stoneCandidates: offlineStoneCandidates(state, content), online: false };
}

export async function generateStoneCandidates(state, content) {
  return offlineStoneCandidates(state, content);
}
