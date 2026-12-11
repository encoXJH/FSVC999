// src/game/ui/title.js — 游戏主页与显式的影片入口
import { ECHO_CHAPTER, ECHO_TEXT } from '../data/echo-trial.js';
import { FILM_TEXT, START_TEXT, JUDGE_ENTRY_TEXT } from '../data/text.js';
import { TITLE_TEXT } from '../data/campus.js';
import { JUDGE_CHAPTER } from '../data/judge-chapter.js';
import { attachTitleFilm } from './title-film.js';
import { createChapterPicker } from './title-chapters.js';
const ORIGINAL_FILM = '/assets/game/video/home.mp4';

export function showTitle({ hasSave = false, shouldConfirmNew = () => hasSave, stones = [], saveError = '', chapters = [], onSettings, onFilmChange } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'title-screen';
    const video = document.createElement('video');
    video.className = 'title-film-video';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'none';
    video.setAttribute('aria-hidden', 'true');
    overlay.appendChild(video);
    const content = document.createElement('div');
    content.className = 'title-content';

    overlay.appendChild(content);
    const title = document.createElement('div');
    title.textContent = '999天';
    title.className = 'title-heading';
    const subtitle = document.createElement('div');
    subtitle.textContent = '一座校园的诞生';
    subtitle.className = 'title-subheading';
    const tagline = document.createElement('div');
    tagline.className = 'title-tagline';
    tagline.textContent = START_TEXT.tagline;

    const school = document.createElement('div');
    school.className = 'title-school';
    school.textContent = TITLE_TEXT.school;
    content.append(title, subtitle, school, tagline);

    const stone = document.createElement('div');
    stone.className = 'title-stone';
    const stoneTexts = stones.length ? stones.map((s) => s.text) : ['楼记得'];
    let stoneIndex = 0;
    stone.textContent = `校石题字 · ${stoneTexts[0]}`;
    const stoneTimer = setInterval(() => { stoneIndex = (stoneIndex + 1) % stoneTexts.length; stone.textContent = `校石题字 · ${stoneTexts[stoneIndex]}`; }, 3500);
    content.appendChild(stone);
    if (saveError) {
      const error = document.createElement('div');
      error.className = 'title-save-error';
      error.textContent = saveError;
      content.appendChild(error);
    }

    const buttons = document.createElement('div');
    buttons.className = 'title-actions';
    content.appendChild(buttons);
    const addButton = (text, fn, primary = false, parent = buttons) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.className = primary ? 'title-button primary' : 'title-button';
      b.addEventListener('click', fn);
      parent.appendChild(b);
      return b;
    };
    function newGame() {
      if (shouldConfirmNew() && !window.confirm(START_TEXT.confirmReplace)) return;
      finish({ action: 'start' });
    }
    if (hasSave) addButton('继续', () => finish({ action: 'continue' }), true);
    addButton(START_TEXT.standard, newGame, !hasSave);
    // 评委章节（T24）：一张独立的入口卡；从第 1 天新开一局，不读存档
    buttons.appendChild(createJudgeEntry((chapter) => finish({ action: 'chapter', chapter })));
    if (chapters.some((chapter) => chapter.id === ECHO_CHAPTER.id)) {
      const feature = createFeaturedChapter((chapter) => finish({ action: 'chapter', chapter }));
      buttons.appendChild(feature);
    }
    const secondary = document.createElement('div');
    secondary.className = 'title-secondary';
    buttons.appendChild(secondary);
    addButton('设置', () => onSettings?.(), false, secondary);
    const film = attachTitleFilm({ overlay, content, video, src: ORIGINAL_FILM, onChange: onFilmChange,
      onFallback: () => finish({ action: 'film' }),
    });
    addButton(FILM_TEXT.watch, (event) => film.open(event.currentTarget), false, secondary);
    addButton('探探学校', () => finish({ action: 'viewer' }), false, secondary);
    if (chapters.length) secondary.appendChild(createChapterPicker(overlay, chapters, (chapter) => finish({ action: 'chapter', chapter })));

    document.body.appendChild(overlay);
    document.getElementById('ui').style.display = 'none';
    function finish(choice) {
      clearInterval(stoneTimer);
      overlay.remove();
      resolve(choice);
    }
  });
}

export function createJudgeEntry(onSelect) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'title-feature judge-entry';
  card.setAttribute('aria-label', `${JUDGE_ENTRY_TEXT.kicker}：${JUDGE_ENTRY_TEXT.name}`);
  const field = (className, text) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
  };
  const arrow = field('title-feature-arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  card.append(field('title-feature-kicker', JUDGE_ENTRY_TEXT.kicker), field('title-feature-name', JUDGE_ENTRY_TEXT.name),
    field('title-feature-note', JUDGE_ENTRY_TEXT.note), arrow);
  card.addEventListener('click', () => onSelect(JUDGE_CHAPTER.id));
  return card;
}

export function createFeaturedChapter(onSelect) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'title-feature';
  card.setAttribute('aria-label', `${ECHO_TEXT.recommended}：${ECHO_CHAPTER.name}`);
  const field = (className, text) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
  };
  const arrow = field('title-feature-arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  card.append(field('title-feature-kicker', ECHO_TEXT.recommended), field('title-feature-name', ECHO_CHAPTER.name),
    field('title-feature-note', ECHO_TEXT.preview), arrow);
  card.addEventListener('click', () => onSelect(ECHO_CHAPTER.id));
  return card;
}
