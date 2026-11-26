// tests/weather.test.mjs — 天气测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weatherFor, forecast, typhoonWarn } from '../src/game/weather.js';
import { WEATHER } from '../src/game/data/climate.js';

test('weather is deterministic for same (seed, day)', () => {
  for (let day = 1; day <= 100; day++) {
    const a = weatherFor(42, day);
    const b = weatherFor(42, day);
    assert.deepEqual(a, b, `day ${day} not deterministic`);
  }
});

test('script weather overrides random', () => {
  // 第 150 天必须是 typhoon（杜苏芮登陆）
  assert.equal(weatherFor(1, 150).type, 'typhoon');
  assert.equal(weatherFor(999, 150).type, 'typhoon');
  // 第 916 天必须是 sunny（开学日）
  assert.equal(weatherFor(1, 916).type, 'sunny');
  // 第 290–293 天必须是 cold（寒潮）
  for (let d = 290; d <= 293; d++) {
    assert.equal(weatherFor(5, d).type, 'cold', `day ${d} should be cold`);
  }
});

test('forecast typhoon is always accurate', () => {
  // 第 147–149 天预报必须是 typhoon（杜苏芮预警）
  for (let d = 147; d <= 149; d++) {
    const f = forecast(1, d - 1, 3);
    const hasTyphoon = f.some((w) => w.type === 'typhoon');
    assert.ok(hasTyphoon, `day ${d} forecast should include typhoon`);
  }
});

test('forecast has 3 days', () => {
  const f = forecast(1, 100, 3);
  assert.equal(f.length, 3);
});

test('typhoonWarn fires 3 days before typhoon', () => {
  // 第 147 天应该预警第 150 天的台风
  const w = typhoonWarn(1, 147);
  assert.ok(w, 'should warn');
  assert.equal(w.weather, 'typhoon');
  assert.equal(w.day, 150);
});

test('July-August heat frequency is reasonable', () => {
  // 统计一年 7–8 月（约第 122–183 天）高温天数占比
  // 03 §12.2 特殊天气概率 heat 0.35，加上剧本天气 140–146、160–172 的 heat，占比偏高是正常的
  let heatDays = 0, total = 0;
  for (let d = 122; d <= 183; d++) {
    const w = weatherFor(1, d);
    if (w.type === 'heat') heatDays++;
    total++;
  }
  const ratio = heatDays / total;
  console.log(`  Jul-Aug heat ratio: ${(ratio * 100).toFixed(1)}% (${heatDays}/${total})`);
  assert.ok(ratio >= 0.20 && ratio <= 0.60, `heat ratio ${ratio} out of range 20%-60%`);
});

test('March-June rain frequency is higher', () => {
  let rainDays = 0, total = 0;
  for (let d = 31; d <= 152; d++) {  // 4–7 月
    const w = weatherFor(1, d);
    if (WEATHER[w.type]?.env.rain > 0) rainDays++;
    total++;
  }
  const ratio = rainDays / total;
  console.log(`  Apr-Jul rain ratio: ${(ratio * 100).toFixed(1)}% (${rainDays}/${total})`);
  assert.ok(ratio >= 0.25, `rain ratio ${ratio} too low`);
});

test('one year weather stats by month', () => {
  const stats = {};
  for (let d = 1; d <= 365; d++) {
    const w = weatherFor(1, d);
    const m = new Date('2023-03-01T00:00:00Z');
    m.setUTCDate(m.getUTCDate() + (d - 1));
    const key = `${m.getUTCMonth() + 1}月`;
    stats[key] = stats[key] || {};
    stats[key][w.type] = (stats[key][w.type] || 0) + 1;
  }
  console.log('  weather stats:', JSON.stringify(stats, null, 2).slice(0, 500));
  assert.ok(Object.keys(stats).length >= 10, 'should have ~12 months');
});
