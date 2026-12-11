// tests/chapters.test.mjs — 游戏章节、原片镜头选段、校园志数据
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createState } from '../src/game/state.js';
import { PACKAGES } from '../src/game/data/packages.js';
import { BUILDINGS } from '../src/layout.js';
import * as TL from '../src/timeline.js';
import { CHAPTERS, INTERLUDE_LIST, chapterIndex, chapterAfter, filmSegment, chapterLines } from '../src/game/chapters.js';
import { GAME_CHAPTERS, INTERLUDES, PLACES, SCHOOL, MOMENT_CAPTIONS, CHAPTER_CAPTIONS } from '../src/game/data/campus.js';
import { NPCS } from '../src/game/data/npcs.js';
import { runBot } from './helpers/bot.mjs';

const FILM = new Map(TL.CHAPTERS.map((chapter) => [chapter.no, chapter]));
const NPC_IDS = ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng'];

// 把若干工程包摆到指定阶段（phaseIdx 指向 phases 里的那个阶段），默认已开工
function at(state, setup) {
  for (const [id, phase] of Object.entries(setup)) {
    const pkg = state.packages[id];
    pkg.startDay = pkg.startDay || 1;
    pkg.phaseIdx = PACKAGES[id].phases.indexOf(phase);
  }
  return state;
}

function handedOver(state) {
  state.packages.P01.doneDay = 10;
  return state;
}

test('游戏章节：五章，章名取自原片，镜头和配乐用原片对应的章节', () => {
  assert.deepEqual(CHAPTERS.map((chapter) => chapter.no), ['01', '02', '03', '04', '05']);
  for (const chapter of CHAPTERS) {
    const film = FILM.get(chapter.film);
    assert.ok(film, `第 ${chapter.no} 章对应的原片章节 ${chapter.film}`);
    assert.equal(chapter.t0, film.t0);
    assert.equal(chapter.t1, film.t1);
    assert.ok(film.zh.includes(chapter.zh), `第 ${chapter.no} 章的章名"${chapter.zh}"出自原片"${film.zh}"`);
    assert.ok(chapter.en.length > 0);
  }
  // 不照搬原片：钢网架、夜以继日、竣工验收是插曲，不在章节轮换里
  assert.deepEqual(Object.keys(INTERLUDE_LIST), ['truss', 'night', 'completion']);
  for (const item of Object.values(INTERLUDE_LIST)) {
    assert.equal(item.tag, '插曲');
    assert.equal(item.kicker, 'INTERLUDE');
    assert.equal(item.t0, FILM.get(item.film).t0);
    assert.equal(item.t1, FILM.get(item.film).t1);
  }
  assert.equal(GAME_CHAPTERS.length, 5);
  assert.equal(Object.keys(INTERLUDES).length, 3);
});

test('章节按工地正在干的活划分：多数包在哪个阶段就是哪一章，并列取靠后的', () => {
  assert.equal(chapterIndex(createState(1)), 0, '场地还没交：施工准备');
  assert.equal(chapterIndex(handedOver(createState(1))), 1, '场地交了、楼还没动：基坑与基础');
  assert.equal(chapterIndex(at(handedOver(createState(1)), { P02: 'EX', P03: 'FD' })), 1);
  assert.equal(chapterIndex(at(handedOver(createState(1)), { P02: 'ST', P06: 'ST', P07: 'FD' })), 2);
  assert.equal(chapterIndex(at(handedOver(createState(1)), { P02: 'TR', P06: 'ST' })), 2, '网架算在主体里');
  assert.equal(chapterIndex(at(handedOver(createState(1)), { P02: 'ST', P06: 'ST', P07: 'FA', P09: 'FA' })), 3, '主体和外装各两个：取外装');
  assert.equal(chapterIndex(at(handedOver(createState(1)), { P15: 'OUT' })), 4, '室外开工：室外工程');
  const finished = handedOver(createState(1));
  for (const id of Object.keys(PACKAGES)) finished.packages[id].doneDay = 100;
  assert.equal(chapterIndex(finished), 4, '全部完工：最后一章');
  assert.equal(chapterIndex(createState(1)), 0, '只看状态，不改状态');
});

