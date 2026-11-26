// src/game/data/trades.js — 03-DATA §3 工种与设备
export const TRADES = Object.freeze({
  earth:     { id: 'earth',     name: '土方队', dailyCost: 2.4, hireCost: 10, dismissCost: 5, arriveDays: 5, max: 6 },
  structure: { id: 'structure', name: '结构队', dailyCost: 2.0, hireCost: 10, dismissCost: 5, arriveDays: 5, max: 14 },
  finish:    { id: 'finish',    name: '装饰队', dailyCost: 1.8, hireCost: 8,  dismissCost: 4, arriveDays: 5, max: 12 },
  crane:     { id: 'crane',     name: '塔吊',   dailyCost: 0.6, hireCost: 15, dismissCost: 8, arriveDays: 5, max: 18 },
});

// 春节放假期间日费折扣（§3）
export const SPRING_FESTIVAL_DISCOUNT = 0.3;
