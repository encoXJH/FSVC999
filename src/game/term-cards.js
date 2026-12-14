// src/game/term-cards.js — 节气卡与寻迹线索的规则层（10-JIEQI §4–§5）
// 把数据表编成普通事件，交给 events.js 触发和结算；这里只管出题顺序、效果和答题记录。
import { TERMS, TERM_ORDER, TERM_CARD_RULES, TERM_CARD_TEXT, TERM_SCORE_TEXT } from './data/solar-terms.js';
import { TRAIL_CLUES, TRAIL_RULES, TRAIL_TEXT } from './data/trail.js';
import { TERM_SCHEDULE, CONTRACT_TERMS, cardOccurrence, currentTerm, nextTerm } from './solar-terms.js';
import { recordTermAnswer } from './term-consequences.js';
import { TERM_CONSEQUENCES } from './data/term-consequences.js';
import { taskCard } from './term-tasks.js';
import { PACKAGES } from './data/packages.js';

const KEYS = ['A', 'B', 'C'];
export const termEventId = (key) => `J_${key}`;

// 正确项的位置由题目标识决定：固定、可复现，并且永远不排第 1 位（落在第 2 或第 3 位）。
// 背景：这里原先按"标识字符和 mod 3"轮换一次，events.js 激活事件时又按同一算式（事件标识同样是 J_xxx）再轮换一次，
// 两次位移互相抵消，18 张选择题里 17 张的正确项回到第 1 位（用户指出"每一个有关于节气的选项都是第一个"）。
// 只轮换一次后又发现：字符和是 3 的倍数的卡（春分、谷雨、小满、夏至、大暑、处暑）正确项仍在第 1 位，
// 所以改成"第 2 或第 3 位"：正确项放第 2 位还是第 3 位按"字符和除以 3 的商"的奇偶来分，
// 两个错误选项谁在前按字符和的奇偶来分——两位互不相关，四种排法都会出现。
// （第一版两处都看字符和的奇偶，结果 20 张全落在第 2 位，猜"中间那个"就全对。）
// events.js 对节气卡和寻迹线索不再重复轮换（见 rotateOptions）。
function seedOf(text) {
  let sum = 0;
  for (const ch of text) sum += ch.codePointAt(0);
  return sum;
}

// items[0] 是正确项，其余是错误项。返回正确项位于第 2 或第 3 位的排列。
function rotated(items, seed) {
  if (items.length < 3) return items;
  const [right, ...wrong] = items;
  const pair = seed % 2 === 1 ? [wrong[1], wrong[0]] : wrong;
  return Math.floor(seed / 3) % 2 === 1 ? [pair[0], pair[1], right] : [pair[0], right, pair[1]];
}

const pct = (mult) => Math.round(Math.abs(mult - 1) * 100);
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function termEffects(card, correct) {
  const { okProd, missProd, days } = TERM_CARD_RULES;
  if (!correct) return [`prod all ×${missProd} ${days}d`];
  return [`prod all ×${okProd} ${days}d`, ...(card.bonus ? [card.bonus] : [])];
}

function choiceOptions(id, labels, effectsFor) {
  const entries = labels.map((label, index) => ({ label, correct: index === 0 }));
  return rotated(entries, seedOf(id)).map((entry, index) => ({
    key: KEYS[index], label: entry.label, correct: entry.correct, effects: effectsFor(entry.correct),
  }));
}

// 滑块题：三个区间就是三个选项，界面把读数换成选项后仍走 applyChoice
function widgetOptions(widget, effectsFor) {
  const [lo, hi] = widget.ok;
  const span = (a, b) => (a === b ? `${a}` : `${a}–${b}`);
  return [
    { key: 'A', label: `${span(widget.min, lo - widget.step)} ${widget.unit}`, hint: widget.low, range: [widget.min, lo - widget.step], correct: false },
    { key: 'B', label: `${span(lo, hi)} ${widget.unit}`, range: [lo, hi], correct: true },
    { key: 'C', label: `${span(hi + widget.step, widget.max)} ${widget.unit}`, hint: widget.high, range: [hi + widget.step, widget.max], correct: false },
  ].map((option) => ({ ...option, effects: effectsFor(option.correct) }));
}

function buildTermEvent(key) {
  const term = TERMS[key];
  const card = term.card;
  const when = cardOccurrence(key);
  const id = termEventId(key);
  const effectsFor = (correct) => termEffects(card, correct);
  const task = taskCard(key);   // 卡面只给东西和位置（显示顺序已打乱），答案留在规则层
  return {
    id, title: term.name, kind: 'term', quiet: true, once: true,
    speaker: card.speaker, trigger: { day: when.day }, text: card.prompt, explain: card.explain,
    card: {
      term: key, name: term.name, no: when.no, total: CONTRACT_TERMS, season: term.season,
      hou: term.hou, saying: term.saying, folk: term.folk, subject: card.subject,
      widget: card.widget ? { ...card.widget } : null,
      // 动手题的卡面只给器材和端子；正确接法与错接现象留在规则层，界面读不到。
      // 三个选项照旧保留：无人演示、平衡机器人和调试快进按选项键作答，行为与数值都不变。
      task,
      consequence: TERM_CONSEQUENCES[key] || null,
    },
    options: card.widget ? widgetOptions(card.widget, effectsFor) : choiceOptions(id, card.options, effectsFor),
  };
}