test('章节只进不退：主要阶段回摆时章节不跟着退', () => {
  const state = at(handedOver(createState(1)), { P02: 'FA', P06: 'FA', P07: 'FA', P09: 'ST', P03: 'ST' });
  assert.equal(chapterIndex(state), 3);
  state.packages.P02.doneDay = 50;
  state.packages.P06.doneDay = 50;
  assert.equal(chapterIndex(state), 2, '两栋外装完工后，在干的主体比外装多');
  assert.equal(chapterAfter(3, state), 3);
  assert.equal(chapterAfter(0, state), 2);
});

test('原片镜头选段：钢网架、等待验收、夜班三段插曲优先，其余放当前这一章', () => {
  const state = at(handedOver(createState(1)), { P02: 'ST', P06: 'ST' });
  assert.equal(filmSegment(state).zh, '主体结构');
  assert.equal(filmSegment(state, 3).zh, '外装', '界面记着的章节优先');
  at(state, { P12: 'TR' });
  assert.equal(filmSegment(state).zh, '钢网架吊装');
  const done = handedOver(createState(1));
  for (const id of Object.keys(PACKAGES)) done.packages[id].doneDay = 100;
  assert.equal(filmSegment(done).zh, '竣工验收');
  const night = at(handedOver(createState(1)), { P02: 'ST' });
  night.policies.shift = 'night';
  assert.equal(filmSegment(night).zh, '夜以继日');
  at(night, { P12: 'TR' });
  assert.equal(filmSegment(night).zh, '钢网架吊装', '网架比夜班优先');
});

test('每一段的字幕和竖排标语都落在本段之内；原片有字幕的用原片的', () => {
  for (const item of [...CHAPTERS, ...Object.values(INTERLUDE_LIST)]) {
    const { captions, slogans } = chapterLines(item);
    assert.ok(captions.length >= 1, `${item.zh} 至少有一句字幕`);
    for (const line of [...captions, ...slogans]) {
      assert.ok(line.t0 >= item.t0 && line.t1 <= item.t1 && line.t0 < line.t1, `${item.zh} 的"${line.zh || line.text}"在本段之内`);
    }
  }
  const text = (item) => chapterLines(item).captions.map((line) => line.zh).join(' / ');
  assert.match(text(CHAPTERS[3]), /外架自上而下拆除/);
  assert.match(text(CHAPTERS[4]), /先作材料堆场/);
  assert.match(text(CHAPTERS[2]), /一层一层往上长/);
  const slogans = (item) => chapterLines(item).slogans.map((line) => line.text).join(' / ');
  assert.equal(slogans(CHAPTERS[2]), '百年大计 · 质量第一');
  assert.equal(slogans(CHAPTERS[4]), SCHOOL.motto);
  assert.equal(slogans(CHAPTERS[0]), '');
});

test('校园志数据：16 个工程包一一对应，每条都有说明和落成字幕', () => {
  assert.deepEqual(Object.keys(PLACES).sort(), Object.keys(PACKAGES).sort());
  const planIds = new Set(BUILDINGS.map((building) => building.planId).filter(Boolean));
  for (const [id, place] of Object.entries(PLACES)) {
    assert.equal(place.name, PACKAGES[id].name, `${id} 的名称和工程包一致`);
    assert.ok(place.what && place.forSchool && place.caption?.zh && place.caption?.en, `${id} 的说明齐全`);
    assert.ok([...place.caption.zh].length <= 40, `${id} 的落成字幕太长`);
    if (place.line) assert.ok(NPC_IDS.includes(place.line.speaker) && place.line.text, `${id} 的落成台词`);
    // 总图编号逐个核对：写出来的每个编号都必须是 layout.js 里某栋楼的 planId
    for (const token of place.plan?.match(/[A-Z]-\d+(-\d+)?/g) || []) {
      assert.ok(planIds.has(token), `${id} 的总图编号 ${token} 在 layout.js 里`);
    }
  }
  assert.equal(PLACES.P07.plan, '10 号宿舍楼');
  assert.equal(PLACES.P06.plan, 'B-2-1 ~ B-2-9');
  assert.equal(PLACES.P11.plan, 'D-1');
});

