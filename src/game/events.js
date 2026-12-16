// src/game/events.js — 事件系统（04 §0.3）
// check(state) 每天检查触发条件，applyChoice 执行选项效果
import { EVENTS } from './data/events.js';
import { MANAGER_DECISIONS, MANAGER_DECISION_TEXT } from './data/manager-decisions.js';
import { isManagerDecision } from './manager-decision.js';
import { evalCond } from './cond.js';
import { applyEffects, phaseWu } from './effects.js';
import { PACKAGES as PACKAGES_FOR_EVENTS } from './data/packages.js';
import { WEATHER } from './data/climate.js';
import { restoreRng, monthOf } from './state.js';
import { QUIZ_EVENTS, recordQuiz } from './term-cards.js';
import { taskFor, judgeWiring, wiringLabel } from './term-tasks.js';
import { TERM_TASK_TEXT as TASK_TEXT } from './data/term-tasks.js';
import { settleRemedy } from './acceptance.js';

// 剧本事件只读；AI 自定义事件同时写入 state，避免读档后注册表丢失
// 节气卡和寻迹线索（10-JIEQI）也是事件，走同一套触发、排队和结算
const REGISTRY = { ...EVENTS, ...QUIZ_EVENTS };
export function eventById(id) { return REGISTRY[id]; }

function ensureEventState(state) {
  if (!state.events) state.events = {};
  const events = state.events;
  events.queue ||= [];
  events.queueContexts ||= {};
  events.fired ||= {};
  events.fireCounts ||= {};
  events.lastChoices ||= {};
  events.customEvents ||= {};
  events.lastDay ??= 0;
  events.rainStreak ??= 0;
  events.weatherDay ??= 0;
  for (const [id, definition] of Object.entries(events.customEvents)) {
    if (definition?.custom) REGISTRY[id] = definition;
  }
  return events;
}

function definitionFor(state, id) {
  return state.events?.customEvents?.[id] || REGISTRY[id];
}

function variantContext(state, eventId) {
  const events = ensureEventState(state);
  const fired = { ...events.fireCounts };
  if (fired[eventId] === undefined && events.fired[eventId] !== undefined) fired[eventId] = 1;
  return {
    fired,
    lastChoice: events.lastChoices[eventId] ?? state.flags?.[`${eventId}_choice`],
    meals: state.policies?.meals,
    shift: state.policies?.shift,
  };
}

function condition(state, cond, eventId) {
  return !cond || evalCond(state, cond, variantContext(state, eventId));
}

function effectKind(effect) {
  return String(effect).trim().split(/\s+/)[0];
}

// 变体中的同类效果替换原值，其余基础效果保留（如 E08 只改变 morale）
function mergeEffects(base = [], overrides = []) {
  const merged = [...base];
  for (const effect of overrides) {
    const index = merged.findIndex((item) => effectKind(item) === effectKind(effect));
    if (index >= 0) merged[index] = effect;
    else merged.push(effect);
  }
  return merged;
}

function cloneReply(reply) {
  return reply ? { ...reply } : reply;
}

function resolveOption(state, eventId, option, derived) {
  let resolved = {
    ...option,
    effects: [...(option.effects || [])],
    reply: cloneReply(option.reply),
  };
  const variant = option.variants?.find((item) => evalCond(state, item.if, derived));
  if (variant) {
    resolved = { ...resolved, ...variant };
    resolved.effects = variant.effects
      ? mergeEffects(option.effects || [], variant.effects)
      : [...(option.effects || [])];
    resolved.reply = Object.hasOwn(variant, 'reply') ? cloneReply(variant.reply) : cloneReply(option.reply);
  }
  delete resolved.variants;
  delete resolved.if;
  return resolved;
}

