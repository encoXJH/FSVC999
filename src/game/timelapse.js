// src/game/timelapse.js — 本局延时片的规则层（T24）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
// 记录：每 RECOREvery 天记一帧 { day, siteDay, vdays: { 楼 id: 虚拟日 }, typhoon }。
// 回放：按时间在相邻两帧之间插值，得到某一刻的 siteDay 和每栋楼的虚拟日，交给画面层。
// 记录只存在对局状态里（state.timelapse），存档能带走；不写本机存储。
import { TIMELAPSE_EVERY, TIMELAPSE_SECONDS, TIMELAPSE_MARKS } from './data/config.js';

import { WEATHER_SCRIPT } from './data/weather-script.js';
import { siteShutdown, yardCleared, yardRemaining } from './site-machinery.js';

const storms = WEATHER_SCRIPT.filter(w => w.type === 'typhoon');
const lerp = (a, b, k) => a + (b - a) * k;

// 记一帧。vdays 是当前每栋楼的虚拟日（由调用方从画面桥那边取）。
// 同一天只记一次；返回是否真的记了。
export function recordFrame(state, vdays) {
  const tl = state.timelapse ||= { frames: [], marks: [] };
  if (tl.frames.length && tl.frames[tl.frames.length - 1].day >= state.day) return false;
  if (state.day % TIMELAPSE_EVERY !== 0 && state.day !== 1) return false;
  tl.frames.push({ day: state.day, siteDay: state._siteDay ?? 0, vdays: { ...vdays }, cranes: state.cranes?.n,
    stopped: state.packages && siteShutdown(state), yardCleared: state.flags && yardCleared(state), yardRemaining:state.flags && yardRemaining(state) });
  return true;
}

// 记一个事件标记（台风、封顶、开学、竣工），回放时在进度条上显示。
export function recordMark(state, kind, day = state.day) {
  const tl = state.timelapse ||= { frames: [], marks: [] };
  if (!TIMELAPSE_MARKS.includes(kind)) return false;
  if (tl.marks.some((m) => m.kind === kind && (kind !== 'typhoon' || m.day === day))) return false;
  tl.marks.push({ kind, day });
  return true;
}

// 旧档只标记过第一次登陆，且可能晚一天。用实际灾情记录校正，不改存档。
export function replayMarks(state) {
  const marks = state.timelapse?.marks || [];
  const reports = Object.values(state.stats?.typhoonReports || {});
  if (!reports.length) return marks;
  return marks.filter(m => m.kind !== 'typhoon')
    .concat(reports.map(({ day }) => ({ kind: 'typhoon', day }))).sort((a, b) => a.day - b.day);
}

// 回放时长：按帧数算，30 秒封顶；帧太少时按最少 8 秒。
export function timelapseDuration(state) {
  const frames = state.timelapse?.frames?.length || 0;
  if (frames < 2) return 0;
  return Math.max(8, Math.min(TIMELAPSE_SECONDS, frames * 0.12));
}

// 回放到第 t 秒（0..duration）时，画面该显示什么。
// 返回 { day, siteDay, vdays, typhoon, marks }：vdays 已插值；marks 是此刻已发生的事件。
export function frameAt(state, t) {
  const frames = state.timelapse?.frames || [];
  if (frames.length < 2) return null;
  const duration = timelapseDuration(state);
  const k = Math.max(0, Math.min(1, t / duration));
  const pos = k * (frames.length - 1);
  const i = Math.min(frames.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = frames[i], b = frames[i + 1];
  const vdays = {};
  for (const id of Object.keys(b.vdays)) {
    const from = a.vdays[id] ?? b.vdays[id];
    vdays[id] = lerp(from, b.vdays[id], f);
  }
  const day = lerp(a.day, b.day, f);
  const sample = f < 0.5 ? a : b;
  const storm = storms.find(w => day >= w.d0 && day < w.d1 + 1);
  const key = storm && Object.keys(state.stats?.typhoonReports || {}).find(k => state.stats.typhoonReports[k].day === storm.d0);
  const secured = key && state.flags?.[key + 'Cranes'];
  const level = key && state.stats.typhoonReports[key].level;
  const stopped = !!storm || !!sample.stopped;
  return {
    day,
    siteDay: lerp(a.siteDay, b.siteDay, f),
    vdays,
    typhoon: !!storm,
    machinery: {
      stopped, count: sample.cranes ?? Infinity,
      yardRemaining:sample.yardRemaining,
      yardCleared: sample.yardCleared ?? (lerp(a.siteDay, b.siteDay, f) >= 548),
      digging: () => !stopped, welding: () => !stopped,
      crane: id => level === 'full' || secured?.includes(id) ? 'secured' : stopped ? 'idle' : 'working',
    },
    marks: replayMarks(state).filter((m) => m.day <= day),
  };
}
