import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { buildEnding } from '../src/game/ending.js';
import { validateChronicle, generateChronicle, offlineStoneCandidates } from '../src/game/ai/chronicle.js';
import { validateStone, saveStone, readStones } from '../src/game/save.js';

function fixture() {
  const state = createState(12);
  state.milestones.M4 = { done: true, day: 930, onTime: true };
  state.facts.push({ day: 147, text: '全面防台', w: 5 });
  const content = buildEnding(state);
  return { state, content };
}

test('AI 纪念册逐字段校验，非法天数和超长字段分别回退', () => {
  const { state, content } = fixture();
  const farewells = Object.fromEntries(Object.keys(content.chronicle.farewells).map((id) => [id, `${id} 的告别`]));
  const result = validateChronicle({
    title: '这是一段远远超过十二个字限制的纪念册标题',
    foreword: '第888天，发生了事实清单里没有的事。',
    poem: ['只有三行', '第二行', '第三行'],
    farewells: { ...farewells, li: 'x'.repeat(41) },
    stone: ['楼记得', 'x'.repeat(13)],
  }, state, content);
  assert.equal(result.chronicle.title, content.chronicle.title);
  assert.equal(result.chronicle.preface, content.chronicle.preface);
  assert.equal(result.chronicle.poem, content.chronicle.poem);
  assert.equal(result.chronicle.farewells.li, content.chronicle.farewells.li);
  assert.equal(result.chronicle.farewells.chen, 'chen 的告别');
  assert.ok(result.stoneCandidates.includes('楼记得'));
  assert.equal(result.stoneCandidates.length, 3);
});

test('合法 AI 文本保留，事实中的天数可用', () => {
  const { state, content } = fixture();
  const result = validateChronicle({
    title: '雨季里的楼',
    foreword: '第147天，你让大家停工防台。楼记得。',
    poem: ['雨落在塔吊上', '灯亮在模板边', '对讲机里说收工', '楼一层一层长高'],
    farewells: Object.fromEntries(Object.keys(content.chronicle.farewells).map((id) => [id, `${id}：保重。`])),
    stone: ['风雨之后', '楼记得', '一层一层'],
  }, state, content);
  assert.equal(result.chronicle.title, '《雨季里的楼》');
  assert.match(result.chronicle.preface, /第147天/);
  assert.equal(result.chronicle.poem.split('\n').length, 4);
  assert.equal(result.chronicle.template, false);
  assert.deepEqual(result.stoneCandidates, ['风雨之后', '楼记得', '一层一层']);
});

test('离线生成不等待，纪念册完整且题字候选为三条', async () => {
  const { state, content } = fixture();
  const result = await generateChronicle(state, content);
  assert.equal(result.online, false);
  assert.equal(result.chronicle, content.chronicle);
  assert.equal(result.stoneCandidates.length, 3);
  assert.equal(offlineStoneCandidates(state, content).length, 3);
});

test('校石题字去 HTML、限十二字并过滤敏感词', () => {
  assert.deepEqual(validateStone('<b>楼记得</b>'), { ok: true, text: '楼记得' });
  assert.equal(validateStone('一'.repeat(13)).code, 'length');
  assert.equal(validateStone('妈的').code, 'banned');
});

test('校石最多保存十二条并保留本局信息', () => {
  const { state, content } = fixture();
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) || null, setItem: (k, v) => data.set(k, v) };
  for (let i = 0; i < 14; i++) {
    const result = saveStone(state, `题字${i}`, { storage, date: '2026-11-26', content });
    assert.equal(result.ok, true);
  }
  const stones = readStones(storage);
  assert.equal(stones.length, 12);
  assert.equal(stones[0].text, '题字13');
  assert.equal(stones[0].days, 930);
  assert.equal(stones[0].grade, content.grade);
  assert.equal(stones[0].ending, content.result.id);
});
