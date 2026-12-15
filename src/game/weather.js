// src/game/weather.js — 确定性天气生成器
// 03-DATA §12：纯函数，用 (seed, day) 派生独立随机数，不消耗 state.rng
import { createRng, deriveSeed } from './rng.js';
import { CLIMATE, PERSIST_P, SUNNY_P, CLOUDY_P, OVERCAST_P, FOG_P, HEAT_TEMP, COLD_TEMP, RAIN_TEMP, TEMP_JITTER, FORECAST_NOISE, WEATHER } from './data/climate.js';
import { WEATHER_SCRIPT } from './data/weather-script.js';
import { monthOf } from './state.js';

// 剧本天气覆盖
function scriptOverride(day) {
  for (const s of WEATHER_SCRIPT) {
    if (day >= s.d0 && day <= s.d1) return s;
  }
  return null;
}

function eventOverride(overrides, day) {
  for (let i = (overrides?.length || 0) - 1; i >= 0; i--) {
    const item = overrides[i];
    if (item.until >= day && WEATHER[item.type]) return item;
  }
  return null;
}

// 根据 (seed, day) 生成天气；事件覆盖优先于气候和剧本天气。
export function weatherFor(seed, day, overrides = []) {
  const script = scriptOverride(day);
  const override = eventOverride(overrides, day);
  if (override && script?.type !== 'typhoon') return { type: override.type, temp: tempFor(seed, day, override.type) };
  if (script?.type) {
    return { type: script.type, temp: tempFor(seed, day, script.type) };
  }
  // 随机生成
  const rng = createRng(deriveSeed(seed, day, 1));
  const month = monthOf(day);
  const clim = CLIMATE[month];
  // 延续昨天？
  const yesterday = day > 1 ? rawWeather(seed, day - 1) : null;
  if (yesterday && yesterday !== 'typhoon' && rng.chance(PERSIST_P)) {
    return { type: yesterday, temp: tempFor(seed, day, yesterday) };
  }
  const type = pickWeather(rng, month, clim, day);
  return { type, temp: tempFor(seed, day, type) };
}

// 不查剧本的原始天气（用于"延续昨天"判断，避免递归）
function rawWeather(seed, day) {
  const script = scriptOverride(day);
  if (script?.type) return script.type;
  const rng = createRng(deriveSeed(seed, day, 1));
  const month = monthOf(day);
  const clim = CLIMATE[month];
  return pickWeather(rng, month, clim, day);
}

function pickWeather(rng, month, clim, day) {
  // 特殊天气
  for (const [type, p] of Object.entries(clim.special || {})) {
    if (type === 'humid' && month === 2) {
      // 2 月 humid 只在下旬（大约第 52–59 天）
      const d = new Date('2023-03-01T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + (day - 1));
      if (d.getUTCDate() < 20) continue;
    }
    if (rng.chance(p)) return type;
  }
  // 雨日
  if (rng.chance(clim.rainP)) {
    if (rng.chance(clim.heavyP)) return rng.chance(0.5) ? 'heavy_rain' : 'storm';
    return 'light_rain';
  }
  // 不下雨
  const roll = rng.next();
  if (roll < SUNNY_P) return 'sunny';
  if (roll < SUNNY_P + CLOUDY_P) return 'cloudy';
  if (roll < SUNNY_P + CLOUDY_P + OVERCAST_P) return 'overcast';
  // 雾只在 11–4 月
  if (month >= 11 || month <= 4) return 'fog';
  return 'cloudy';
}

function tempFor(seed, day, type) {
  const rng = createRng(deriveSeed(seed, day, 2));
  const month = monthOf(day);
  const base = CLIMATE[month].temp;
  let delta = 0;
  if (type === 'heat') delta = HEAT_TEMP;
  else if (type === 'cold') delta = COLD_TEMP;
  else if (WEATHER[type]?.env.rain > 0) delta = RAIN_TEMP;
  const jitter = (rng.next() - 0.5) * 2 * TEMP_JITTER;
  return Math.round(base + delta + jitter);
}

// 3 天预报：每天 20% 概率显示成相邻天气类型；台风永远准确
export function forecast(seed, day, n = 3, overrides = []) {
  const result = [];
  for (let i = 1; i <= n; i++) {
    const actual = weatherFor(seed, day + i, overrides);
    const script = scriptOverride(day + i);
    // 台风预警：剧本里 forecast=typhoon 的日子，预报必须是 typhoon
    if (actual.type === 'typhoon' || script?.forecast === 'typhoon') {
      result.push({ type: 'typhoon', temp: actual.temp });
      continue;
    }
    // 20% 概率显示成相邻天气
    const rng = createRng(deriveSeed(seed, day + i, 3));
    if (rng.chance(FORECAST_NOISE)) {
      const neighbors = neighborTypes(actual.type);
      result.push({ type: rng.pick(neighbors), temp: actual.temp });
    } else {
      result.push(actual);
    }
  }
  return result;
}

// 相邻天气类型（预报误差用）
function neighborTypes(type) {
  const map = {
    sunny: ['cloudy', 'overcast'],
    cloudy: ['sunny', 'overcast', 'fog'],
    overcast: ['cloudy', 'light_rain', 'fog'],
    fog: ['cloudy', 'overcast'],
    light_rain: ['overcast', 'heavy_rain', 'cloudy'],
    heavy_rain: ['light_rain', 'storm', 'overcast'],
    storm: ['heavy_rain', 'light_rain'],
    typhoon: ['storm', 'heavy_rain'],
    heat: ['sunny', 'cloudy'],
    cold: ['overcast', 'cloudy'],
    humid: ['overcast', 'fog', 'cloudy'],
  };
  return map[type] || ['cloudy'];
}

// 台风预警：未来 3 天内有台风（实际天气，不含 forecast 日）时，产出 weatherWarn
export function typhoonWarn(seed, day, overrides = []) {
  for (let i = 1; i <= 3; i++) {
    const script = scriptOverride(day + i);
    if (script?.type === 'typhoon' && weatherFor(seed, day + i, overrides).type === 'typhoon') {
      return { type: 'weatherWarn', weather: 'typhoon', day: day + i };
    }
  }
  return null;
}