function resolveDefinition(state, event) {
  const derived = variantContext(state, event.id);
  let resolved = {
    text: event.text,
    options: event.options || [],
    effects: [...(event.effects || [])],
    reply: cloneReply(event.reply),
    modifyA: null,
  };

  if (event.branches) {
    const branch = state.milestones.M3.onTime ? event.branches.onTime : event.branches.late;
    resolved.text = branch.text;
    resolved.options = branch.options || resolved.options;
    if (branch.appendix && evalCond(state, branch.appendix.if, derived)) {
      resolved.text += `\n${branch.appendix.text}`;
    }
  }

  let variant = event.variants?.find((item) => evalCond(state, item.if, derived));
  if (!variant && resolved.text === undefined && event.variants?.length) {
    variant = event.variants[event.variants.length - 1];
  }
  if (variant) {
    if (variant.text !== undefined) resolved.text = variant.text;
    if (variant.options !== undefined) resolved.options = variant.options;
    if (variant.effects !== undefined) resolved.effects = mergeEffects(resolved.effects, variant.effects);
    if (Object.hasOwn(variant, 'reply')) resolved.reply = cloneReply(variant.reply);
    if (variant.modifyA) resolved.modifyA = { ...variant.modifyA };
  }

  resolved.options = resolved.options.map((option) => resolveOption(state, event.id, option, derived));
  if (resolved.modifyA) {
    const index = resolved.options.findIndex((option) => option.key === 'A');
    if (index >= 0) {
      const changes = Object.entries(resolved.modifyA).map(([key, value]) => `${key} ${value}`);
      const baseEffects = Object.hasOwn(resolved.modifyA, 'cash')
        ? resolved.options[index].effects.map((effect) => effect === 'emergency typhoon_prep' ? 'emergency typhoon_prep free' : effect)
        : resolved.options[index].effects;
      resolved.options[index] = {
        ...resolved.options[index],
        ...(event.id === 'E03' && resolved.modifyA.cash != null
          ? {hint:resolved.options[index].hint.replace(/^\d+/,String(Math.abs(resolved.modifyA.cash)))} : {}),
        effects: mergeEffects(baseEffects, changes),
      };
    }
  }
  return resolved;
}

function phaseRatio(state, id, phase) {
  const pkg = state.packages[id];
  const def = PACKAGES_FOR_EVENTS[id];
  if (!pkg || !def || def.phases[pkg.phaseIdx] !== phase) return 0;
  return pkg.prog / (phaseWu(state, id, phase) || 1);
}

function selectPackage(state, event, context = {}) {
  if (context.pkg && state.packages[context.pkg]) return context.pkg;
  const triggerPkg = event.trigger?.cond?.match(/pkg\.(P\d+)\./)?.[1];
  if (triggerPkg && condition(state, event.trigger.cond, event.id)) return triggerPkg;

  const serialized = JSON.stringify(event);
  if (!serialized.includes('{pkg}') && !event.trigger?.fallback) return null;

  if (event.trigger?.fallback?.includes('anyPkg.EX')) {
    const fallbackPkg = Object.keys(state.packages).find((id) => phaseRatio(state, id, 'EX') >= 0.4);
    if (fallbackPkg) return fallbackPkg;
  }

  const entries = Object.entries(state.packages).filter(([, pkg]) => !pkg.doneDay);
  const wantsEarthwork = /anyPkg\.(EX|FD)/.test(event.trigger?.cond || '');
  const candidates = wantsEarthwork
    ? entries.filter(([id, pkg]) => ['EX', 'FD'].includes(PACKAGES_FOR_EVENTS[id]?.phases[pkg.phaseIdx]))
    : entries;
  const active = candidates.find(([, pkg]) => pkg.startDay || pkg.prog > 0);
  return (active || candidates[0] || entries[0])?.[0] || 'P02';
}

function interpolate(state, value, pkgId) {
  const pkgName = PACKAGES_FOR_EVENTS[pkgId]?.name || pkgId || '';
  return String(value ?? '')
    .replace(/\{player\}/g, state.playerName || '林经理')
    .replace(/\{day\}/g, state.day)
    .replace(/\{date\}/g, state.date || '')
    .replace(/\{owed\/2\}/g, (state.wagesOwed || 0) / 2)
    .replace(/\{owed\}/g, state.wagesOwed || 0)
    .replace(/\{pkg\}/g, pkgName);
}

function prepareEffects(state, effects, pkgId) {
  return (effects || []).map((effect) => String(effect)
    .replaceAll('{owed}', String(state.wagesOwed || 0))
    .replaceAll('{day}', String(state.day))
    .replaceAll('{pkg}', pkgId || 'P02'));
}

