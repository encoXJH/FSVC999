// src/game/tutorial.js — G1–G10 教程触发（04 §5.1）
import { TUTORIAL, TUTORIAL_STEWARD } from './data/text.js';
import { stewardOn } from './steward.js';
import { PACKAGES } from './data/packages.js';

export function configureTutorial(state, { allowed = true, skipInSettings = false } = {}) {
  const tutorial = state.tutorial ||= { seen: [] };
  tutorial.enabled = allowed && !skipInSettings && tutorial.fastStart !== true;
  if (!tutorial.enabled && state.tutorialLines?.length) state.tutorialLines = [];
}

export function tutorialCheck(state) {
  if (!state.tutorial) state.tutorial = { enabled: true, seen: [] };
  if (!state.tutorial.enabled) return null;
  const list = stewardOn(state) ? TUTORIAL_STEWARD : TUTORIAL;
  const next = list.find((g) => !state.tutorial.seen.includes(g.id) && matches(state, g.trigger));
  if (!next) return null;
  state.tutorial.seen.push(next.id);
  if (!state.tutorialLines) state.tutorialLines = [];
  state.tutorialLines.push(next);
  return next;
}

function matches(state, trigger) {
  switch (trigger) {
    case 'E01_end': return !!state.events.fired.E01 && state.events.active !== 'E01';
    case 'first_radio': return state.stats.radioValid > 0;
    case 'earth_arrive': return state.crews.earth.n > 0;
    case 'E02_end': return !!state.events.fired.E02 && state.events.active !== 'E02';
    case 'first_ST': return Object.entries(state.packages).some(([id, p]) => PACKAGES[id].phases[p.phaseIdx] === 'ST');
    // 下雨的教学只在已经开工之后出现：玩家连队伍都还没招时，提醒浇筑没有意义
    case 'first_rain': return state.stats.wuDone > 0 && ['light_rain', 'heavy_rain', 'rain', 'storm', 'typhoon'].includes(state.weather.today.type);
    case 'day_30': return state.day >= 30;
    case 'first_term': return (state.terms?.answered || 0) > 0;
    case 'first_trail': return (state.trail?.found?.length || 0) > 0;
    // 至少答过三个剧情事件之后才讲记忆：开工事件自己就会写一条记忆，太早出现
    case 'first_memory_event': return Object.keys(state.events.fired).filter((id) => /^E\d+/.test(id)).length >= 3 && Object.values(state.npcs).some((n) => n.mem.length > 0);
    case 'day_60': return state.day >= 60;
    case 'first_FA_wait': return Object.values(state.packages).some((p) => p.wait > 0);
    default: return false;
  }
}
