// src/game/ui/title.js — 标题画面（背景循环影片 0–27 秒）
export function showTitle(core, { hasSave = false, stones = [], saveError = '', chapters = [], onSettings } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'title-screen';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(4,8,12,.28);font-family:var(--serif);color:#f3c873;';
    const title = document.createElement('div');
    title.textContent = '999天';
    title.style.cssText = 'font-size:88px;letter-spacing:.12em;text-shadow:0 4px 24px #000;';
    const subtitle = document.createElement('div');
    subtitle.textContent = '一座校园的诞生';
    subtitle.style.cssText = 'font-size:28px;letter-spacing:.35em;margin:8px 0 46px;text-shadow:0 2px 12px #000;';
    overlay.append(title, subtitle);

    const stone = document.createElement('div');
    stone.style.cssText = 'min-height:32px;margin-bottom:28px;color:#eee;font-size:18px;text-shadow:0 2px 8px #000;';
    const stoneTexts = stones.length ? stones.map((s) => s.text) : ['楼记得'];
    let stoneIndex = 0;
    stone.textContent = `校石题字 · ${stoneTexts[0]}`;
    const stoneTimer = setInterval(() => { stoneIndex = (stoneIndex + 1) % stoneTexts.length; stone.textContent = `校石题字 · ${stoneTexts[stoneIndex]}`; }, 3500);
    overlay.appendChild(stone);
    if (saveError) {
      const error = document.createElement('div');
      error.className = 'title-save-error';
      error.textContent = saveError;
      overlay.appendChild(error);
    }

    const buttons = document.createElement('div');
    buttons.style.cssText = 'display:flex;flex-direction:column;gap:12px;width:240px;';
    overlay.appendChild(buttons);
    const addButton = (text, fn, primary = false) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.style.cssText = `padding:12px 20px;border:1px solid #f3c873;background:${primary ? 'rgba(243,200,115,.25)' : 'rgba(8,12,18,.65)'};color:#f3c873;font:18px var(--serif);cursor:pointer;`;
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
    chapterList.style.cssText = 'display:none;flex-direction:column;gap:8px;margin-top:4px;padding-top:12px;border-top:1px solid rgba(243,200,115,.35);';
    addButton('评委通道', () => { chapterList.style.display = chapterList.style.display === 'none' ? 'flex' : 'none'; });
    buttons.appendChild(chapterList);
    for (const chapter of chapters) {
      const button = addButton(chapter.name, () => finish({ action: 'chapter', chapter: chapter.id }));
      button.style.fontSize = '15px';
      button.style.padding = '8px 16px';
      chapterList.appendChild(button);
    }
    addButton('观看原片', () => { location.href = '?mode=film'; });

    document.body.appendChild(overlay);
    document.getElementById('ui').style.display = 'none';
    let running = true;
    let start = performance.now();
    function frame(now) {
      if (!running) return;
      const t = ((now - start) / 1000) % 27;
      window.renderAt(t, true, true, true);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    function finish(choice) {
      running = false;
      clearInterval(stoneTimer);
      overlay.remove();
      resolve(choice);
    }
  });
}
