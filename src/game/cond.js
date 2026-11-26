// src/game/cond.js — 条件表达式解析（04 §0.2，不用 eval）
// 支持：aff.chen>=20、flags.well、Q<75、pkg.P07.EX>=0.4、!flags.x、chen_leave==granted5

export function evalCond(state, cond) {
  if (!cond) return true;
  // 逻辑或
  if (cond.includes('||')) {
    return cond.split('||').some((c) => evalCond(state, c.trim()));
  }
  // 逻辑与
  if (cond.includes('&&')) {
    return cond.split('&&').every((c) => evalCond(state, c.trim()));
  }
  // 否定
  if (cond.startsWith('!')) {
    return !evalCond(state, cond.slice(1));
  }
  // 比较运算
  const m = cond.match(/^(.+?)(>=|<=|==|!=|>|<)(.+)$/);
  if (m) {
    const left = resolveValue(state, m[1].trim());
    const right = resolveValue(state, m[3].trim());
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
  const v = resolveValue(state, cond.trim());
  return Boolean(v);
}

function resolveValue(state, path) {
  // 数字字面量
  if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
  // 字符串字面量
  if (/^'.*'$/.test(path) || /^".*"$/.test(path)) return path.slice(1, -1);
  // Q = 展示质量
  if (path === 'Q') return state.metrics.quality + (state.metrics.qualityAdj || 0);

  const parts = path.split('.');

  // 特殊处理：pkg.Pxx.<phase> / pkg.Pxx.done / anyPkg.<phase>
  if (parts[0] === 'pkg' && parts.length >= 3) {
    const pkgId = parts[1];
    const phase = parts[2];
    const pkg = state.packages[pkgId];
    if (!pkg) return undefined;
    if (phase === 'done') return pkg.doneDay !== null;
    // 阶段进度：当前处于该阶段时为 prog / wu，已过该阶段时为 1
    return phaseProgress(state, pkgId, phase);
  }

  // 特殊处理：cranes、nightDays、wagesOwed 等简写
  if (path === 'cranes') return state.cranes.n;
  if (path === 'cranesNeed') return Object.values(state.packages).reduce((a, p) => a + (p.craneNeed || 0), 0);

  let cur = state;
  for (const p of parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

// 某包某阶段的进度（0–1）
function phaseProgress(state, pkgId, phase) {
  const pkg = state.packages[pkgId];
  const def = state.packages[pkgId] && state._pkgDefs?.[pkgId];
  // 从 packages.js 取阶段定义
  const defs = PKG_DEFS;
  if (!defs || !defs[pkgId]) return undefined;
  const phases = defs[pkgId].phases || defs[pkgId].phaseOrder;
  if (!phases) return undefined;
  const idx = phases.indexOf(phase);
  if (idx < 0) return undefined;
  if (pkg.phaseIdx > idx) return 1;      // 已过该阶段
  if (pkg.phaseIdx < idx) return 0;      // 未到该阶段
  const wu = defs[pkgId].wu?.[phase] || 1; // 当前阶段
  return pkg.prog / wu;                   // 进行中
}

import { PACKAGES as PKG_DEFS } from './data/packages.js';