function buildTrailEvent(clue, index) {
  const effectsFor = (correct) => (correct
    ? [`flag trail=${clue.stage}`, ...TRAIL_RULES.okEffects, ...(clue.effects || [])]
    : []);
  return {
    id: clue.id, title: clue.title, kind: 'trail', quiet: true, cooldown: TRAIL_RULES.retryDays,
    speaker: clue.speaker, trigger: { cond: clue.need, dayMin: clue.dayMin }, text: clue.prompt, explain: clue.explain,
    card: { trail: clue.id, name: clue.title, no: index + 1, total: TRAIL_CLUES.length, subject: clue.subject, final: !!clue.final },
    options: choiceOptions(clue.id, clue.options, effectsFor),
  };
}

export const TERM_EVENTS = Object.freeze(Object.fromEntries(TERM_ORDER.map((key) => [termEventId(key), buildTermEvent(key)])));
export const TRAIL_EVENTS = Object.freeze(Object.fromEntries(TRAIL_CLUES.map((clue, index) => [clue.id, buildTrailEvent(clue, index)])));
export const QUIZ_EVENTS = Object.freeze({ ...TERM_EVENTS, ...TRAIL_EVENTS });

export function ensureTerms(state) {
  const terms = state.terms ||= {};
  terms.answered ??= 0;
  terms.correct ??= 0;
  terms.streak ??= 0;
  terms.best ??= 0;
  terms.log ||= {};
  return terms;
}

export function ensureTrail(state) {
  const trail = state.trail ||= {};
  trail.found ||= [];
  trail.tries ??= 0;
  return trail;
}

// 答题结算后的记录；返回给界面显示讲解。数值效果已由 applyEffects 按选项执行。
export function recordQuiz(state, event, option) {
  const correct = option.correct === true;
  const answer = event.options.find((item) => item.correct)?.label || '';
  if (event.kind === 'term') {
    const terms = ensureTerms(state);
    terms.answered++;
    terms.streak = correct ? terms.streak + 1 : 0;
    if (correct) terms.correct++;
    terms.best = Math.max(terms.best, terms.streak);
    terms.log[event.card.term] = { day: state.day, ok: correct };
    const followUp = recordTermAnswer(state, event.card.term, correct);
    const { okProd, missProd, days } = TERM_CARD_RULES;
    return {
      kind: 'term', correct, answer, explain: event.explain,
      verdict: correct ? TERM_CARD_TEXT.ok : TERM_CARD_TEXT.miss,
      effect: fill(correct ? TERM_CARD_TEXT.okEffect : TERM_CARD_TEXT.missEffect, { pct: pct(correct ? okProd : missProd), days }),
      followUp,
    };
  }
  const trail = ensureTrail(state);
  trail.tries++;
  if (correct && !trail.found.includes(event.id)) trail.found.push(event.id);
  return {
    kind: 'trail', correct, answer: correct ? answer : '', explain: correct ? event.explain : TRAIL_TEXT.retry,
    verdict: correct ? TRAIL_TEXT.ok : TRAIL_TEXT.miss,
    effect: correct && event.card.final ? TRAIL_TEXT.epilogue : '',
  };
}

// 界面和结局用的汇总
export function termSummary(state) {
  const terms = state.terms || {};
  const trail = state.trail || {};
  return {
    answered: terms.answered || 0, correct: terms.correct || 0, best: terms.best || 0, streak: terms.streak || 0,
    cards: TERM_ORDER.length, log: terms.log || {},
    trailFound: (trail.found || []).length, trailTotal: TRAIL_CLUES.length,
    trailDone: state.flags?.trail === 'done',
  };
}

// 结算页的称号：纯判定，不改数值
export function termBadges(state) {
  const summary = termSummary(state);
  const earned = { know_terms: summary.correct >= TERM_SCORE_TEXT.knowTermsAt, trail_done: summary.trailDone };
  return TERM_SCORE_TEXT.badges.filter((badge) => earned[badge.key]);
}

// HUD 的节气条：当前节气、序号、离下个节气的天数
export function termStatus(day) {
  const now = currentTerm(day);
  const next = nextTerm(day);
  return {
    name: now ? now.name : TERMS.yushui.name, no: now ? now.no : 0, total: CONTRACT_TERMS,
    next: next ? { name: next.name, days: next.day - day } : null,
  };
}

// 非互动节气：当天由对应工友说一句节气提示
export function passiveTermLine(day) {
  const item = TERM_SCHEDULE.find((entry) => entry.day === day);
  if (!item || cardOccurrence(item.key)?.index === item.index) return null;
  const term = TERMS[item.key];
  return { term: item.key, name: term.name, no: item.no, speaker: term.tip.speaker, text: term.tip.text, hou: term.hou };
}

// 工地提示说不说，看两件事（10-JIEQI §3）：
// 1. 这个节气有没有人说过——同一句每年重复只会变成噪音，24 个节气各只说一次；
// 2. 这句提示里提到的事，工地上现在有没有——没塔吊就不说"驾驶室里像蒸笼"，没楼在盖主体就不说"正是抢主体的好时候"。
// 提示只在交节当天说；当天条件不满足就不说。返回 true 表示可以说。
export function termSiteReady(state, key) {
  if (state.terms?.tips?.[key]) return false;
  const needs = TERMS[key]?.tip?.needs;
  // needs 可以是一个标记（'cranes'）或几个标记之一（['structure', 'finish']）
  return !needs || [needs].flat().some((need) => siteHas(state, need));
}

const inPhase = (state, phases) => Object.entries(state.packages)
  .some(([id, pkg]) => !pkg.doneDay && phases.includes(PACKAGES[id].phases[pkg.phaseIdx]));

function siteHas(state, need) {
  switch (need) {
    case 'cranes': return state.cranes.n > 0;
    case 'crews': return Object.values(state.crews).some((crew) => crew.n > 0);
    case 'structure': return inPhase(state, ['FD', 'ST', 'TR']);
    case 'finish': return inPhase(state, ['FA']);
    default: return false;
  }
}
