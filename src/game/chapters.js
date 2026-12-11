// src/game/chapters.js — 游戏章节按施工阶段划分，原片镜头按此刻的施工状态选段（纯函数，不碰 DOM、Three.js、时钟）
// 章名、镜头时间段和字幕取自原片 timeline.js；施工状态取自 state（只读）。
import * as TL from '../timeline.js';
import { PACKAGES } from './data/packages.js';
import { GAME_CHAPTERS, INTERLUDES, CHAPTER_CAPTIONS } from './data/campus.js';

const FILM = new Map(TL.CHAPTERS.map((chapter) => [chapter.no, chapter]));

// t0 / t1 是这一段在原片里的起止秒数，原片镜头按它取镜头和配乐
const withFilm = (item) => Object.freeze({ ...item, t0: FILM.get(item.film).t0, t1: FILM.get(item.film).t1 });
export const CHAPTERS = Object.freeze(GAME_CHAPTERS.map(withFilm));
export const INTERLUDE_LIST = Object.freeze(Object.fromEntries(Object.entries(INTERLUDES).map(([key, item]) => [key, withFilm(item)])));

// 各施工阶段属于第几章（0 起）：开挖和基础是第 2 章，主体（含网架）第 3 章，外装第 4 章，室外第 5 章
const CHAPTER_OF_PHASE = Object.freeze({ EX: 1, FD: 1, ST: 2, TR: 2, FA: 3, OUT: 4 });
const BUILDING_PACKAGES = Object.keys(PACKAGES).filter((id) => id !== 'P01' && id !== 'P15' && id !== 'P16');
const PHASES_IN_ORDER = ['EX', 'FD', 'ST', 'FA', 'OUT'];

function phaseOf(state, id) {
  const pkg = state.packages[id];
  if (!pkg) return null;
  if (pkg.doneDay) return 'OUT';
  const phase = PACKAGES[id].phases[pkg.phaseIdx];
  return phase === 'SITE' ? null : phase;
}

// 此刻工地处在第几章（0 起）：看正在干的工程包最多的是哪个阶段，并列时取靠后的。
// 只回答"工地现在主要在干什么"，不预测后面。调用方（界面）负责"只进不退"：阶段会随包完工而回摆，章节卡不跟着回摆。
export function chapterIndex(state) {
  if (!state.packages.P01?.doneDay) return 0;
  const counts = { EX: 0, FD: 0, ST: 0, FA: 0, OUT: 0 };
  for (const [id, def] of Object.entries(PACKAGES)) {
    const pkg = state.packages[id];
    if (!pkg || pkg.doneDay || !pkg.startDay || id === 'P01') continue;
    const phase = def.phases[pkg.phaseIdx];
    if (Object.hasOwn(counts, phase)) counts[phase === 'TR' ? 'ST' : phase]++;
  }
  let lead = null;
  for (const phase of PHASES_IN_ORDER) if (counts[phase] > 0 && (lead === null || counts[phase] >= counts[lead])) lead = phase;
  if (lead !== null) return CHAPTER_OF_PHASE[lead];
  // 没有在干的包（都在等验收、停工，或还没开工）：取楼栋走到过的最远阶段；楼都盖完了就是最后一章
  let furthest = 1;
  for (const id of BUILDING_PACKAGES) {
    const phase = phaseOf(state, id);
    if (phase) furthest = Math.max(furthest, CHAPTER_OF_PHASE[phase]);
  }
  return furthest;
}

// 章节只进不退：工地的主要阶段会随包完工而回摆（多数在干的包从外装变回主体），章节卡不跟着回摆。
export function chapterAfter(current, state) {
  return Math.max(current, chapterIndex(state));
}

// 原片镜头此刻放哪一段：先看有没有插曲（钢网架、夜班、等待验收），没有就放当前这一章。
// chapter 由调用方给（界面记着"只进不退"的章节）；不给就按此刻的施工状态算。
// 夜景插曲看的是"有没有开夜班"，不是"今天是不是夜景日"：镜头里的光影取自原片那一段。
export function filmSegment(state, chapter = chapterIndex(state)) {
  const gym = state.packages.P12;
  if (gym && !gym.doneDay && PACKAGES.P12.phases[gym.phaseIdx] === 'TR') return INTERLUDE_LIST.truss;
  if (Object.keys(PACKAGES).every((id) => state.packages[id]?.doneDay)) return INTERLUDE_LIST.completion;
  if (state.policies.shift === 'night') return INTERLUDE_LIST.night;
  return CHAPTERS[chapter];
}

// 这一段在原片里的字幕和竖排标语（按原片时间，裁到本段范围内）。
// 原片没有字幕的段落，用 data/campus.js 里的那一句。
export function chapterLines(item) {
  const within = (line) => line.t1 > item.t0 && line.t0 < item.t1;
  const clip = (line) => ({ ...line, t0: Math.max(line.t0, item.t0), t1: Math.min(line.t1, item.t1) });
  const captions = TL.CAPTIONS.filter(within).map(clip);
  const slogans = TL.SLOGANS.filter(within).map(clip);
  if (!captions.length && CHAPTER_CAPTIONS[item.film]) {
    const own = CHAPTER_CAPTIONS[item.film];
    captions.push({ t0: item.t0 + 1.6, t1: Math.min(item.t1 - 0.2, item.t0 + 6.4), zh: own.zh, en: own.en });
  }
  return { captions, slogans };
}
