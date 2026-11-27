// src/game/ui/title.js — 标题画面（本地视频背景，失败时回退实时 3D）
import { FILM_TEXT, START_TEXT } from '../data/text.js';
import { attachTitleFilm } from './title-film.js';
const TITLE_VIDEO = '/assets/game/video/home.mp4';

export function showTitle({ hasSave = false, shouldConfirmNew = () => hasSave, stones = [], saveError = '', chapters = [], onSettings, onFilmChange, whenSceneReady } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'title-screen';
    overlay.classList.add('title-poster');
    const video = document.createElement('video');
    video.className = 'title-bg-video';
    video.src = TITLE_VIDEO;
    video.muted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('aria-hidden', 'true');
    overlay.appendChild(video);
    const content = document.createElement('div');
    content.className = 'title-content';
    content.style.cssText = 'box-sizing:border-box;min-height:100%;padding:28px 16px;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;z-index:1;';
    overlay.appendChild(content);
    const title = document.createElement('div');
    title.textContent = '999天';
    title.style.cssText = 'font-size:clamp(56px,8vw,88px);letter-spacing:.12em;text-shadow:0 4px 24px #000;';
    const subtitle = document.createElement('div');
    subtitle.textContent = '一座校园的诞生';
    subtitle.style.cssText = 'font-size:clamp(20px,2.1vw,28px);letter-spacing:.25em;margin:8px 0 28px;text-shadow:0 2px 12px #000;';
    content.append(title, subtitle);

    const stone = document.createElement('div');
    stone.style.cssText = 'min-height:32px;margin-bottom:20px;color:#eee;font-size:18px;text-align:center;text-shadow:0 2px 8px #000;';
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
    buttons.style.cssText = 'display:flex;flex-direction:column;flex-shrink:0;gap:10px;width:min(240px,80vw);';
    content.appendChild(buttons);
    const addButton = (text, fn, primary = false) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.className = primary ? 'title-button primary' : 'title-button';
      b.addEventListener('click', fn);
      buttons.appendChild(b);
      return b;
    };
    function newGame(skipTutorial) {
      if (shouldConfirmNew() && !window.confirm(START_TEXT.confirmReplace)) return;
      finish({ action: 'start', skipTutorial });
    }
    if (hasSave) addButton('继续', () => finish({ action: 'continue' }), true);
    addButton('开始建设', () => newGame(false), !hasSave);
    addButton('跳过教程并开始', () => newGame(true));
    addButton('设置', () => onSettings?.());
    const chapterList = document.createElement('div');
    chapterList.style.cssText = 'display:none;flex-direction:column;gap:6px;margin-top:2px;padding-top:10px;border-top:1px solid rgba(243,200,115,.35);';
    addButton('评委通道', () => { chapterList.style.display = chapterList.style.display === 'none' ? 'flex' : 'none'; });
    buttons.appendChild(chapterList);
    for (const chapter of chapters) {
      const button = addButton(chapter.name, () => finish({ action: 'chapter', chapter: chapter.id }));
      button.style.fontSize = '15px';
      button.style.padding = '8px 16px';
      chapterList.appendChild(button);
    }
    const film = attachTitleFilm({ overlay, content, video, onChange: onFilmChange,
      onFallback: () => finish({ action: 'film' }),
      resumeBackground: () => { video.play().then(useVideo).catch(startFallback); },
    });
    addButton(FILM_TEXT.watch, (event) => {
      running = false;
      film.open(event.currentTarget);
    });
    addButton('探探学校', () => finish({ action: 'viewer' }));

    document.body.appendChild(overlay);
    document.getElementById('ui').style.display = 'none';
    let running = false, closed = false, fallbackRequested = false;
    let videoPlaying = false;
    let start = performance.now();
    let lastEnvironmentStep = -1;
    function frame(now) {
      if (!running) return;
      const t = ((now - start) / 1000) % 27;
      const environmentStep = Math.floor((now - start) / 250);
      if (environmentStep !== lastEnvironmentStep) {
        lastEnvironmentStep = environmentStep;
        window.renderAt(t, true, true, true);
      } else window.renderAt(t, true, false, true);
      requestAnimationFrame(frame);
    }
    function startFallback() {
      if (closed || running || videoPlaying || fallbackRequested || film.active) return;
      fallbackRequested = true;
      Promise.resolve(whenSceneReady).then(() => {
        fallbackRequested = false;
        if (closed || videoPlaying || film.active) return;
        overlay.classList.remove('title-poster');
        running = true;
        start = performance.now();
        requestAnimationFrame(frame);
      }, () => {});
    }
    const useVideo = () => {
      if (closed) return;
      video.classList.add('playing');
      videoPlaying = true;
      running = false;
    };
    video.addEventListener('error', () => { video.classList.remove('playing'); videoPlaying = false; startFallback(); });
    video.play().then(useVideo).catch(startFallback);
    const fallbackTimer = setTimeout(startFallback, 2500);

    function finish(choice) {
      closed = true;
      clearTimeout(fallbackTimer);
      running = false;
      videoPlaying = false;
      video.pause();
      video.removeAttribute('src');
      video.load();
      clearInterval(stoneTimer);
      overlay.remove();
      resolve(choice);
    }
  });
}
