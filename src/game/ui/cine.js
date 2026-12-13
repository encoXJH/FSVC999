// src/game/ui/cine.js — 影片式的画面文字：章节卡、字幕、竖排标语和原片镜头的底栏。
// 只管显示，不管规则：显示什么由调用方给（文字在 data/campus.js 和原片 timeline.js 里）。
import { CINE_TEXT } from '../data/campus.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createCineOverlay(root, { onCard } = {}) {
  const layer = el('div');
  layer.id = 'cine-overlay';
  layer.setAttribute('aria-hidden', 'true');

  // 章节卡：CHAPTER 03 / 主体结构 / SUPERSTRUCTURE + 一道金线
  const chapter = el('div', 'cine-chapter');
  const chapterNo = el('div', 'no');
  const chapterZh = el('div', 'zh');
  const chapterEn = el('div', 'en');
  const chapterBar = el('div', 'bar');
  chapter.append(chapterNo, chapterZh, chapterEn, chapterBar);

  // 左下角字幕：一行中文 + 一行小字英文
  const caption = el('div', 'cine-caption');
  const captionZh = el('span', 'zh');
  const captionEn = el('small', 'en');
  caption.append(captionZh, captionEn);

  // 右侧竖排标语（校训）
  const slogan = el('div', 'cine-slogan');

  // 原片镜头的底栏，和原片一样：左下是章节，右下是第几天和日期，最下面一条进度线
  const hudL = el('div', 'cine-hud cine-hud-l');
  const hudLNo = el('span', 'no');
  const hudLZh = el('span', 'zh');
  const hudLEn = el('span', 'en');
  hudL.append(hudLNo, hudLZh, hudLEn);
  const hudR = el('div', 'cine-hud cine-hud-r');
  const hudRDay = el('div', 'd');
  const hudRNum = el('b');
  hudRDay.append(hudRNum, el('span', '', ' / 999 天'));
  const hudRDate = el('div', 'm');
  hudR.append(hudRDay, hudRDate);
  const prog = el('div', 'cine-prog');
  const progFill = el('i');
  prog.appendChild(progFill);

  const hint = el('div', 'cine-hint', CINE_TEXT.hint);

  layer.append(chapter, caption, slogan, hudL, hudR, prog, hint);
  root.appendChild(layer);

  // 定时显示（章节卡、事件字幕）到点后自己收起；原片镜头里的字幕由主循环逐帧直接设。
  const timers = { chapter: 0, caption: 0, slogan: 0 };
  const cancel = (key) => { if (timers[key]) { clearTimeout(timers[key]); timers[key] = 0; } };
  const later = (key, fn, ms) => { cancel(key); timers[key] = setTimeout(() => { timers[key] = 0; fn(); }, ms); };
  const show = (node, on) => node.classList.toggle('show', on);
  // 章节卡亮着的几秒里只留它自己：字幕和标语让开（样式在 game.css 的 .card-only）；外部的顶栏标签也一并通知
  const setCardOnly = (on) => { layer.classList.toggle('card-only', on); onCard?.(on); };
  // 原片镜头里这些方法每帧都会被调用：内容没变就不碰 DOM。
  const cache = { caption: null, slogan: null, hud: null };

  const api = {
    el: layer,
    showChapter(item, seconds = 3.6) {
      if (!item) return;
      // 章节卡写 CHAPTER 03；插曲写 INTERLUDE
      chapterNo.textContent = item.kicker || `CHAPTER ${item.no}`;
      chapterZh.textContent = item.zh;
      chapterEn.textContent = item.en;
      show(chapter, false);
      void chapter.offsetWidth;   // 重新触发金线的展开动画：同一张卡连着出两次也能再展开一次
      show(chapter, true);
      setCardOnly(true);
      later('chapter', () => { show(chapter, false); setCardOnly(false); }, seconds * 1000);
    },
    hideChapter() {
      cancel('chapter');
      show(chapter, false);
      setCardOnly(false);
    },
    // 字幕：item 为空就收起。先清掉定时显示留下的定时器。
    setCaption(item) {
      cancel('caption');
      const key = item ? `${item.zh}|${item.en || ''}` : null;
      if (key === cache.caption) return;
      cache.caption = key;
      captionZh.textContent = item?.zh || '';
      captionEn.textContent = item?.en || '';
      captionEn.hidden = !item?.en;
      show(caption, !!item);
    },
    setSlogan(text) {
      cancel('slogan');
      const key = text || null;
      if (key === cache.slogan) return;
      cache.slogan = key;
      // 竖排：原片的标语分两列（"厚德笃行"在右，"励学强技"在左），用" · "分列
      slogan.replaceChildren(...String(text || '').split(' · ').map((column) => el('span', '', column)));
      show(slogan, !!text);
    },
    showCaption(item, seconds = 6) {
      if (!item) return;
      api.setCaption(item);
      later('caption', () => api.setCaption(null), seconds * 1000);
    },
    showSlogan(text, seconds = 6) {
      if (!text) return;
      api.setSlogan(text);
      later('slogan', () => api.setSlogan(null), seconds * 1000);
    },
    setHud({ chapter: item, day, date, progress } = {}) {
      const key = item ? `${item.tag || item.no}|${item.zh}|${day}|${date}|${progress}` : null;
      if (key === cache.hud) return;
      cache.hud = key;
      hudLNo.textContent = item ? (item.tag || item.no) : '';
      hudLZh.textContent = item?.zh || '';
      hudLEn.textContent = item?.en || '';
      hudRNum.textContent = day ? String(day).padStart(3, '0') : '';
      hudRDate.textContent = date || '';
      progFill.style.width = `${Math.max(0, Math.min(100, (progress || 0) * 100))}%`;
    },
    setHint(on) { show(hint, on); },
    // 进出原片镜头：底栏和提示只在原片镜头里显示
    setActive(on) { layer.classList.toggle('active', on); },
    // 事件卡、动手玩法等挡住了画面时，影片文字先让开
    setQuiet(on) { layer.classList.toggle('quiet', on); },
    clear() {
      for (const key of Object.keys(timers)) cancel(key);
      // 缓存一并清掉：收起之后，同样的字幕和标语还能再显示出来
      cache.caption = cache.slogan = cache.hud = null;
      for (const node of [chapter, caption, slogan]) show(node, false);
      setCardOnly(false);
      api.setHud();
    },
  };
  return api;
}
