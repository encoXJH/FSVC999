// src/game/concrete.js — 混凝土订单与库存（T24）
// 纯函数：不碰 DOM、时钟或随机数。钱不在这里扣：施工时仍按原来的材料费扣，这里只管"有没有料"。
import {
  CONCRETE_ORDER_WU, CONCRETE_LEAD_DAYS, CONCRETE_MAX_ORDERS, CONCRETE_RESERVE_WU,
  CONCRETE_EMERGENCY_WU, CONCRETE_EMERGENCY_COST, CONCRETE_STORAGE_WU,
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

// 库存空了又没有在途订单：自动紧急采购，当天进场、量小、另收加急费。
// 保证没人下单也不会停工，只是多花钱；会下单的人不花这笔钱。返回是否真的采购了。
export function ensureEmergency(state) {
  const c = concreteState(state);
  if (c.stock > EPS || c.orders.length > 0) return false;
  c.stock += CONCRETE_EMERGENCY_WU;
  c.emergencyCount = (c.emergencyCount || 0) + 1;
  c.emergencyCost = (c.emergencyCost || 0) + CONCRETE_EMERGENCY_COST;
  return true;
}

// 施工消耗：最多用掉 amount，返回实际用掉的量。库存不够时返回的量更少，剩余部分停工。
export function useConcrete(state, amount) {
  const c = concreteState(state);
  const used = Math.max(0, Math.min(c.stock, amount));
  c.stock -= used;
  c.lastUse = (c.lastUse || 0) + used;
  return used;
}

// 给界面和测试看的状态。daysLeft：按昨天的用量，库存还够几天。
export function concreteStatus(state) {
  const c = concreteState(state);
  const lastUse = c.lastUse || 0;
  return {
    stock: c.stock,
    inTransit: inTransit(c),
    orders: c.orders.map((order) => ({ at: order.at, amount: order.amount, daysLeft: Math.max(0, order.at - state.day), emergency: !!order.emergency })),
    canOrder: canOrderConcrete(state).ok,
    daysLeft: lastUse > EPS ? Math.floor(c.stock / lastUse) : null,
  };
}
