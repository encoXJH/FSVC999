// src/game/typhoon-prep.js — 台风限时抢险的规则层（T24）
// 纯函数：不碰 DOM、Three.js、时钟或随机数。
// 场景层把"此刻有哪些东西要处理"列出来（塔吊、工棚、撤人集合点），这里只管谁处理过了、
// 完成度是多少、换算成哪一档防台。结算仍走原有的三档旗标（full / partial / none），过境损失规则不变。
import { TYPHOON_PREP_TEXT as T } from './data/typhoon-prep-text.js';
import { TYPHOON_PREP_FULL, TYPHOON_PREP_PARTIAL, TYPHOON_PREP_WEIGHTS } from './data/config.js';

// 开始一次抢险：targets 是 [{ id, kind }]，id 由场景层给（塔吊序号、工棚序号、集合点固定一个）。
// 返回本次抢险的状态对象，交给界面和场景层使用。
export function startTyphoonPrep(targets) {
  const list = (targets || []).map((t) => ({ id: String(t.id), kind: t.kind }));
  return { targets: list, done: [] };
}

// 处理一样东西。返回是否是新处理（重复点同一个不算）。
export function handleTarget(session, id) {
  if (!session || !session.targets.some((t) => t.id === String(id))) return false;
  const key = String(id);
  if (session.done.includes(key)) return false;
  session.done.push(key);
  return true;
}

// 规定时间内做完了没有：三类目标全部处理完
export function prepCompleted(session) {
  return !!session && session.targets.length > 0 && session.done.length >= session.targets.length;
}

export function isHandled(session, id) {
  return !!session && session.done.includes(String(id));
}

// 完成度：按类别等权，每一类里看处理了几成。没有塔吊时（第一次台风）塔吊不占权重。
// 返回 { ratio, perKind: { crane: { total, done }, ... } }
export function prepProgress(session) {
  const perKind = {};
  let weight = 0;
  let score = 0;
  for (const kind of Object.keys(TYPHOON_PREP_WEIGHTS)) {
    const items = session.targets.filter((t) => t.kind === kind);
    if (!items.length) continue;
    const done = items.filter((t) => session.done.includes(t.id)).length;
    perKind[kind] = { total: items.length, done };
    weight += TYPHOON_PREP_WEIGHTS[kind];
    score += TYPHOON_PREP_WEIGHTS[kind] * (done / items.length);
  }
  return { ratio: weight > 0 ? score / weight : 0, perKind };
}

// 完成度换算成三档防台：>= FULL 全面防台；>= PARTIAL 只降塔吊；否则没防。
export function prepLevel(session) {
  const { ratio } = prepProgress(session);
  if (ratio >= TYPHOON_PREP_FULL) return 'full';
  if (ratio >= TYPHOON_PREP_PARTIAL) return 'partial';
  return 'none';
}

// 档位按类别加权，不能用它推断具体哪台塔吊已经处理。
export function prepSummary(session) {
  const level = prepLevel(session);
  const { perKind } = prepProgress(session);
  const counts = Object.entries(perKind)
    .map(([kind, stat]) => T.kinds[kind] + ' ' + stat.done + '/' + stat.total);
  return counts.join(' · ') + '。' + T.result[level];
}

// 把抢险结果写成原来的防台旗标和费用，让过境结算完全不用改。
// key 是 'typhoon1' 或 'typhoon2'；cost 是全面防台时的一次性费用（沿用原应急措施的价格）。
// 返回 { level, cost, summary }。
export function settleTyphoonPrep(state, session, key, { cost = 0 } = {}) {
  const level = prepLevel(session);
  state.flags[key] = level;
  const paid = level === 'full' ? cost : level === 'partial' ? Math.round(cost / 3) : 0;
  if (paid > 0) {
    state.cash -= paid;
    state.spent.event += paid;
  }
  return { level, cost: paid };
}
