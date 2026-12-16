const ONE_SHOT = ['slot','mode', 't', 'chapter', 'new', 'continue', 'skipTutorial'];

export function resolveEntry(search, navigationType) {
  const requested = new URLSearchParams(search);
  // 调试录像仍允许刷新复现固定镜头；普通导航不把模式留在地址栏。
  if (requested.get('debug') === '1' || requested.get('demo') === '1' || requested.has('jump')) {
    return { params: requested, nextSearch: null };
  }
  const home = new URLSearchParams(requested);
  for (const key of ONE_SHOT) home.delete(key);
  return {
    params: navigationType === 'reload' ? home : requested,
    nextSearch: home.toString() === requested.toString() ? null : home.toString(),
  };
}