test('校名和校训与三维模型里的文字一致', () => {
  const source = readFileSync(new URL('../src/construction.js', import.meta.url), 'utf8');
  assert.ok(source.includes(`bannerTexture('${SCHOOL.name}'`), '模型里挂着校名');
  assert.ok(source.includes(`'${SCHOOL.motto}'`), '模型里挂着校训');
});

test('台风字幕按防台结果分三句：只有全面防台才是"塔吊都低下了头"', () => {
  assert.match(MOMENT_CAPTIONS.typhoon.full.zh, /塔吊都低下了头/);
  assert.match(MOMENT_CAPTIONS.typhoon.partial.zh, /只降了一半/);
  assert.match(MOMENT_CAPTIONS.typhoon.none.zh, /塔吊还立在风里/);
  for (const id of ['M1', 'M2', 'M3']) assert.ok(MOMENT_CAPTIONS[id]?.zh, `${id} 有字幕`);
  assert.equal(MOMENT_CAPTIONS.M3.slogan, SCHOOL.motto);
});

test('稳健打法的一局里五章依次出现、不回摆，出章时工地确实在干那一章的活', () => {
  const seen = [];
  let last = 0;
  const result = runBot('balanced', 6, 1199, {
    beforeEvents(state) {
      const next = chapterAfter(last, state);
      if (next === last) return;
      last = next;
      const phases = Object.entries(state.packages).filter(([id, pkg]) => !pkg.doneDay && pkg.startDay && id !== 'P01')
        .map(([id, pkg]) => PACKAGES[id].phases[pkg.phaseIdx]);
      seen.push({ no: CHAPTERS[next].no, day: state.day, handed: !!state.packages.P01.doneDay, phases });
    },
  });
  assert.ok(result.completed, '这一局应当竣工');
  assert.deepEqual(seen.map((entry) => entry.no), ['02', '03', '04', '05']);
  assert.ok(seen.every((entry, i) => i === 0 || entry.day > seen[i - 1].day), '出章的日子严格递增');
  assert.ok(seen[0].handed, '第 2 章在场地交接之后');
  assert.ok(seen[1].phases.includes('ST') || seen[1].phases.includes('TR'), '第 3 章出现时有楼在盖主体');
  assert.ok(seen[2].phases.includes('FA'), '第 4 章出现时有楼在外装');
  assert.ok(seen[3].phases.includes('OUT'), '第 5 章出现时室外已开工');
});

test('04-STORY 第 9 节与 data/campus.js 的文字一致（文档是来源，代码是搬运）', () => {
  const doc = readFileSync(new URL('../docs/game/04-STORY.md', import.meta.url), 'utf8');
  assert.ok(doc.includes('## 9. 校园志、影片章节与字幕'), '04-STORY 有第 9 节');
  for (const [id, place] of Object.entries(PLACES)) {
    const row = `| ${id} | ${PACKAGES[id].name} | ${place.what} | ${place.forSchool} | ${place.caption.zh} | ${place.caption.en} |`;
    assert.ok(doc.includes(row), `${id} 在 04-STORY 第 9.5 节的行`);
    if (place.line) assert.ok(doc.includes(`| ${place.line.text}（${NPCS[place.line.speaker].call}） |`), `${id} 的落成台词在第 9.5 节`);
  }
  for (const chapter of GAME_CHAPTERS) {
    assert.ok(doc.includes(`| ${chapter.no} | ${chapter.zh} | ${chapter.en} |`), `第 ${chapter.no} 章在第 9.2 节`);
  }
  for (const item of Object.values(INTERLUDES)) {
    assert.ok(doc.includes(`| ${item.zh} | ${item.en} |`), `插曲"${item.zh}"在第 9.3 节`);
  }
  for (const line of Object.values(CHAPTER_CAPTIONS)) {
    assert.ok(doc.includes(`| ${line.zh} | ${line.en} |`), `字幕"${line.zh}"在第 9.4 节`);
  }
  const moments = Object.values(MOMENT_CAPTIONS).flatMap((item) => (item.zh ? [item] : Object.values(item)));
  for (const item of moments) assert.ok(doc.includes(`| ${item.zh} | ${item.en} |`), `字幕"${item.zh}"在第 9.6 节`);
  assert.ok(doc.includes(SCHOOL.name) && doc.includes(SCHOOL.motto), '校名和校训在第 9.1 节');
});
