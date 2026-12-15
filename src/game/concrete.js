// src/game/concrete.js — 混凝土订单与库存（T24）
// 纯函数：不碰 DOM、时钟或随机数。钱不在这里扣：施工时仍按原来的材料费扣，这里只管"有没有料"。
import {
  CONCRETE_ORDER_WU, CONCRETE_LEAD_DAYS, CONCRETE_MAX_ORDERS, CONCRETE_RESERVE_WU,
  CONCRETE_STORAGE_WU,
} from './data/config.js';

const EPS = 1e-9;

// 库存与在途订单。旧存档没有这个字段时按默认值补齐。
export function concreteState(state) {
  if (!state.concrete) state.concrete = { stock: CONCRETE_RESERVE_WU, orders: [] };
  if (!Array.isArray(state.concrete.orders)) state.concrete.orders = [];
  if (typeof state.concrete.stock !== 'number' || !Number.isFinite(state.concrete.stock)) state.concrete.stock = CONCRETE_RESERVE_WU;
  return state.concrete;
}

// 需要的阶段：主体和网架浇筑混凝土。
export function needsConcrete(phaseId) {
  return phaseId === 'ST' || phaseId === 'TR';
}

const inTransit = (c) => c.orders.reduce((sum, order) => sum + order.amount, 0);

// 能否下单：同时在途的订单不能超过上限，库存加在途不能超过场地能堆的量。
export function canOrderConcrete(state) {
  const c = concreteState(state);
  if (c.orders.length >= CONCRETE_MAX_ORDERS) return { ok: false, reason: 'full' };
  if (c.stock + inTransit(c) + CONCRETE_ORDER_WU > CONCRETE_STORAGE_WU + EPS) return { ok: false, reason: 'storage' };
  return { ok: true };
}

// 下单：一张订单 CONCRETE_ORDER_WU，CONCRETE_LEAD_DAYS 天后进场。不扣钱。
export function orderConcrete(state) {
  const check = canOrderConcrete(state);
  if (!check.ok) return check;
  const c = concreteState(state);
  c.orders.push({ at: state.day + CONCRETE_LEAD_DAYS, amount: CONCRETE_ORDER_WU });
  return { ok: true, at: state.day + CONCRETE_LEAD_DAYS, amount: CONCRETE_ORDER_WU };
}

// 每天开工前调用：到期的订单进场。返回今天进场的总量。
export function arriveConcrete(state) {
  const c = concreteState(state);
  let arrived = 0;
  c.orders = c.orders.filter((order) => {
    if (order.at > state.day) return true;
    c.stock += order.amount;
    arrived += order.amount;
    return false;
  });
  return arrived;
}

// 有浇筑任务才补货。留一批作缓冲，开工前按昨天用量预留运输期、今天和一天余量。
// 已经在路上的料（含玩家主动加订的）计入备货，每天最多自动下单一次。
export function restockConcrete(state) {
  const c = concreteState(state);
  const buffer = Math.max(CONCRETE_ORDER_WU, (c.prevUse || 0) * (CONCRETE_LEAD_DAYS + 2));
  if (c.stock + inTransit(c) >= buffer - EPS) return;
  orderConcrete(state);
}

// 施工消耗：最多用掉 amount，返回实际用掉的量。库存不够时返回的量更少，剩余部分停工。
export function useConcrete(state, amount) {
  const c = concreteState(state);
  const used = Math.max(0, Math.min(c.stock, amount));
  c.stock -= used;
  c.lastUse = (c.lastUse || 0) + used;
  // 累计用量：只用来区分"从没开始用"和"这两天没用料"。没用过料时不往存档里加字段（旧档、快照逐字节不变）
  if (used > EPS || c.totalUsed) c.totalUsed = (c.totalUsed || 0) + used;
  return used;
}

// 每天开工前调用：记下昨天的用量，今天的清零。补货参考昨天的用量，库存状态按两天中的较大值估算"还能用几天"。
export function startConcreteDay(state) {
  const c = concreteState(state);
  const used = c.lastUse || 0;
  c.lastUse = 0;
  if (used > EPS || c.prevUse) c.prevUse = used;   // 昨天确实用过料（或已经记过）才记：否则不加字段
}

// 给界面和测试看的状态。
//   daysLeft：按"今天到目前为止"的用量算库存还够几天。
//   runway：库存条的估算，按"昨天全天"和"今天到目前为止"里较大的那个算——不会因为今天还没怎么用料就高估。
//   low：库存还够不到两天（runway 为 0 或 1）；usedEver：从开始用到现在有没有用过。
export function concreteStatus(state) {
  const c = concreteState(state);
  const lastUse = c.lastUse || 0;
  const rate = Math.max(lastUse, c.prevUse || 0);
  const runway = rate > EPS ? Math.floor(c.stock / rate) : null;
  return {
    stock: c.stock,
    inTransit: inTransit(c),
    orders: c.orders.map((order) => ({ at: order.at, amount: order.amount, daysLeft: Math.max(0, order.at - state.day), emergency: !!order.emergency })),
    canOrder: canOrderConcrete(state).ok,
    daysLeft: lastUse > EPS ? Math.floor(c.stock / lastUse) : null,
    runway,
    low: c.stock > EPS && runway !== null && runway < 2,
    usedEver: (c.totalUsed || 0) > EPS,
  };
}