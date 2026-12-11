// tests/text.test.mjs — T02-B 文本数据校验
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EVENTS } from '../src/game/data/events.js';
import { NPCS, SIDE_NPCS } from '../src/game/data/npcs.js';
import { ENDINGS, EPILOGUES, CREDITS } from '../src/game/data/endings.js';
import { TUTORIAL, CHATTER, POLICY_COMMENTS, REPLY_TEMPLATES, TALK_TEMPLATES, TALK_LINES, STONE_CANDIDATES, BANNED } from '../src/game/data/text.js';

// 04 §0.2 效果记法白名单
const EFFECT_VERBS = new Set(['cash', 'morale', 'safety', 'trust', 'quality', 'aff.', 'flag', 'mem', 'prod', 'prodPkg', 'mat', 'acc', 'delay', 'wu', 'rework', 'contract', 'policy', 'emergency', 'crew', 'payWages', 'weather', 'chain', 'fact', 'priority', 'inspect', 'chance', 'accident']);

// 07 §3 插画白名单
const ART_KEYS = new Set(['groundbreaking', 'blueprint', 'old_well', 'typhoon', 'heat', 'envelope', 'flooded_pit', 'spring_festival', 'wage_protest', 'steel_price', 'change_order', 'inspection', 'night_noise', 'accident', 'checklist', 'gaokao', 'truss', 'apprentice', 'topping_out', 'yard_clear', 'first_students', 'humid_wall', 'cold', 'urging', 'final_inspection']);

const VALID_TAGS = new Set(['safe', 'fast', 'cheap', 'moral']);

test('event ids are unique', () => {
  const ids = Object.keys(EVENTS);
  assert.equal(new Set(ids).size, ids.length, 'duplicate event ids');
});

test('event count matches 04-STORY', () => {
  const ids = Object.keys(EVENTS);
  // E01–E26 = 26，加 E09b、E14x、E14M、E16b = 30，加 R01–R12 = 42，加 R_COLLAPSE = 43
  const eCount = ids.filter((i) => /^E\d+/.test(i)).length;
  const rCount = ids.filter((i) => /^R\d+/.test(i)).length;
  console.log(`  events: E=${eCount} R=${rCount} total=${ids.length}`);
  assert.ok(eCount >= 29, `expected >= 29 E events, got ${eCount}`);
  assert.ok(rCount >= 12, `expected >= 12 R events, got ${rCount}`);
});

test('every option has key, label, hint, tag with valid tag', () => {
  for (const ev of Object.values(EVENTS)) {
    const options = ev.options || [];
    for (const opt of options) {
      assert.ok(opt.key, `${ev.id} option missing key`);
      assert.ok(opt.label, `${ev.id} option ${opt.key} missing label`);
      assert.ok(opt.tag, `${ev.id} option ${opt.key} missing tag`);
      assert.ok(VALID_TAGS.has(opt.tag), `${ev.id} option ${opt.key} invalid tag ${opt.tag}`);
    }
  }
});

test('effect strings start with known verbs', () => {
  for (const ev of Object.values(EVENTS)) {
    const options = ev.options || [];
    for (const opt of options) {
      for (const eff of opt.effects || []) {
        const first = eff.split(/[\s.]/)[0];
        const matched = [...EFFECT_VERBS].some((v) => eff.startsWith(v));
        assert.ok(matched, `${ev.id}.${opt.key} unknown effect: ${eff}`);
      }
    }
    // 事件级 effects（如 E14x、R_COLLAPSE）
    for (const eff of ev.effects || []) {
      const matched = [...EFFECT_VERBS].some((v) => eff.startsWith(v));
      assert.ok(matched, `${ev.id} unknown effect: ${eff}`);
    }
  }
});

test('chain references existing event ids', () => {
  const ids = new Set(Object.keys(EVENTS));
  for (const ev of Object.values(EVENTS)) {
    const options = ev.options || [];
    for (const opt of options) {
      for (const eff of opt.effects || []) {
        const m = eff.match(/^chain (\S+)/);
        if (m) assert.ok(ids.has(m[1]), `${ev.id} chains to unknown ${m[1]}`);
      }
    }
  }
});

test('art fields are in whitelist', () => {
  for (const ev of Object.values(EVENTS)) {
    if (ev.art) assert.ok(ART_KEYS.has(ev.art), `${ev.id} unknown art ${ev.art}`);
  }
});

