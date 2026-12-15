// src/game/npc.js — 好感、口述解锁与工友闲话
import { fieldLines, variation } from './data/voices.js';
import { CHATTER, ORAL_UNLOCK_TEXT } from './data/text.js';
import { NPCS } from './data/npcs.js';
import { PACKAGES } from './data/packages.js';
import { CHATTER_RULES } from './data/config.js';
import { BUILDING_PACKAGES, craneIdle, craneShortage, toppedCount, totalProgress } from './site-status.js';

const ORAL_THRESHOLDS = [20, 50, 80];
const RAIN = new Set(['light_rain', 'heavy_rain', 'storm', 'typhoon']);
const BEHIND_SLOW = 20;   // 落后这么多天，第 600 天那句就说"比计划慢了些"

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

// 一条解锁记录对应的提示语，例如"老陈的口述 ② 已解锁"
export function oralUnlockText({ npc, count }) {
  return ORAL_UNLOCK_TEXT.one.replace('{name}', NPCS[npc].call).replace('{no}', ORAL_UNLOCK_TEXT.marks[count - 1]);
}

// 这一帧解锁了 n 段：一条就照实写，多条合并成一句（右下角不叠一摞）
export function oralUnlockNotice(texts) {
  return texts.length > 1 ? ORAL_UNLOCK_TEXT.merged.replace('{n}', texts.length) : texts[0];
}

function checkOralUnlocks(state, npc, before) {
  const n = state.npcs[npc];
  let count = 0;
  for (const t of ORAL_THRESHOLDS) if (n.aff >= t) count++;
  if (count > (n.unlocked || 0)) {
    n.unlocked = count;
    if (!state.npcUnlocks) state.npcUnlocks = [];
    state.npcUnlocks.push({ npc, count });   // 只记事实；给玩家看的句子由 oralUnlockText 拼
  }
}

// 闲话：工地上真出了事才说一句，说的是此刻的事（带楼名和数字）。
// 不用随机数，轮着说：先说今天发生的事（过了今天就没了），再挑最久没说的那句。
// 这样既不消耗 state.rng（闲话改多改少都不影响工期和资金），频率也完全由 CHATTER_RULES 决定。
export function npcLine(state) {
  if (!state.npcChatter) state.npcChatter = { lastDay: 0, cooldowns: {}, craneIdleDays: 0, pkgPhase: {} };
  const c = state.npcChatter;
  const since = state.day - c.lastDay;
  const saidAt = (line) => c.cooldowns[line.key || line.cond] ?? -999;
  // 状态话：两句之间至少隔 gapDays，同一句冷却 cooldownDays（个别句子在数据里另写）。
  // 今天发生的事：只受 momentGapDays 限制——封顶是每栋楼各自发生的事，不该被冷却吞掉；
  // 同一件事的两种说法（共用 key）要保证只说一次，在数据里写明冷却。
  const eligible = CHATTER.filter((line) => since >= (line.moment ? CHATTER_RULES.momentGapDays : CHATTER_RULES.gapDays)
    && (line.cond !== 'quality_high' || saidAt(line)<0)
    && matches(state, line.cond)
    && state.day - saidAt(line) >= (line.cooldown ?? (line.moment ? CHATTER_RULES.momentGapDays : CHATTER_RULES.cooldownDays)));
  const line = pickLine(eligible, saidAt);
  // 数字要在记账之前取：记账把各楼的阶段写成"现在"，"刚封顶的是哪栋"就查不到了
  const v = line ? values(state, line.cond) : null;
  updateWatch(state);
  if (!line) return null;
  c.lastDay = state.day;
  c.cooldowns[line.key || line.cond] = state.day;
  const text=variation(c,line.cond,line.text,fieldLines[line.cond]);
  return { speaker: line.speaker, text: text.replace(/\{(\w+)\}/g, (_, key) => v[key] ?? '') };
}

// 今天发生的事优先；其余挑最久没说的（都没说过时按数据里的顺序）
function pickLine(eligible, saidAt) {
  let best = null;
  for (const line of eligible) {
    if (!best || (line.moment && !best.moment) || (line.moment === best.moment && saidAt(line) < saidAt(best))) best = line;
  }
  return best;
}

function matches(state, cond) {
  const m = state.metrics;
  const behind = state.director?.behind || 0;
  switch (cond) {
    case 'rain_continue': return RAIN.has(state.weather.today.type) && state.policies.rain === 'continue';
    case 'crane_short': return craneShortage(state).total > 0;
    case 'crane_idle': return state.npcChatter.craneIdleDays >= 5 && craneIdle(state) >= 3;
    case 'morale_low': return m.morale < 40;
    case 'safety_low': return m.safety < 50;
    case 'st_done': return !!justTopped(state);
    case 'quality_high': return m.quality >= 90;
    case 'day_365': return state.day === 365 && toppedCount(state) < BUILDING_PACKAGES.length;
    case 'day_365_all': return state.day === 365 && toppedCount(state) >= BUILDING_PACKAGES.length;
    case 'day_600_ok': return state.day >= 595 && state.day <= 605 && behind < BEHIND_SLOW;
    case 'day_600_slow': return state.day >= 595 && state.day <= 605 && behind >= BEHIND_SLOW;
    case 'spring_back': return state.day === 351 || state.day === 706;
    default: return false;
  }
}

// 今天刚封顶、而且主体工程量够大的楼（只有这些楼封顶时才喊一声）
function justTopped(state) {
  return Object.entries(state.packages).find(([id, p]) => {
    const prev = state.npcChatter.pkgPhase[id] ?? 0;
    const last = PACKAGES[id].phases.includes('TR') ? 'TR' : 'ST';
    return PACKAGES[id].phases[prev] === last && p.phaseIdx > prev && PACKAGES[id].wu.ST >= CHATTER_RULES.toppingMinWu;
  });
}

// 闲话里的数字：都取此刻的值（口径在 site-status.js）
function values(state, cond) {
  const short = craneShortage(state);
  const topped = toppedCount(state);
  const pkgId = cond === 'crane_short' ? short.first : cond === 'st_done' ? justTopped(state)?.[0] : null;
  return {
    pkg: pkgId ? PACKAGES[pkgId].name : '工程',
    n: cond === 'crane_short' ? short.lack : craneIdle(state),
    morale: Math.round(state.metrics.morale),
    safety: Math.round(state.metrics.safety),
    topped,
    left: BUILDING_PACKAGES.length - topped,
    pct: totalProgress(state),
  };
}

function updateWatch(state) {
  const c = state.npcChatter;
  c.craneIdleDays = craneIdle(state) >= 3 ? (c.craneIdleDays || 0) + 1 : 0;
  for (const [id, p] of Object.entries(state.packages)) c.pkgPhase[id] = p.phaseIdx;
}

