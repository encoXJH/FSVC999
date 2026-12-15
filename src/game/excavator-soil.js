import { EXC_TRUCKS, EXC_LOAD, EXC_DIG_ANGLE, EXC_DIG_REACH } from './data/config.js';

// 堆心略偏向取土点的远侧。地形、标记和取土判定使用同一个坐标系。
const reach = EXC_DIG_REACH + 0.65;
export const PILE_X = Math.cos(EXC_DIG_ANGLE) * reach;
export const PILE_Z = Math.sin(EXC_DIG_ANGLE) * reach;
export const PILE_RADIUS = 4.58;

// 以已运入车厢的土量为准，洒落及斗内的土只消耗余量。
// 由体积推算线性尺寸，避免从整块地形减去相同高度而把挖口削成平地。
export function pileScale(session) {
  const total = Math.round(EXC_TRUCKS / EXC_LOAD);
  const delivered = Math.round((session.trucks + session.truck) / EXC_LOAD);
  const extra = Math.round(session.spilled / EXC_LOAD) + session.load;
  const remaining = Math.max(0, total - delivered);
  const volume = remaining / (total + Math.min(2, extra));
  return Math.cbrt(volume);
}

// 坐标相对于堆心。边缘贴地，中心保留连续坡面，起伏随土堆一起收缩。
export function pileHeight(x, z, scale) {
  if (scale <= 0) return 0;
  const u = x / scale, v = z / scale;
  const r = Math.hypot(u, v) / PILE_RADIUS;
  if (r >= 1) return 0;
  const rough = 0.14 * Math.sin(3*u+v) + 0.11 * Math.sin(5*v-u) + 0.09 * Math.sin(7*u-6*v);
  const slope = Math.pow(1 - r*r, 1.65);
  const cut = Math.exp(-0.45*u*u - 0.7*(v+1.3)**2);
  return scale * (2.76 * slope - 0.48 * cut + rough * Math.min(1, 5*(1-r)));
}

export function soilAtBucket(session, p) {
  return pileHeight(p.x - PILE_X, p.z - PILE_Z, pileScale(session));
}
