// src/game/npc.js — 好感、口述解锁与工友闲话
import { CHATTER } from './data/text.js';
import { NPCS } from './data/npcs.js';
import { PACKAGES } from './data/packages.js';
import { restoreRng } from './state.js';
import { allocate } from './alloc.js';

const ORAL_THRESHOLDS = [20, 50, 80];

// 事件好感不封顶；对话好感同一天累计最多 ±5
export function changeAffinity(state, npc, delta, { talk = false } = {}) {
  const n = state.npcs[npc];
  if (talk) {
    if (n.affDeltaDay !== state.day) { n.affDeltaDay = state.day; n.affDelta = 0; }
    const oldDelta = n.affDelta || 0;
    const nextDelta = Math.max(-5, Math.min(5, oldDelta + delta));
    delta = nextDelta - oldDelta;
    n.affDelta = nextDelta;
  }
  const before = n.aff;
  n.aff = Math.max(-100, Math.min(100, before + delta));
  checkOralUnlocks(state, npc, before);
  return n.aff - before;
}

function checkOralUnlocks(state, npc, before) {
  const n = state.npcs[npc];
  let count = 0;
  for (const t of ORAL_THRESHOLDS) if (n.aff >= t) count++;
  if (count > (n.unlocked || 0)) {
    n.unlocked = count;
    if (!state.npcUnlocks) state.npcUnlocks = [];
    state.npcUnlocks.push({ npc, count, text: `${NPCS[npc].call}的口述 ${['①', '②', '③'][count - 1]} 已解锁` });
  }
}

// 每天最多一句；符合条件时 30% 概率；同一句冷却 60 天
export function npcLine(state) {
  if (!state.npcChatter) state.npcChatter = { lastDay: 0, cooldowns: {}, craneIdleDays: 0, excellentDays: 0, pkgPhase: {} };
  const c = state.npcChatter;
  if (state.day - c.lastDay < 6) { updateWatch(state); return null; }
  const eligible = CHATTER.filter((line) => matches(state, line.cond) && state.day - (c.cooldowns[line.cond] || -999) >= 60);
  if (eligible.length === 0) { updateWatch(state); return null; }
  const rng = restoreRng(state);
  if (!rng.chance(0.3)) { state.rng = rng.state; updateWatch(state); return null; }
  const line = rng.pick(eligible);
  const text = line.text.replace('{pkg}', findPkgName(state, line.cond) || '工程');
  state.rng = rng.state;
  c.lastDay = state.day;
  c.cooldowns[line.cond] = state.day;
  updateWatch(state);
  return { speaker: line.speaker, text };
}

function matches(state, cond) {
  const m = state.metrics;
  const w = state.weather.today.type;
  const rain = ['light_rain', 'heavy_rain', 'storm', 'typhoon'].includes(w);
  switch (cond) {
    case 'rain_continue': return rain && state.policies.rain === 'continue';
    case 'crane_short': {
      const assignments = allocate(state);
      return Object.entries(state.packages).some(([id, p]) => {
        const phase = PACKAGES[id].phases[p.phaseIdx];
        return !p.doneDay && ['ST', 'TR'].includes(phase) && (PACKAGES[id].craneNeed || 0) > (assignments[id]?.cranes || 0);
      });
    }
    case 'crane_idle': return state.npcChatter.craneIdleDays >= 5;
    case 'morale_low': return m.morale < 40;
    case 'morale_high': return m.morale > 85;
    case 'cash_negative': return state.cash < 0;
    case 'cash_very_negative': return state.cash < -10000;
    case 'safety_low': return m.safety < 50;
    case 'fd_done': return phaseJustDone(state, 'FD');
    case 'st_done': return phaseJustDone(state, 'ST');
    case 'pkg_done': return Object.entries(state.packages).some(([id, p]) => p.doneDay === state.day);
    case 'night_view': return state.policies.shift === 'night';
    case 'heat': return w === 'heat';
    case 'humid': return w === 'humid';
    case 'day_365': return state.day === 365;
    case 'day_600': return state.day >= 595 && state.day <= 605;
    case 'spring_back': return state.day === 351 || state.day === 706;
    case 'quality_high': return m.quality >= 90;
    case 'chen_sunny': return state.npcs.chen.aff >= 60 && w === 'sunny';
    case 'excellent_30d': return state.npcChatter.excellentDays >= 30;
    default: return false;
  }
}

function phaseJustDone(state, phase) {
  return Object.entries(state.packages).some(([id, p]) => {
    const prev = state.npcChatter.pkgPhase[id] ?? 0;
    const phases = PACKAGES[id].phases;
    return phases[prev] === phase && p.phaseIdx > prev;
  });
}

function updateWatch(state) {
  const c = state.npcChatter;
  const assignments = allocate(state);
  const craneUsed = Object.values(assignments).reduce((sum, a) => sum + (a.cranes || 0), 0);
  c.craneIdleDays = state.cranes.n - craneUsed >= 3 ? c.craneIdleDays + 1 : 0;
  c.excellentDays = state.policies.quality === 'excellent' ? c.excellentDays + 1 : 0;
  for (const [id, p] of Object.entries(state.packages)) c.pkgPhase[id] = p.phaseIdx;
}

// 闲话里的 {pkg}：必须是"刚刚完成这件事的那个包"，不能是任何一个进度前进的包。
// 例如 P02 刚进外装、P06 刚出正负零时，说"出正负零"要提 P06，不是排在前面的 P02。
const PHASE_OF_COND = { fd_done: 'FD', st_done: 'ST' };
export function findPkgName(state, cond) {
  const phase = PHASE_OF_COND[cond];
  const entry = Object.entries(state.packages).find(([id, p]) => {
    if (cond === 'pkg_done') return p.doneDay === state.day;
    const prev = state.npcChatter.pkgPhase[id] ?? 0;
    if (!phase) return p.phaseIdx > prev;
    return PACKAGES[id].phases[prev] === phase && p.phaseIdx > prev;
  });
  return entry ? PACKAGES[entry[0]].name : null;
}
