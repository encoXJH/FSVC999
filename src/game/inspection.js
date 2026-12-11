// src/game/inspection.js — 巡检找茬的规则层（T24）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
// 场景层把 6 处隐患摆好并给出各自的位置；这里只管"找到了几处"和"换算成原 E15 的哪个选项"。
// 结算完全沿用原事件：找到 5 处以上 = 全部整改（A），2–4 处 = 先改最要紧的（B），更少 = 过了这阵子再说（C）。
import { INSPECTION_HAZARDS, INSPECTION_FULL, INSPECTION_PARTIAL, INSPECTION_RESULT } from './data/config.js';

// 开始一次巡检。targets 是 [{ id, kind }]，id 由场景层给。
export function startInspection(targets) {
  const list = (targets || []).map((t) => ({ id: String(t.id), kind: t.kind }));
  return { targets: list, found: [] };
}

// 找到一处隐患。返回是否是新找到的（重复点、点错不算）。
export function findHazard(session, id) {
  if (!session || !session.targets.some((t) => t.id === String(id))) return false;
  const key = String(id);
  if (session.found.includes(key)) return false;
  session.found.push(key);
  return true;
}

// 规定时间内做完了没有：隐患全部找到
export function inspectionCompleted(session) {
  return !!session && session.targets.length > 0 && session.found.length >= session.targets.length;
}

export function isFound(session, id) {
  return !!session && session.found.includes(String(id));
}

// 进度：{ found, total, left }。left 是还没找到的隐患 id 列表（给界面提示用）。
export function inspectionProgress(session) {
  const total = session ? session.targets.length : INSPECTION_HAZARDS;
  const found = session ? session.found.length : 0;
  const left = session ? session.targets.map((t) => t.id).filter((id) => !session.found.includes(id)) : [];
  return { found, total, left };
}

// 换算成原 E15 的选项键。
export function inspectionResult(session) {
  const found = session ? session.found.length : 0;
  if (found >= INSPECTION_FULL) return INSPECTION_RESULT.full;
  if (found >= INSPECTION_PARTIAL) return INSPECTION_RESULT.partial;
  return INSPECTION_RESULT.none;
}
