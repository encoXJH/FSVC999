import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { buildEnding } from '../src/game/ending.js';
import { achievements } from '../src/game/scoring.js';
import { CREDITS } from '../src/game/data/endings.js';

function strongState(day) {
  const state = createState(7);
  state.milestones.M4 = { done: true, day, onTime: day <= 999 };
  state.metrics.quality = 95;
  state.acc = { moraleSum: 90 * day, days: day };
  state.received = state.contract * 0.97;
  for (const key of Object.keys(state.spent)) state.spent[key] = 0;
  for (const npc of Object.values(state.npcs)) npc.aff = 70;
  return state;
}

test('A 结局在第 999 天使用合同最后一天变体', () => {
  const state = strongState(999);
  const content = buildEnding(state);
  assert.equal(content.result.id, 'A');
  assert.match(content.text, /在合同约定的最后一天/);
  assert.doesNotMatch(content.text, /早了 0 天/);
  assert.doesNotMatch(content.text, /\{\w+\}/);
});

test('失败和重大事故结局保留完整正文及事故日', () => {
  const failed = createState(8);
  failed.phase = 'failed';
  failed.day = 800;
  failed.flags._cashFailDays = 30;
  const fail = buildEnding(failed);
  assert.equal(fail.title, '《未完成的校园》');
  assert.match(fail.text, /第 800 天，资金链断了/);
  assert.match(fail.text, /要不要，再建一次/);

  const accident = strongState(940);
  accident.accidents.major = 1;
  accident.accidents.log.push({ day: 622, level: 'major' });
  const c = buildEnding(accident);
  assert.equal(c.result.variant, 'accident');
  assert.match(c.text, /第 622 天之后/);
});

test('后记支持简写旗标、好感和黄师傅双后记', () => {
  const state = strongState(900);
  state.flags.bribe_exposed = true;
  state.flags.apprentice = true;
  state.flags.well = 'protected';
  state.flags.xiaoyu_enrolled = true;
  state.milestones.M3 = { done: true, day: 920, onTime: false };
  const content = buildEnding(state);
  assert.match(content.epilogues.find((e) => e.npc === 'li').text, /检测报告/);
  assert.match(content.epilogues.find((e) => e.npc === 'chen').text, /临时宿舍/);
  assert.equal(content.epilogues.filter((e) => e.npc === 'huang').length, 2);
  assert.equal(content.epilogues.length, 7);
  assert.ok(content.credits.includes(CREDITS.declaration));
  assert.doesNotMatch(content.credits, /\{\w+\}/);
});

test('成功和失败片尾各有八项制作署名，四人各占两项，工具另列', () => {
  const failed = createState(8);
  failed.phase = 'failed';
  for (const state of [strongState(928), failed]) {
    const { credits } = buildEnding(state);
    const [production, tools] = credits.split('—— 制作 ——\n')[1].split('\n\n—— 技术与工具 ——\n');
    const rows = production.split('\n').map((line) => line.trim().split(/\s{2,}/u));
    assert.equal(rows.length, 8);
    assert.equal(new Set(rows.map(([role]) => role)).size, 8);
    assert.deepEqual(rows.map(([, name]) => name), ['encoX', '许钧泓', '周锦斌', 'her3', 'encoX', '许钧泓', '周锦斌', 'her3']);
    assert.doesNotMatch(tools, /AI 协作开发|Trae \/ Kimi/);
    assert.match(tools, /游戏运行\s+本地规则与纪念册模板/);
    assert.match(tools, /三维引擎\s+three\.js/);
  }
});

test('两类结局的片尾都只保留虚构、模型和天气三条声明', () => {
  const failed = createState(8);
  failed.phase = 'failed';
  for (const state of [strongState(928), failed]) {
    const { credits } = buildEnding(state);
    const declaration = credits.split('—— 关于这部作品 ——\n')[1].split('\n\n—— 制作 ——')[0];
    assert.deepEqual(declaration.split('\n'), [
      '人物、口述与名录均为虚构，谨以此致敬所有建设者。',
      '校园三维模型依据公开影像等资料还原，并非官方测绘成果。',
      '两场台风的名称与日期参考真实年份，其余天气依据福州气候规律生成。',
    ]);
    assert.doesNotMatch(credits, /本作品为参赛作品|无官方关联/u);
  }
});

test('无旗标时使用默认后记，不混用互斥古井变体', () => {
  const content = buildEnding(strongState(900));
  assert.equal(content.epilogues.length, 6);
  assert.equal(content.epilogues.filter((e) => e.npc === 'huang').length, 1);
  assert.match(content.epilogues.find((e) => e.npc === 'huang').text, /黄师傅还在干活/);
});

test('离线纪念册包含前言、诗和六位工友告别语', () => {
  const state = strongState(900);
  state.facts.push({ day: 147, text: '全员防台', w: 5 });
  const book = buildEnding(state).chronicle;
  assert.equal(book.template, true);
  assert.equal(Object.keys(book.farewells).length, 6);
  assert.match(book.preface, /第147天，全员防台/);
  assert.ok(book.poem.length > 30);
  assert.doesNotMatch(book.preface, /\{\w+\}/);
});

test('16 个成就条件全部可判定', () => {
  const state = strongState(850);
  state.milestones.M3 = { done: true, day: 900, onTime: true };
  Object.assign(state.flags, {
    xiaoyu_enrolled: true, well: 'protected', clean_hands: true,
    typhoon1: 'full', typhoon2: 'full', reunion: true, apprentice: true,
  });
  Object.assign(state.stats, {
    typhoonDamage: 0, nightDays: 60, nightAccidentFree: true,
    radioValid: 30, minCash: -6000,
  });
  state.received = state.contract * 1.12;
  for (const npc of Object.values(state.npcs)) npc.talks = 3;
  const unlocked = achievements(state, { stones: ['楼记得'] });
  assert.equal(unlocked.length, 16, unlocked.map((a) => a.key).join(','));
  assert.deepEqual(new Set(unlocked.map((a) => a.key)), new Set([
    'luban', 'zero_accident', 'on_semester', 'xiaoyu', 'well', 'clean_hands',
    'typhoon_x2', 'reunion', 'night_sparks', 'thrifty', 'one_sentence', 'listener',
    'hundred_days', 'comeback', 'master', 'stone',
  ]));
});
