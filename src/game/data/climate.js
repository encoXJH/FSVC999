// src/game/data/climate.js — 03-DATA §12.2 福州月度气候
// 每月：均温、雨日概率、雨日中大雨或暴雨占比、特殊天气概率
export const CLIMATE = Object.freeze([
  null,  // 1 月起
  { month: 1,  temp: 11, rainP: 0.25, heavyP: 0.05, special: { cold: 0.10 } },
  { month: 2,  temp: 12, rainP: 0.35, heavyP: 0.05, special: { humid: 0.15, cold: 0.05 } },  // humid 只在下旬
  { month: 3,  temp: 15, rainP: 0.45, heavyP: 0.10, special: { humid: 0.20, fog: 0.08 } },
  { month: 4,  temp: 19, rainP: 0.45, heavyP: 0.15, special: { humid: 0.10, fog: 0.06 } },
  { month: 5,  temp: 23, rainP: 0.50, heavyP: 0.25, special: {} },  // 5 月 10 日后进入梅雨
  { month: 6,  temp: 26, rainP: 0.55, heavyP: 0.30, special: {} },  // 梅雨持续到 6 月 30 日
  { month: 7,  temp: 29, rainP: 0.30, heavyP: 0.30, special: { heat: 0.35 } },
  { month: 8,  temp: 29, rainP: 0.35, heavyP: 0.30, special: { heat: 0.30 } },
  { month: 9,  temp: 27, rainP: 0.25, heavyP: 0.25, special: { heat: 0.10 } },
  { month: 10, temp: 22, rainP: 0.12, heavyP: 0.10, special: {} },
  { month: 11, temp: 18, rainP: 0.15, heavyP: 0.10, special: {} },
  { month: 12, temp: 13, rainP: 0.18, heavyP: 0.05, special: { cold: 0.12 } },
]);

// §12.2 生成算法参数
export const PERSIST_P = 0.45;          // 延续昨天的概率
export const SUNNY_P = 0.45;            // 不下雨时晴
export const CLOUDY_P = 0.35;           // 多云
export const OVERCAST_P = 0.15;         // 阴
export const FOG_P = 0.05;              // 雾（只在 11–4 月）
export const HEAT_TEMP = 7;             // heat 时温度 +7
export const COLD_TEMP = -8;            // cold 时 -8
export const RAIN_TEMP = -2;            // 雨天 -2
export const TEMP_JITTER = 2;           // 抖动 ±2
export const FORECAST_DAYS = 3;
export const FORECAST_NOISE = 0.2;      // 预报 20% 概率显示成相邻天气

// §12.1 天气类型（W：EARTH/STRUCT/FINISH 效率系数；env：cloud, rain, wet, fog 视觉参数）
export const WEATHER = Object.freeze({
  sunny:      { key: 'sunny',      name: '晴',     W: { EARTH: 1,    STRUCT: 1,    FINISH: 1 },    env: { cloud: 0.25, rain: 0,    wet: 0,   fog: 0.0006 } },
  cloudy:     { key: 'cloudy',     name: '多云',   W: { EARTH: 1,    STRUCT: 1,    FINISH: 1 },    env: { cloud: 0.5,  rain: 0,    wet: 0,   fog: 0.0007 } },
  overcast:   { key: 'overcast',   name: '阴',     W: { EARTH: 0.95, STRUCT: 0.95, FINISH: 0.95 }, env: { cloud: 0.85, rain: 0,    wet: 0.1, fog: 0.0009 } },
  fog:        { key: 'fog',        name: '雾',     W: { EARTH: 0.9,  STRUCT: 0.8,  FINISH: 0.95 }, env: { cloud: 0.6,  rain: 0,    wet: 0.2, fog: 0.0018 } },
  light_rain: { key: 'light_rain', name: '小雨',   W: { EARTH: 0.6,  STRUCT: 0.8,  FINISH: 0.7 },  env: { cloud: 0.85, rain: 0.45, wet: 0.7, fog: 0.0011 } },
  heavy_rain: { key: 'heavy_rain', name: '大雨',   W: { EARTH: 0.2,  STRUCT: 0.4,  FINISH: 0.3 },  env: { cloud: 0.95, rain: 1,    wet: 1,   fog: 0.0014 }, collapse: 0.02 },
  storm:      { key: 'storm',      name: '暴雨',   W: { EARTH: 0,    STRUCT: 0.1,  FINISH: 0 },    env: { cloud: 0.98, rain: 1,    wet: 1,   fog: 0.0019 }, collapse: 0.06 },
  typhoon:    { key: 'typhoon',    name: '台风',   W: { EARTH: 0,    STRUCT: 0,    FINISH: 0 },    env: { cloud: 0.98, rain: 1,    wet: 1,   fog: 0.002 },  loss: [300, 800], morale: -5, severeP: 0.3 },
  heat:       { key: 'heat',       name: '高温',   W: { EARTH: 0.85, STRUCT: 0.85, FINISH: 0.85 }, env: { cloud: 0.15, rain: 0,    wet: 0,   fog: 0.0005 }, heatCoeff: 0.95 },
  cold:       { key: 'cold',       name: '寒潮',   W: { EARTH: 0.9,  STRUCT: 0.85, FINISH: 0.9 },  env: { cloud: 0.6,  rain: 0,    wet: 0,   fog: 0.0008 } },
  humid:      { key: 'humid',      name: '回南天', W: { EARTH: 1,    STRUCT: 0.95, FINISH: 0.6 },  env: { cloud: 0.8,  rain: 0,    wet: 0.6, fog: 0.0012 } },
});

// 雨型（塌方判定用）
export const RAIN_TYPES = new Set(['light_rain', 'heavy_rain', 'storm']);
