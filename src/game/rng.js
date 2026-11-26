// src/game/rng.js — mulberry32 可序列化随机数
// 黄金规则 5：模拟核心只能用 state.rng，不能用 Math.random
export function createRng(seed) {
  let s = seed >>> 0;
  const rng = {
    next() {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) { return min + Math.floor(rng.next() * (max - min + 1)); },
    pick(arr) { return arr[Math.floor(rng.next() * arr.length)]; },
    chance(p) { return rng.next() < p; },
    // 正态分布（Box-Muller），用于质量噪声
    gauss(mean = 0, sd = 1) {
      const u = Math.max(rng.next(), 1e-10), v = rng.next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    // 序列化
    get state() { return { s }; },
    set state(st) { s = st.s >>> 0; },
  };
  return rng;
}

// 从种子和日期派生独立随机数（天气用，不消耗 state.rng）
export function deriveSeed(seed, day, salt = 0) {
  let h = seed >>> 0;
  h = Math.imul(h ^ day, 2654435761) >>> 0;
  h = Math.imul(h ^ salt, 2246822519) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}