function prepareReply(state, reply, pkgId) {
  if (!reply) return reply;
  return { ...reply, text: interpolate(state, reply.text, pkgId) };
}

function prepareOptions(state, options, pkgId) {
  return options.map((option) => ({
    ...option,
    label: interpolate(state, option.label, pkgId),
    hint: interpolate(state, option.hint, pkgId),
    lockHint: interpolate(state, option.lockHint, pkgId),
    effects: prepareEffects(state, option.effects, pkgId),
    reply: prepareReply(state, option.reply, pkgId) || null,
  }));
}

function recordReply(state, reply) {
  if (!reply) return;
  state.events.replies ||= [];
  state.events.replies.push({ npc: reply.npc, text: reply.text, day: state.day });
}

function markFired(state, event) {
  const events = ensureEventState(state);
  const previousCount = events.fireCounts[event.id] ?? (events.fired[event.id] !== undefined ? 1 : 0);
  events.fired[event.id] = state.day;
  events.fireCounts[event.id] = previousCount + 1;
  events.lastDay = state.day;
  // quiet 事件（节气卡、寻迹）不算进“近期事件”，否则会把导演的随机事件挤掉
  if (event.quiet) return;
  events.recent ||= [];
  events.recent.push({ id: event.id, title: event.title, day: state.day });
  if (events.recent.length > 5) events.recent.shift();
}

function clearActive(state) {
  const events = state.events;
  events.active = null;
  events.activeText = null;
  events.activeSpeaker = null;
  events.activeOptions = null;
  events.activeEffects = null;
  events.activeReply = null;
  events.activePkg = null;
}

function carryPackageToChains(state, before, pkgId) {
  if (!pkgId || !state.pendingEvents) return;
  for (const pending of state.pendingEvents.slice(before)) {
    if (!pending.pkg) pending.pkg = pkgId;
  }
}

// 选项的显示顺序按"事件标识 + 第几次触发"轮换（T22）。
// 目的是让"每次都点第一个"不再等于固定结果；选项键不变，按键作答的调用方不受影响。
// 顺序由这两样决定：固定、可复现，同一种子同一天的结果相同。
export function optionOrder(eventId, fireCount) {
  let sum = fireCount;
  for (const ch of eventId) sum += ch.codePointAt(0);
  return sum;
}

// 节气卡和寻迹线索的选项顺序已在 term-cards.js 里按题目标识定好（三个位置机会均等），这里不再轮换：
// 再转一次会把它转回去（两次位移用的是同一个字符和）。
function rotateOptions(options, eventId, fireCount) {
  if (options.length < 2 || isQuizEvent(eventId)) return options;
  const shift = optionOrder(eventId, fireCount) % options.length;
  return options.map((_, index) => options[(index + shift) % options.length]);
}

function isQuizEvent(eventId) {
  return eventId.startsWith('J_') || eventId.startsWith('X');
}

