// src/game/ui/title.js — 标题画面（本地视频背景，失败时回退实时 3D）
const TITLE_VIDEO = '/assets/game/video/home.mp4';

export function showTitle(core, { hasSave = false, stones = [], saveError = '', chapters = [], onSettings } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'title-screen';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:80;display:block;overflow-y:auto;background:rgba(4,8,12,.38);font-family:var(--serif);color:#f3c873;';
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
      b.style.cssText = `padding:10px 20px;border:1px solid #f3c873;background:${primary ? 'rgba(243,200,115,.25)' : 'rgba(8,12,18,.65)'};color:#f3c873;font:18px var(--serif);cursor:pointer;`;
      b.addEventListener('click', fn);
      buttons.appendChild(b);
      return b;
    };
    let skipTutorial = false;
    addButton('开始建设', () => finish({ action: 'start', skipTutorial }), true);
    if (hasSave) addButton('继续', () => finish({ action: 'continue', skipTutorial }));
    addButton('跳过教程并开始', () => { skipTutorial = true; finish({ action: 'start', skipTutorial }); });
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
    addButton('观看原片', () => finish({ action: 'film' }));
    addButton('探探学校', () => finish({ action: 'viewer' }));

    document.body.appendChild(overlay);
    document.getElementById('ui').style.display = 'none';
    let running = false;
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
      if (running || videoPlaying) return;
      running = true;
      start = performance.now();
      requestAnimationFrame(frame);
    }
    const useVideo = () => { videoPlaying = true; running = false; };
    video.addEventListener('canplay', () => { video.play().then(useVideo).catch(startFallback); });
    video.addEventListener('error', () => { videoPlaying = false; startFallback(); });
    video.play().then(useVideo).catch(() => {});
    setTimeout(startFallback, 2500);

    function finish(choice) {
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
