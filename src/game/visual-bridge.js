// src/game/visual-bridge.js — state → dayOf(b) / siteDay / env
// 02-TECH §5.1、§5.2
import { PACKAGES, PHASES } from './data/packages.js';
import { WEATHER } from './data/climate.js';
import { phaseWu, packageWu } from './effects.js';

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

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
  const wu = Math.max(0, (def.wu[phaseId] || 0) + (pkg.wuDelta?.[phaseId] || 0)) || 1;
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
// 一栋楼此刻建到多高（米）：和 construction.js 画结构用的同一套算法（楼层逐层长上去，带一段浇筑过渡）。
// 0 = 还没出地面。镜头约束（camera-guard.js）用它判断镜头能不能进这栋楼；改 construction.js 的算法时要同步这里。
export function builtHeight(b, vday) {
  const k = clamp01((vday - b.sched.st0) / (b.sched.st1 - b.sched.st0));
  if (k <= 0) return 0;
  if (k >= 1) return b.height;
  const floorsF = k * b.floors;
  const fl = Math.floor(floorsF), fr = floorsF - fl;
  const hAt = (n) => (n <= 0 ? 0 : b.gf + (n - 1) * b.fh);
  return hAt(fl) + (hAt(fl + 1) - hAt(fl)) * smooth(fr, 0.2, 0.9);
}

export function siteDay(state) {
  const p01 = state.packages.P01;
  const p01Prog = p01 ? (p01.doneDay ? 1 : p01.prog / (phaseWu(state, 'P01', 'SITE') || 1)) : 0;
  // B = P02–P14 的已完成 WU / 总 WU
  let bDone = 0, bTotal = 0;
  for (const id of ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14']) {
    bDone += state.packages[id]?.wuDone || 0;
    bTotal += packageWu(state, id);
  }
  const B = bTotal > 0 ? bDone / bTotal : 0;
  // O = P15+P16 的已完成 WU / 总 WU
  const oDone = (state.packages.P15?.wuDone || 0) + (state.packages.P16?.wuDone || 0);
  const oTotal = packageWu(state, 'P15') + packageWu(state, 'P16');
  const O = oTotal > 0 ? oDone / oTotal : 0;

  if (!p01?.doneDay) return lerp(0, 40, p01Prog);
  if (O === 0) return 40 + 460 * B;
  return 500 + 130 * O;
}

// 夜景日：开了夜班连续施工，每 4 天有一个夜景日
export function isNightShift(state) {
  return state.policies.shift === 'night' && state.day % 4 === 0;
}

// 环境参数（天气 → 画面）
export function envFromState(state, realT) {
  const w = WEATHER[state.weather.today.type] || WEATHER.sunny;
  const night = isNightShift(state) ? 1 : 0;
  // 三月开工，夏季日照较高，冬季保留低角度暖光。
  const season = Math.cos(((state.day || 1)-113)*Math.PI*2/365.2425);
  const tod = night ? 21 : 9.45 + 1.2 * season;
  return {
    day: siteDay(state),
    tod, season,
    cloud: w.env.cloud,
    rain: w.env.rain,
    wet: w.env.wet,
    fog: w.env.fog + (night ? 0 : (1-season)*.00008),
    night,
    wind: state.weather.today.type === 'typhoon' ? 1 : 0,
  };
}

// 每帧平滑：vis[b] += (target - vis[b]) * min(1, dt * 4)
export function smoothVday(vis, target, dt) {
  return vis + (target - vis) * Math.min(1, dt * 4);
}
