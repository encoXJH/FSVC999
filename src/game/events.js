// src/game/events.js — 事件系统（04 §0.3）
// check(state) 每天检查触发条件，applyChoice 执行选项效果
import { EVENTS } from './data/events.js';
import { evalCond } from './cond.js';
import { applyEffects } from './effects.js';
import { NPCS } from './data/npcs.js';
import { PACKAGES as PACKAGES_FOR_EVENTS } from './data/packages.js';
import { restoreRng } from './state.js';

// 剧本事件只读；AI 自定义事件放进可写注册表
const REGISTRY = { ...EVENTS };
export function eventById(id) { return REGISTRY[id]; }

// 每天检查事件触发
export function check(state) {
  // 处理 pendingEvents（chain 链式事件）
  if (state.pendingEvents) {
    const rng = restoreRng(state);
    for (let i = state.pendingEvents.length - 1; i >= 0; i--) {
      const pe = state.pendingEvents[i];
      if (state.day >= pe.at) {
        if (rng.next() < pe.prob) {
          enqueue(state, pe.eventId);
        }
        state.pendingEvents.splice(i, 1);
      }
    }
  }

  // 检查剧本事件
  for (const [id, event] of Object.entries(REGISTRY)) {
    if (event.hidden) continue;
    if (event.once && state.events.fired[id]) continue;
    if (state.events.active) break; // 同一天最多弹 1 个

    const trigger = event.trigger;
    if (!trigger) continue;

    // 跳过非日常触发：onAccident（事故步骤触发）、dayPlus/after（chain 链式触发）、random（导演 T11 触发）
    if (trigger.onAccident || trigger.dayPlus || trigger.after || trigger.random) continue;

    // day 触发
    if (trigger.day && state.day !== trigger.day) continue;
    // dayMin 触发
    if (trigger.dayMin && state.day < trigger.dayMin) continue;
    // days 触发（多个候选日）
    if (trigger.days && !trigger.days.includes(state.day)) continue;
    // cond 触发
    if (trigger.cond && !evalCond(state, trigger.cond)) continue;

    // 冷却
    if (event.cooldown && state.events.fired[id] && state.day - state.events.fired[id] < event.cooldown) continue;

    enqueue(state, id);
  }
}

// 入队事件
export function enqueue(state, eventId) {
  const event = REGISTRY[eventId];
  if (event?.effects && !event.options) {
    const target = Object.entries(state.packages).find(([id, p]) => !p.doneDay && PACKAGES_FOR_EVENTS[id]?.phases[p.phaseIdx] === 'EX') || Object.entries(state.packages).find(([, p]) => !p.doneDay);
    const effects = event.effects.map((e) => e.replaceAll('{pkg}', target?.[0] || 'P02'));
    applyEffects(state, effects, effects);
    state.events.fired[eventId] = state.day;
    return;
  }
  if (state.events.active) {
    // 已有活跃事件，顺延到明天
    if (!state.events.queue) state.events.queue = [];
    if (!state.events.queue.includes(eventId)) state.events.queue.push(eventId);
    return;
  }
  activate(state, eventId);
}

// 激活事件
function activate(state, eventId) {
  const event = REGISTRY[eventId];
  if (!event) return;

  // 选择变体文本和选项
  let text = event.text;
  let options = event.options || [];
  if (event.branches) {
    const branch = state.milestones.M3.onTime ? event.branches.onTime : event.branches.late;
    text = branch.text;
    options = branch.options || options;
    if (branch.appendix && evalCond(state, branch.appendix.if)) text += `\n${branch.appendix.text}`;
  }
  if (event.variants) {
    for (const v of event.variants) {
      if (evalCond(state, v.if)) {
        if (v.text !== undefined) text = v.text;
        if (v.options) options = v.options;
        break;
      }
    }
    if (text === undefined && event.variants.length) {
      const fallback = event.variants[event.variants.length - 1];
      text = fallback.text;
      options = fallback.options || options;
    }
  }

  // 替换占位符
  if (typeof text !== 'string') throw new Error(`事件 ${eventId} 缺少正文变体`);
  text = text.replace(/\{player\}/g, state.playerName || '林经理');
  text = text.replace(/\{day\}/g, state.day);
  text = text.replace(/\{date\}/g, state.date || '');

  state.events.active = eventId;
  state.events.activeText = text;
  state.events.activeSpeaker = event.speaker;
  state.events.activeOptions = options;
  state.events.fired[eventId] = state.day;

  // 记录最近事件
  if (!state.events.recent) state.events.recent = [];
  state.events.recent.push({ id: eventId, title: event.title, day: state.day });
  if (state.events.recent.length > 5) state.events.recent.shift();
}