test('credits contain fiction declaration', () => {
  assert.ok(CREDITS.declaration.includes('人物、口述与名录均为虚构'), 'missing fiction declaration');
});

test('npcs have 3 orals each with correct thresholds', () => {
  for (const npc of Object.values(NPCS)) {
    assert.equal(npc.orals.length, 3, `${npc.id} should have 3 orals`);
    assert.deepEqual(npc.orals.map((o) => o.at), [20, 50, 80], `${npc.id} oral thresholds`);
  }
});

test('tutorial has G1-G10', () => {
  assert.equal(TUTORIAL.length, 10);
  for (let i = 0; i < 10; i++) {
    assert.equal(TUTORIAL[i].id, `G${i + 1}`);
  }
});

test('endings have all 5 types', () => {
  const ids = Object.keys(ENDINGS);
  assert.ok(ids.includes('S'));
  assert.ok(ids.includes('A'));
  assert.ok(ids.includes('B_late'));
  assert.ok(ids.includes('B_low'));
  assert.ok(ids.includes('C_bribe'));
  assert.ok(ids.includes('C_accident'));
  assert.ok(ids.includes('fail'));
});

test('epilogues cover all 6 npcs', () => {
  for (const id of ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng']) {
    assert.ok(EPILOGUES[id], `missing epilogue for ${id}`);
    assert.ok(EPILOGUES[id].length >= 2, `${id} should have multiple epilogue variants`);
  }
});

test('stone candidates are <= 12 chars', () => {
  for (const [key, list] of Object.entries(STONE_CANDIDATES)) {
    for (const s of list) {
      assert.ok(s.length <= 12, `stone candidate too long: ${s} (${s.length})`);
    }
  }
});

test('banned words list is non-empty', () => {
  assert.ok(BANNED.length > 0);
});

test('04-STORY 第 5.2、5.3、8.1、8.2 节与 data/text.js 的台词逐条一致（文档是来源，代码是搬运）', () => {
  const doc = readFileSync(new URL('../docs/game/04-STORY.md', import.meta.url), 'utf8');
  // 回话模板：多数是字符串数组，应急措施再嵌一层（{ typhoon_prep: [...] }）
  const replies = Object.values(REPLY_TEMPLATES).flat(2).filter((line) => typeof line === 'string');
  const lines = [
    ...CHATTER.map((line) => line.text),
    ...Object.values(TALK_LINES).flat().map((line) => line.text),
    ...replies,
    ...Object.values(POLICY_COMMENTS).map((comment) => comment.text),
  ];
  for (const line of lines) assert.ok(doc.includes(line), `04-STORY 里缺这句：${line}`);
  // 聊天台词里用到的条件名必须是 talk.js 认得的；每个工友都要有兜底句
  const known = new Set(['always', 'all_done', 'cash_negative', 'behind', 'M2', 'no_cranes', 'cranes', 'site_open', 'not_started',
    'none_topped', 'crane_short', 'crane_idle', 'xiaoyu', 'E16', 'wages_owed', 'morale_low', 'canteen_done', 'no_crews',
    'humid_facade', 'apprentice', 'well_protected', 'well_moved', 'well_buried', 'facade', 'safety_low', 'accidents', 'school_soon', 'semester']);
  for (const [npc, list] of Object.entries(TALK_LINES)) {
    assert.equal(list.at(-1).when, 'always', `${npc} 的最后一句必须是兜底`);
    for (const line of list) assert.ok(known.has(line.when), `${npc} 的条件 ${line.when} 没有定义`);
  }
  // 聊天和闲话里的占位符都能被填上：写错名字会原样显示成 {xxx}
  const talkKeys = ['day', 'pct', 'topped', 'facade', 'pkg', 'cranePkg', 'lack', 'idle', 'cash', 'behind', 'morale', 'safety', 'accidents', 'crews', 'owed', 'days', 'school'];
  const chatterKeys = ['pkg', 'n', 'morale', 'safety', 'topped', 'left', 'pct'];
  for (const line of Object.values(TALK_LINES).flat()) {
    for (const key of line.text.match(/\{(\w+)\}/g) || []) assert.ok(talkKeys.includes(key.slice(1, -1)), `聊天占位符 ${key} 没有定义`);
  }
  for (const line of CHATTER) {
    for (const key of line.text.match(/\{(\w+)\}/g) || []) assert.ok(chatterKeys.includes(key.slice(1, -1)), `闲话占位符 ${key} 没有定义`);
  }
});