// 激活事件；无选项的事件立即结算，绝不留下零按钮的活跃状态
import { repeatReport } from './data/voices.js';
function activate(state, eventId, context = {}) {
  const events = ensureEventState(state);
  const event = definitionFor(state, eventId);
  if (!event) return false;

  const resolved = resolveDefinition(state, event);
  const pkgId = selectPackage(state, event, context);
  const text = interpolate(state, resolved.text, pkgId);
  const fireCount = events.fireCounts[eventId] ?? (events.fired[eventId] !== undefined ? 1 : 0);
  const options = rotateOptions(prepareOptions(state, resolved.options, pkgId), eventId, fireCount);
  if(eventId==='E08' && fireCount>0){
    const answers={A:'今年这张红纸上，全写的是回家。灶台也能歇十五天了。',B:'我把值班表贴到食堂去。先回家的，记得回来接下一班。',C:'我去数数留守的人。年夜饭那桌，谁也别落下。'};
    for(const o of options) if(o.reply && answers[o.key]) o.reply={...o.reply,text:answers[o.key]};
  }
  if(eventId==='E12' && fireCount>0){
    const answers=fireCount%2 ? {A:'这次抽哪里，由监理定。',B:'只看一段，哪能代表整栋楼？',C:'图纸我带着，咱们边走边对。'}
      : {A:'检验记录就在这儿，按现场实际来。',B:'经理，样板段可替不了其他工作面。',C:'我跟着走一遍，有疑问当面说清。'};
    for(const o of options) if(o.reply && answers[o.key]) o.reply={...o.reply,text:answers[o.key]};
  }
  const effects = prepareEffects(state, resolved.effects, pkgId);
  const reply = prepareReply(state, resolved.reply, pkgId);
  const pendingBefore = state.pendingEvents?.length || 0;

  markFired(state, event);
  if (!options.length) {
    if (effects.length) applyEffects(state, effects, effects);
    carryPackageToChains(state, pendingBefore, pkgId);
    if (text) recordReply(state, { npc: event.speaker || 'li', text });
    recordReply(state, reply);
    clearActive(state);
    return false;
  }

  // 随机小事（T24）：带 auto 的事件不弹窗，李工按稳妥办法处理并在对讲里说一声。
  // 效果、费用、记忆都照常结算，只是不打断玩家。答案写在数据里（data/events.js 的 auto 字段）。
  if (event.auto && !events.autoDisabled) {
    const option = options.find((item) => item.key === event.auto) || options[0];
    applyEffects(state, option.effects || [], option.effects || []);
    events.lastChoices[eventId] = option.key;
    state.flags[`${eventId}_choice`] = option.key;
    const followUp=repeatReport(eventId,fireCount,option);
    if (!followUp && text) recordReply(state, { npc: event.speaker || 'li', text });
    recordReply(state, followUp || option.reply);
    clearActive(state);
    return false;
  }

  events.active = eventId;
  events.activeText = eventId==='E12' && fireCount>0
    ? '第 '+(fireCount+1)+' 次抽检。'+(fireCount%2?'郑处长把上回的记录摊开：“这回换几个点，看看别处做得怎么样。”':'监理带着检测工具到了。郑处长问：“经理，今天谁陪我们走一圈？”')
    : text;
  events.activeSpeaker = event.speaker;
  events.activeOptions = options;
  events.activeEffects = effects;
  events.activeReply = reply || null;
  events.activePkg = pkgId;
  return true;
}

function activateNext(state) {
  const events = ensureEventState(state);
  const index = events.queue.findIndex(isManagerDecision);
  const [eventId] = events.queue.splice(Math.max(0, index), 1);
  const context = events.queueContexts[eventId] || {};
  delete events.queueContexts[eventId];
  activate(state, eventId, context);
}

// 入队事件；每天最多激活一个，队列统一由后续日期的 check 激活
export function enqueue(state, eventId, context = {}) {
  const events = ensureEventState(state);
  const event = definitionFor(state, eventId);
  if (!event || events.active === eventId || events.queue.includes(eventId)) return;

  if (events.active || events.lastDay === state.day || events.queue.length) {
    events.queue.push(eventId);
    if (context.pkg) events.queueContexts[eventId] = { pkg: context.pkg };
    return;
  }
  activate(state, eventId, context);
}

function updateRainStreak(state) {
  const events = ensureEventState(state);
  if (events.weatherDay === state.day) return;
  const wasPreviousDay = events.weatherDay === state.day - 1;
  const rainy = (WEATHER[state.weather?.today?.type]?.env.rain || 0) > 0;
  events.rainStreak = rainy ? (wasPreviousDay ? events.rainStreak : 0) + 1 : 0;
  events.weatherDay = state.day;
}

function triggerKind(state, id, event) {
  const trigger = event.trigger;
  if (trigger.months && !trigger.months.includes(monthOf(state.day))) return null;
  if (trigger.rainDays && state.events.rainStreak < trigger.rainDays) return null;

  const dayOk = trigger.day ? state.day === trigger.day
    : trigger.days ? trigger.days.includes(state.day)
      : true;
  const dayMinOk = !trigger.dayMin || state.day >= trigger.dayMin;
  const condOk = !trigger.cond || condition(state, trigger.cond, id)
    || (trigger.fallback ? condition(state, trigger.fallback, id) : false);
  const fallbackDayOk = trigger.fallbackDay && state.day >= trigger.fallbackDay;
  const scheduled = dayMinOk && ((dayOk && condOk) || fallbackDayOk);

  if (scheduled) return trigger.day || trigger.days || fallbackDayOk ? 'scheduled' : 'condition';
  if (trigger.extraEvery && condition(state, trigger.extraCond, id)) {
    const firstDay = trigger.day || Math.min(...(trigger.days || []), trigger.dayMin || Infinity);
    const lastDay = state.events.fired[id];
    if (state.day >= firstDay && (!lastDay || state.day - lastDay >= trigger.extraEvery)) return 'extra';
  }
  return null;
}

