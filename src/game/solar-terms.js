// src/game/solar-terms.js — 节气历法（10-JIEQI §2）：把交节日期换算成游戏日
// 纯函数：只做日期差，不读系统时钟。
import { TERM_CALENDAR, TERMS } from './data/solar-terms.js';
import { START_DATE, DEADLINE } from './data/config.js';

const DAY_MS = 86400000;
const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);

export function dayOfDate(iso) {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - START_MS) / DAY_MS) + 1;
}

// 整局的节气序列；index 从 0 起，no 是给玩家看的“第几个节气”
export const TERM_SCHEDULE = Object.freeze(TERM_CALENDAR.map(([key, date], index) => Object.freeze({
  index, no: index + 1, key, date, day: dayOfDate(date), year: Number(date.slice(0, 4)), name: TERMS[key].name,
})));

const BY_DAY = new Map(TERM_SCHEDULE.map((item) => [item.day, item]));

// 合同期（1–999 天）内的节气个数
export const CONTRACT_TERMS = TERM_SCHEDULE.filter((item) => item.day <= DEADLINE).length;

// 当天正好交节则返回该节气，否则 null
export function termOnDay(day) {
  return BY_DAY.get(day) || null;
}

// 当前所处的节气（最近一个已交节的）；开工头几天还在上一个节气“雨水”里，返回 null
export function currentTerm(day) {
  let found = null;
  for (const item of TERM_SCHEDULE) {
    if (item.day > day) break;
    found = item;
  }
  return found;
}

export function nextTerm(day) {
  return TERM_SCHEDULE.find((item) => item.day > day) || null;
}

// 每个节气整局只弹一次互动卡：取 card.year 那一年的那一次
export function cardOccurrence(key) {
  const year = TERMS[key]?.card?.year;
  return TERM_SCHEDULE.find((item) => item.key === key && item.year === year) || null;
}

export function isCardDay(day) {
  const item = termOnDay(day);
  return !!item && cardOccurrence(item.key)?.index === item.index;
}
