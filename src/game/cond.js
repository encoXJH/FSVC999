// src/game/cond.js — 条件表达式解析（04 §0.2，不用 eval）
// 支持：aff.chen>=20、flags.well、Q<75、pkg.P07.EX>=0.4、!flags.x、chen_leave==granted5
import { phaseWu } from './effects.js';

export function evalCond(state, cond, derived = {}) {
  if (!cond || cond === 'default') return true;
  // 逻辑或
  if (cond.includes('||')) {
    return cond.split('||').some((c) => evalCond(state, c.trim(), derived));
  }
  // 逻辑与
  if (cond.includes('&&')) {
    return cond.split('&&').every((c) => evalCond(state, c.trim(), derived));
  }
  // 否定
  if (cond.startsWith('!')) {
    return !evalCond(state, cond.slice(1), derived);
  }
  // 比较运算
  const m = cond.match(/^(.+?)(>=|<=|==|!=|>|<)(.+)$/);
  if (m) {
    const left = resolveValue(state, m[1].trim(), derived);
    const rightPath = m[3].trim();
    const resolvedRight = resolveValue(state, rightPath, derived);
    // 04 的枚举值不加引号，例如 well==protected、chen_leave==denied。
    const right = resolvedRight === undefined && !rightPath.includes('.') ? rightPath : resolvedRight;
    switch (m[2]) {
      case '>=': return left >= right;
      case '<=': return left <= right;
      case '==': return left === right;
      case '!=': return left !== right;
      case '>': return left > right;
      case '<': return left < right;
    }
  }
  // 单值：flags.x、emergency.x、pkg.Pxx.done 等
  const v = resolveValue(state, cond.trim(), derived);
  return Boolean(v);
}

function resolveValue(state, path, derived = {}) {
  // 数字字面量
  if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
  // 字符串字面量
  if (/^'.*'$/.test(path) || /^".*"$/.test(path)) return path.slice(1, -1);
  if (Object.hasOwn(derived, path)) return derived[path];
  // Q = 展示质量；trust = 建设方信任（E10 的调差选项按它分支）
  if (path === 'Q') return state.metrics.quality;
  if (path === 'trust') return state.metrics.trust;
  if (path === 'aff.li' || path === 'aff.chen' || path === 'aff.fang' || path === 'aff.huang' || path === 'aff.zhou' || path === 'aff.zheng') {
    return state.npcs[path.slice(4)]?.aff;
  }
  if (path === 'M3_onTime') return state.milestones.M3.onTime;
  if (path === 'allPkg.done') return Object.keys(PKG_DEFS).every((id) => !!state.packages[id]?.doneDay);
  if (path === 'allST.done') {
    return Object.entries(PKG_DEFS).filter(([id]) => id >= 'P02' && id <= 'P14').every(([id, def]) => {
      const last = def.phases.includes('TR') ? def.phases.indexOf('TR') : def.phases.indexOf('ST');
      return state.packages[id].phaseIdx > last || state.packages[id].doneDay;
    });
  }
  if (path === 'zero_accident' || path === 'accidents.total') {
    const total = state.accidents.light + state.accidents.severe + state.accidents.major;
    return path === 'zero_accident' ? total === 0 : total;
  }
  if (path === 'has_accident') return state.accidents.light + state.accidents.severe + state.accidents.major > 0;
  if (Object.hasOwn(state.flags, path)) return state.flags[path];

  const parts = path.split('.');

  // 特殊处理：pkg.Pxx.<phase> / pkg.Pxx.done / pkg.Pxx.<phase>.done / anyPkg.<phase>
  if (parts[0] === 'pkg' && parts.length >= 3) {
    const pkgId = parts[1];
    const phase = parts[2];
    const pkg = state.packages[pkgId];
    if (!pkg) return undefined;
    if (phase === 'done') return pkg.doneDay !== null;
    // pkg.Pxx.<phase>.done：该阶段是否已完成（已过该阶段）。
    // 原来这里只看前 3 段，".done" 被悄悄丢掉，条件变成"该阶段有一点进度"，
    // E18 因此在体育馆主体刚开工时就弹出。
    if (parts[3] === 'done') return phaseProgress(state, pkgId, phase) >= 1;
    if (parts.length > 3) return undefined;
    // 阶段进度：当前处于该阶段时为 prog / wu，已过该阶段时为 1
    return phaseProgress(state, pkgId, phase);
  }

  // 特殊处理：cranes、nightDays、wagesOwed 等简写
  if (path === 'cranes') return state.cranes.n;
  if (path === 'nightDays') return state.stats.nightDays;
  if (path === 'behind') return state.director?.behind || 0;
  if (path === 'emergency.heat_break') return state.emergency.heatUntil >= state.day;
  if (path === 'cranesNeed') return Object.entries(state.packages).reduce((sum, [id, p]) => {
    const phase = PKG_DEFS[id].phases[p.phaseIdx];
    return sum + (!p.doneDay && ['ST', 'TR'].includes(phase) ? PKG_DEFS[id].craneNeed || 0 : 0);
  }, 0);
  if (path === 'weather') return state.weather.today.type;
  if (path === 'wages') return state.policies.wages;
  if (path === 'typhoonDamage') return state.stats.typhoonDamage;
  if (parts[0] === 'anyPkg' && parts.length === 2) {
    return Math.max(0, ...Object.entries(PKG_DEFS).map(([id, def]) => {
      const pkg = state.packages[id];
      return !pkg.doneDay && def.phases[pkg.phaseIdx] === parts[1] ? pkg.prog / (phaseWu(state, id, parts[1]) || 1) : 0;
    }));
  }

  let cur = Object.hasOwn(derived, parts[0]) ? derived : state;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

// 某包某阶段的进度（0–1）
function phaseProgress(state, pkgId, phase) {
  const pkg = state.packages[pkgId];
  const defs = PKG_DEFS;
  if (!defs || !defs[pkgId]) return undefined;
  const phases = defs[pkgId].phases || defs[pkgId].phaseOrder;
  if (!phases) return undefined;
  const idx = phases.indexOf(phase);
  if (idx < 0) return undefined;
  if (pkg.phaseIdx > idx) return 1;      // 已过该阶段
  if (pkg.phaseIdx < idx) return 0;      // 未到该阶段
  const wu = phaseWu(state, pkgId, phase) || 1;
  return pkg.prog / wu;
}

import { PACKAGES as PKG_DEFS } from './data/packages.js';
