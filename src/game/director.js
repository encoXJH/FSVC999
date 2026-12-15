// src/game/director.js — 事件导演：张力、随机池调度（纯函数）
import { WEATHER_SCRIPT } from './data/weather-script.js';
import { stormPlan, siteShutdown } from './site-machinery.js';
import { EVENTS } from './data/events.js';
import { PACKAGES } from './data/packages.js';
import { evalCond } from './cond.js';
import { enqueue } from './events.js';
import { restoreRng } from './state.js';
import { packageWu } from './effects.js';

export function computeTension(state) {
  const progress = totalProgress(state);
  const referenceDay = inverseProgressCurve(progress);
  const behind = Math.max(0, state.day - referenceDay);
  const S = Math.min(1, behind / 40) * 25;
  const F = state.cash < 0 ? 25 : Math.min(1, Math.max(0, (3000 - state.cash) / 3000)) * 25;
  const H = Math.min(1, Math.max(0, (60 - state.metrics.morale) / 40)) * 25;
  const R = Math.min(1, Math.max(0, (70 - state.metrics.safety) / 40)) * 25;
  const recent = (state.events.recent || []).filter((e) => state.day - e.day <= 30).length;
  const E = Math.min(25, recent * 8);
  return { T: Math.round(Math.min(100, S + F + H + R + E)), S, F, H, R, E, behind };
}

function totalProgress(state) {
  let done = 0, total = 0;
  for (const id of Object.keys(PACKAGES)) {
    total += packageWu(state, id);
    done += state.packages[id].wuDone || 0;
  }
  return total ? Math.min(1, done / total) : 0;
}

// S 曲线 smoothstep 的反函数（二分，纯计算）
function inverseProgressCurve(p) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (mid * mid * (3 - 2 * mid) < p) lo = mid; else hi = mid;
  }
  return 40 + (930 - 40) * ((lo + hi) / 2);
}

export function directorTick(state) {
  const tension = computeTension(state);
  state.director = { ...state.director, ...tension };
  if (state.events.active) return null;
  const lastEventDay = Math.max(0, ...(state.events.recent || []).map((e) => e.day));
  if (state.day - lastEventDay < 20) return null;
  if (state.day - (state.events.lastRandomDay || 0) < 15) return null;

  const rng = restoreRng(state);
  const id = pickRandomEvent(state, rng);
  state.rng = rng.state;
  if (!id) return null;
  state.events.lastRandomDay = state.day;
  enqueue(state, id);
  // 导演在当日生产结束后才抽签。当天自动确认的球赛占下一个施工日。
  if (id === 'R10' && state.events.fired.R10 === state.day && state.events.active !== id && state.flags.R10_choice === 'A') {
    for (const pkg of Object.values(state.packages)) {
      if (!pkg.doneDay) pkg.pausedUntil = Math.max(pkg.pausedUntil, state.day + 1);
    }
  }
  return { type: 'event', id };
}

function pickRandomEvent(state, rng) {
  const T = state.director?.T ?? computeTension(state).T;
  const candidates = [];
  for (const [id, event] of Object.entries(EVENTS)) {
    if (!event.trigger?.random) continue;
    // 连晴只能覆盖普通天气，不能冲掉台风预警、寒潮和其他剧情天气。
    if (id === 'R01' && WEATHER_SCRIPT.some(w => w.d0 <= state.day + 7 && w.d1 >= state.day)) continue;
    if (id === 'R04' && (siteShutdown(state) || stormPlan(state).restricted)) continue;
    if (state.day - (state.events.fired[id] || -999) < (event.cooldown || 120)) continue;
    if (event.trigger.months && !event.trigger.months.includes(monthOfDay(state.day))) continue;
    if (event.trigger.notMonths && event.trigger.notMonths.includes(monthOfDay(state.day))) continue;
    if (event.trigger.cond && !evalCond(state, event.trigger.cond)) continue;
    if (event.trigger.notRain && ['light_rain', 'heavy_rain', 'rain', 'storm', 'typhoon'].includes(state.weather.today.type)) continue;
    let weight = 1;
    if (T < 35 && event.category === 'C') weight = 2;
    if (T > 70) weight = event.category === 'R' ? 3 : event.category === 'C' ? 0.3 : 1;
    candidates.push({ id, weight });
  }
  if (candidates.length === 0) return null;
  let roll = rng.next() * candidates.reduce((a, c) => a + c.weight, 0);
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) return c.id;
  }
  return candidates[candidates.length - 1].id;
}

function monthOfDay(day) {
  const d = new Date(Date.UTC(2023, 2, 1 + day - 1));
  return d.getUTCMonth() + 1;
}
