export function guidanceLevel(mode, day, chapter = false) {
  if (chapter || mode === 'experience') return 'full';
  if (mode === 'challenge') return 'off';
  return day <= 30 ? 'full' : day <= 100 ? 'trade' : 'stall';
}

// 每个模拟日调用一次。未推进时间、缺口消失或重新开工都不会累计停工天数。
export function recordStall(state, before, shortage) {
  state.stats.dispatchStall = shortage && state.stats.wuDone === before
    ? (state.stats.dispatchStall || 0) + 1 : 0;
}

export function dispatchSignal(level, trade, days) {
  if (!trade) return null;
  if (level === 'trade') return trade;
  return level === 'stall' && days >= 7 ? 'stall' : null;
}
