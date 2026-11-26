// src/game/visual-bridge.js — state → dayOf(b) / siteDay / env
// 02-TECH §5.1、§5.2
import { PACKAGES, PHASES } from './data/packages.js';
import { WEATHER } from './data/climate.js';

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// 错峰：同一个包里的楼不要齐刷刷一起长高
// o_b 由 hash(b.id) 得到，范围 0..0.3
function hashId(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 1000) / 1000 * 0.3;
}
export const stagger = (k, b) => clamp01((k - hashId(b.id)) / 0.7);

// 每栋楼的目标虚拟日
export function targetVday(b, pkg, def) {
  if (!pkg || !pkg.startDay) return b.sched.ex0 - 1;            // 未开工：不可见
  if (pkg.doneDay) return 666;
  const phaseId = def.phases[pkg.phaseIdx];
  const ph = PHASES[phaseId];
  if (!ph) return b.sched.ex0 - 1;
  const wu = def.wu[phaseId] || 1;
  const k = stagger(pkg.prog / wu, b);                          // 0..1
  const s = b.sched;
  if (pkg.wait > 0) {                                           // 主体验收的 15 天等待
    const from = b.truss ? b.truss.d1 : s.st1;
    return lerp(from, s.fa0, 1 - pkg.wait / 15);
  }
  switch (phaseId) {
    case 'EX': return lerp(s.ex0, s.fd0, k);
    case 'FD': return lerp(s.fd0, s.st0, k);
    case 'ST': return lerp(s.st0, s.st1, k);
    case 'TR': return b.truss ? lerp(b.truss.d0, b.truss.d1, k) : s.st1;
    case 'FA': return lerp(s.fa0, s.fa1, k);
    default: return s.ex0 - 1;
  }
}

// 全局场地日 siteDay
export function siteDay(state) {
  const p01 = state.packages.P01;
  const p01Prog = p01 ? (p01.doneDay ? 1 : p01.prog / (PACKAGES.P01.wu.SITE || 1)) : 0;
  // B = P02–P14 的已完成 WU / 总 WU
  let bDone = 0, bTotal = 0;
  for (const id of ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14']) {
    const def = PACKAGES[id];
    bDone += state.packages[id]?.wuDone || 0;
    bTotal += Object.values(def.wu).reduce((a, b) => a + b, 0);
  }
  const B = bTotal > 0 ? bDone / bTotal : 0;
  // O = P15+P16 的已完成 WU / 总 WU
  const oDone = (state.packages.P15?.wuDone || 0) + (state.packages.P16?.wuDone || 0);
  const oTotal = Object.values(PACKAGES.P15.wu).reduce((a, b) => a + b, 0) + Object.values(PACKAGES.P16.wu).reduce((a, b) => a + b, 0);
  const O = oTotal > 0 ? oDone / oTotal : 0;

  if (!p01?.doneDay) return lerp(0, 40, p01Prog);
  if (O === 0) return 40 + 460 * B;
  return 500 + 130 * O;
}

// 环境参数（天气 → 画面）
export function envFromState(state, realT) {
  const w = WEATHER[state.weather.today.type] || WEATHER.sunny;
  const night = state.policies.shift === 'night' && (state.day % 4 === 0) ? 1 : 0;
  const tod = night ? 21.0 : 10.0;
  return {
    day: siteDay(state),
    tod,
    cloud: w.env.cloud,
    rain: w.env.rain,
    wet: w.env.wet,
    fog: w.env.fog,
    night,
    wind: state.weather.today.type === 'typhoon' ? 1 : 0,
  };
}

// 每帧平滑：vis[b] += (target - vis[b]) * min(1, dt * 4)
export function smoothVday(vis, target, dt) {
  return vis + (target - vis) * Math.min(1, dt * 4);
}