// 每天检查事件触发
export function check(state) {
  const events = ensureEventState(state);
  updateRainStreak(state);

  if (!events.active && events.lastDay < state.day) {
    // 不能让普通通知的积压吃掉防台提前量或错过春节排班日。
    const scheduled = Object.keys(MANAGER_DECISIONS).find((id) => {
      const event = EVENTS[id];
      return (!event.once || !events.fired[id]) && events.fired[id] !== state.day && triggerKind(state, id, event) === 'scheduled';
    });
    if (scheduled && !events.queue.includes(scheduled)) activate(state, scheduled);
    else if (events.queue.length) activateNext(state);
  }

  if (state.pendingEvents) {
    const rng = restoreRng(state);
    for (let i = state.pendingEvents.length - 1; i >= 0; i--) {
      const pending = state.pendingEvents[i];
      if (state.day >= pending.at) {
        if (rng.next() < pending.prob) enqueue(state, pending.eventId, { pkg: pending.pkg });
        state.pendingEvents.splice(i, 1);
      }
      state.rng = rng.state;
    }
  }

  for (const [id, event] of Object.entries(REGISTRY)) {
    if (event.hidden || !event.trigger) continue;
    if (event.once && events.fired[id]) continue;
    if (events.fired[id] === state.day || events.active === id || events.queue.includes(id)) continue;
    const trigger = event.trigger;
    if (trigger.onAccident || trigger.dayPlus || trigger.after || trigger.random || trigger.chainedOnly) continue;

    const kind = triggerKind(state, id, event);
    if (!kind) continue;
    if (kind === 'condition' && event.cooldown && events.fired[id]
      && state.day - events.fired[id] < event.cooldown) continue;
    enqueue(state, id);
  }
}

// 专为章节快照和调试快进使用。未读播报属于跳过的日子，和人物记忆、当前选项分开。
export function skipPastBroadcasts(state) {
  state.npcLines = [];
  state.npcUnlocks = [];
  state.events.replies = [];
}

