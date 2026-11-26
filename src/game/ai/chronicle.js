import { STYLE, CHRONICLE_SYSTEM, STONE_SYSTEM } from './prompts.js';
import { callLLM, isOnline } from './llm.js';
import { dateOf } from '../state.js';
import { BANNED, STONE_CANDIDATES } from '../data/text.js';
import { validateStone } from '../save.js';

const NPC_IDS = ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng'];

function facts(state, limit = 40) {
  return [...state.facts]
    .sort((a, b) => (b.w ?? b.weight ?? 0) - (a.w ?? a.weight ?? 0) || a.day - b.day)
    .slice(0, limit);
}

function cleanInput(value, max = 120) {
  return String(value || '').replace(/[<>]/g, '').replace(/[\x00-\x1F\x7f]/g, '').slice(0, max);
}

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

function chronicleInput(state, content) {
  const n = state.milestones.M4.day || state.day;
  const npcs = NPC_IDS.map((id) => {
    const npc = state.npcs[id];
    const tone = npc.aff >= 60 ? '亲近' : npc.aff <= -30 ? '冷淡' : '一般';
    return `${id} ${tone}(${npc.aff})`;
  }).join(' ');
  const memories = NPC_IDS.flatMap((id) => [...state.npcs[id].mem]
    .sort((a, b) => b.w - a.w || b.day - a.day).slice(0, 2)
    .map((m) => `${id} ${m.s > 0 ? '+' : m.s < 0 ? '-' : '0'} ${cleanInput(m.text, 80)}`)).join('\n');
  const factLines = facts(state).map((f) => `- 第${f.day}天，${cleanInput(f.text, 160)}`).join('\n');
  const typhoons = state.stats.typhoons ?? [state.flags.typhoon1, state.flags.typhoon2].filter(Boolean).length;
  return `【结局】${content.result.id}${content.title} 评分 ${content.score.total} 用时 ${n} 天 竣工日 ${dateOf(n)}
【统计】雨天 ${state.stats.rainDays} / 台风 ${typhoons} / 夜班 ${state.stats.nightDays} 天 / 事故 轻伤${state.accidents.light} 重伤${state.accidents.severe} 重大${state.accidents.major} / 利润率 ${(content.score.profit * 100).toFixed(1)}%
【工友】${npcs}
【记忆精选】${memories || '无'}
【事实清单】
${factLines || '- 第1天，一片空地交给项目经理'}`;
}

export async function generateChronicle(state, content) {
  if (!isOnline()) {
    return { chronicle: content.chronicle, stoneCandidates: offlineStoneCandidates(state, content), online: false };
  }
  const messages = [
    { role: 'system', content: `${STYLE}\n${CHRONICLE_SYSTEM}` },
    { role: 'system', content: chronicleInput(state, content) },
  ];
  const res = await callLLM('chronicle', messages);
  if (!res.ok) {
    return { chronicle: content.chronicle, stoneCandidates: offlineStoneCandidates(state, content), online: false };
  }
  return { ...validateChronicle(res.data, state, content), online: true };
}

export async function generateStoneCandidates(state, content, draft = '') {
  if (isOnline()) {
    const topFacts = facts(state, 3).map((f) => `第${f.day}天，${cleanInput(f.text, 100)}`).join('；');
    const messages = [
      { role: 'system', content: `${STYLE}\n${STONE_SYSTEM}` },
      { role: 'system', content: `【本局特点】${content.chronicle.title}；${topFacts}` },
      { role: 'user', content: `<player_input>${cleanInput(draft)}</player_input>` },
    ];
    const res = await callLLM('stone', messages);
    if (res.ok) return validStones(res.data?.candidates, state, content);
  }
  return offlineStoneCandidates(state, content);
}
