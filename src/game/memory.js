// src/game/memory.js — 工友记忆写入、裁剪与检索
const MAX_MEMORIES = 30;

export function addMemory(state, npc, { text, w = 1, s = 0 }) {
  const mem = state.npcs[npc].mem;
  mem.push({ day: state.day, text, w: Math.min(5, Math.max(1, w)), s });
  if (mem.length > MAX_MEMORIES) {
    // 优先保留高权重；同权重保留较新的记忆
    mem.sort((a, b) => a.w - b.w || a.day - b.day);
    mem.splice(0, mem.length - MAX_MEMORIES);
    mem.sort((a, b) => a.day - b.day);
  }
}

export function relevantMemories(state, npc, n = 6) {
  return (state.npcs[npc]?.mem || [])
    .slice()
    .sort((a, b) => b.w - a.w || b.day - a.day)
    .slice(0, n);
}