// 玩家选择选项
export function applyChoice(state, eventId, key, speechText = '') {
  const events = ensureEventState(state);
  const event = definitionFor(state, eventId);
  if (!event) return { ok: false, error: '事件不存在' };
  if (isManagerDecision(eventId) && events.active !== eventId) return { ok: false, error: MANAGER_DECISION_TEXT.stale };

  const wasPrepared = events.active === eventId && Array.isArray(events.activeOptions);
  const decision = isManagerDecision(eventId) ? getActiveEvent(state)?.options.find(o => o.key === key)?.label : null;
  let options;
  let eventEffects;
  let eventReply;
  let pkgId;
  if (wasPrepared) {
    options = events.activeOptions;
    // 旧章节冻结了选项和台词。只刷新固定选项的叙述，不重掷分支或改变费用。
    if (['E04','E07','E11','E16','E17','E18','E21','E23','E24','E27','E28'].includes(eventId)) {
      options = options.map(saved => {
        const current = event.options.find(item => item.key === saved.key);
        if (!current) return saved;
        const effects = (saved.effects || []).filter(e => !e.startsWith('mem '));
        return { ...saved, label: current.label, reply: current.reply, effects: effects.concat(current.effects.filter(e => e.startsWith('mem '))) };
      });
    }
    eventEffects = events.activeEffects || [];
    eventReply = events.activeReply;
    pkgId = events.activePkg;
  } else {
    const resolved = resolveDefinition(state, event);
    pkgId = selectPackage(state, event);
    options = prepareOptions(state, resolved.options, pkgId);
    eventEffects = prepareEffects(state, resolved.effects, pkgId);
    eventReply = prepareReply(state, resolved.reply, pkgId);
  }

  const option = options.find((item) => item.key === key);
  if (!option) return { ok: false, error: '选项不存在' };
  if (option.lockCond && evalCond(state, option.lockCond, variantContext(state, eventId))) {
    return { ok: false, error: option.lockHint || '条件不满足' };
  }

  const pendingBefore = state.pendingEvents?.length || 0;
  if (eventEffects.length) applyEffects(state, eventEffects, eventEffects);
  applyEffects(state, option.effects, option.effects);
  // 验收整改通知：信任按"连续返工次数"结算（规则在 acceptance.js），事件数据里不写固定值
  if (eventId === 'E26R') settleRemedy(state, key);
  if (eventId === 'E21') state.flags.yardClearDay = state.day + ({ A: 5, B: 40, C: 0 })[key];
  if (eventId === 'E12' && key !== 'B') {
    const q = state.metrics.quality;
    const key = q >= 85 ? 'Q>=85' : q >= 75 ? 'Q>=75' : 'Q<75';
    const text = event.settlement?.[key]?.text;
    if (text) recordReply(state, { npc: event.speaker, text: '第 '+state.day+' 天，'+text+'。' });
  }
  carryPackageToChains(state, pendingBefore, pkgId);

  if (event.speech && String(speechText).trim()) {
    const text = String(speechText).replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, event.speech.maxLen || 50);
    if (text) {
      const w = Number(event.speech.fact.match(/w(\d)/)?.[1] || 1);
      const template = event.speech.fact.replace(/\s+w\d+$/, '');
      state.facts ||= [];
      state.facts.push({ day: state.day, text: template.replace('{text}', text), w });
    }
  }

  const quiz = event.kind ? recordQuiz(state, event, option) : null;
  const reply = option.reply ?? eventReply;
  events.lastChoices[eventId] = key;
  if (eventId === 'E02') events.firstHandoffChoiceDay = state.day;
  state.flags[`${eventId}_choice`] = key;
  if (!wasPrepared && events.fired[eventId] !== state.day) markFired(state, event);
  events.lastDay = state.day;
  clearActive(state);
  if (quiz) return { ok: true, reply, quiz };
  if (isManagerDecision(eventId)) return { ok: true, reply, decision: decision ?? option.label };
  return { ok: true, reply };
}

// 动手题：玩家交出接线结果，规则层判定后按对错走与选项完全相同的结算。
// 效果、回响记录、记忆和存档字段都由 applyChoice 决定，这里只决定"算对还是算错"并记下实际接法。
export function applyTask(state, eventId, wiring) {
  const events = ensureEventState(state);
  const event = definitionFor(state, eventId);
  const task = event?.card?.task ? taskFor(event.card.term) : null;
  if (!task) return { ok: false, error: '这张卡不是动手题' };
  if (events.active !== eventId) return { ok: false, error: '现在没有这道题' };
  const judged = judgeWiring(task, wiring && typeof wiring === 'object' ? wiring : {});
  if (!judged.ok) return { ok: false, incomplete: true, error: TASK_TEXT[task.kind === 'wiring' ? 'wiring' : 'match'].incomplete };
  const options = Array.isArray(events.activeOptions) ? events.activeOptions : event.options;
  const option = options.find((item) => item.correct === judged.correct);
  if (!option) return { ok: false, error: '选项不存在' };
  const result = applyChoice(state, eventId, option.key);
  if (!result.ok) return result;
  const term = event.card.term;
  const record = { day: state.day, wiring: judged.wiring, label: wiringLabel(task, judged.wiring), correct: judged.correct };
  (state.termTasks ||= {})[term] = record;
  if (state.terms?.log?.[term]) state.terms.log[term].task = record;
  return { ...result, quiz: { ...result.quiz, answer: wiringLabel(task, task.solution), task: { ...judged, label: record.label } } };
}

// 动手玩法的结果换算成原事件的选项键结算。选项可能带锁定条件（如 E18 的 C 要求老陈好感 ≥ 20），
// 被锁时不能直接放弃：事件没结算就会在下一帧重新开始玩法，玩家永远出不去。
// 只在"选项存在但被锁"时改用没被锁的选项；事件不存在、选项不存在、事件不是当前待答的那个，都不结算。
export function settleHandsOn(state, eventId, preferred) {
  const events = ensureEventState(state);
  const event = definitionFor(state, eventId);
  if (!event || events.active !== eventId) return null;
  const keys = (events.activeOptions || event.options || []).map((option) => option.key);
  if (!keys.includes(preferred)) return null;   // 换算出的键不属于这个事件：不能替玩家做决定
  for (const key of [preferred, ...keys]) {
    const result = applyChoice(state, eventId, key);
    if (result.ok) return { key, result };
  }
  return null;
}