// 玩家选择选项
export function applyChoice(state, eventId, key, speechText = '') {
  const event = REGISTRY[eventId];
  if (!event) return { ok: false, error: '事件不存在' };
  const options = state.events.active === eventId && state.events.activeOptions ? state.events.activeOptions : (event.options || []);
  const option = options.find((o) => o.key === key);
  if (!option) return { ok: false, error: '选项不存在' };

  // 检查锁定条件
  if (option.lockCond && evalCond(state, option.lockCond)) {
    return { ok: false, error: option.lockHint || '条件不满足' };
  }

  // 执行效果
  applyEffects(state, option.effects, option.effects);
  if (event.speech && String(speechText).trim()) {
    const text = String(speechText).replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, event.speech.maxLen || 50);
    if (text) {
      const w = Number(event.speech.fact.match(/w(\d)/)?.[1] || 1);
      const template = event.speech.fact.replace(/\s+w\d+$/, '');
      if (!state.facts) state.facts = [];
      state.facts.push({ day: state.day, text: template.replace('{text}', text), w });
    }
  }

  // 角色回话
  const reply = option.reply;
  if (reply) {
    if (!state.events.replies) state.events.replies = [];
    state.events.replies.push({ npc: reply.npc, text: reply.text, day: state.day });
  }

  // 清除活跃事件
  state.events.active = null;
  state.events.activeText = null;
  state.events.activeSpeaker = null;
  state.events.activeOptions = null;

  // 处理队列中的下一个事件
  if (state.events.queue && state.events.queue.length > 0) {
    const next = state.events.queue.shift();
    activate(state, next);
  }

  return { ok: true, reply };
}

// 事故触发事件（E14 重伤、E14M 重大、R_COLLAPSE 坍塌）
export function fireAccidentEvent(state, level) {
  for (const [id, event] of Object.entries(REGISTRY)) {
    if (event.trigger?.onAccident !== level) continue;
    if (event.once && state.events.fired[id]) continue;
    enqueue(state, id);
    return;
  }
}

// 给 T11 的 AI 事件用
export function enqueueCustom(state, card) {
  const id = `AI-${state.day}`;
  REGISTRY[id] = {
    id,
    title: card.title,
    speaker: card.speaker,
    text: card.text,
    options: card.options.map((o, i) => ({
      key: String.fromCharCode(65 + i),
      label: o.label,
      hint: o.hint,
      tag: o.tag,
      effects: o.effects,
      reply: o.reply ? { npc: card.speaker, text: o.reply } : null,
    })),
    custom: true,
  };
  enqueue(state, id);
  return id;
}

// 获取当前活跃事件（供 UI 显示）
export function getActiveEvent(state) {
  if (!state.events.active) return null;
  const event = REGISTRY[state.events.active];
  if (!event) return null;
  return {
    id: event.id,
    title: event.title,
    speaker: event.speaker,
    text: state.events.activeText || event.text,
    art: event.art,
    custom: event.custom === true,
    speech: event.speech || null,
    options: (state.events.activeOptions || event.options || []).map((o) => ({
      key: o.key,
      label: o.label,
      hint: o.hint,
      tag: o.tag,
      locked: o.lockCond ? evalCond(state, o.lockCond) : false,
      lockHint: o.lockHint,
    })),
  };
}