// 事故触发事件（E14 重伤、E14M 重大、R_COLLAPSE 坍塌）
export function fireAccidentEvent(state, level, pkgId = null) {
  const events = ensureEventState(state);
  for (const [id, event] of Object.entries(REGISTRY)) {
    if (event.trigger?.onAccident !== level) continue;
    if (event.once && events.fired[id]) continue;
    enqueue(state, id, pkgId ? { pkg: pkgId } : {});
    return;
  }
}

// 给 T11 的 AI 事件用
export function enqueueCustom(state, card) {
  const events = ensureEventState(state);
  const baseId = `AI-${state.day}`;
  let id = baseId;
  let suffix = 2;
  while (definitionFor(state, id)) id = `${baseId}-${suffix++}`;
  const definition = {
    id,
    title: card.title,
    speaker: card.speaker,
    text: card.text,
    options: (card.options || []).map((option, index) => ({
      key: String.fromCharCode(65 + index),
      label: option.label,
      hint: option.hint,
      tag: option.tag,
      effects: [...(option.effects || [])],
      reply: option.reply ? { npc: card.speaker, text: option.reply } : null,
    })),
    custom: true,
  };
  events.customEvents[id] = definition;
  REGISTRY[id] = definition;
  enqueue(state, id);
  return id;
}

// 获取当前活跃事件（供 UI 显示）
export function getActiveEvent(state) {
  const events = ensureEventState(state);
  if (!events.active) return null;
  const event = definitionFor(state, events.active);
  if (!event) return null;

  let options = events.activeOptions;
  let text = events.activeText;
  if (!Array.isArray(options)) {
    const resolved = resolveDefinition(state, event);
    const pkgId = events.activePkg || selectPackage(state, event);
    const fireCount = events.fireCounts[event.id] ?? (events.fired[event.id] !== undefined ? 1 : 0);
    options = rotateOptions(prepareOptions(state, resolved.options, pkgId), event.id, fireCount);
    text ??= interpolate(state, resolved.text, pkgId);
  }
  // 对旧档只更新文字，保留当时抽到的变体、选项及费用。
  if (event.id === 'E22') {
    const branch = state.milestones.M3.onTime ? event.branches.onTime : event.branches.late;
    text = branch.text + (branch.appendix && state.flags.xiaoyu_enrolled ? '\n' + branch.appendix.text : '');
  } else if (['E07','E10','E13','E16','E21','E24','E25','E27','R04','R05'].includes(event.id)) {
    text = interpolate(state, event.text, events.activePkg);
  }
  if (['E08','E23','E27','E28','R10'].includes(event.id)) {
    options = options.map(o => {
      const current = event.options.find(item => item.key === o.key);
      return current ? { ...o, label: current.label, hint: current.hint } : o;
    });
  }
  if ((event.id === 'E04' || event.id === 'E17') && !state.cranes.n) {
    const labels = { A: '全面防台，加固临建并停工两天', B: '先加固临建，其余照常' };
    options = options.map(o => ({ ...o, label: labels[o.key] || o.label }));
    text = '台风即将登陆。小周把清单递过来：“现场没有塔吊，工棚加固和人员撤离怎么安排？”';
  }
  return {
    id: event.id,
    title: event.title,
    speaker: event.speaker,
    text: text ?? '',
    art: event.id === 'E22' && !state.milestones.M3.onTime ? null : event.art,
    pkg: events.activePkg || null,
    custom: event.custom === true,
    kind: event.kind || null,
    card: event.card || null,
    speech: event.speech || null,
    options: options.map((option) => ({
      key: option.key,
      label: option.label,
      hint: option.hint,
      tag: option.tag,
      range: option.range,
      locked: option.lockCond ? evalCond(state, option.lockCond, variantContext(state, event.id)) : false,
      lockHint: option.lockHint,
    })),
  };
}
