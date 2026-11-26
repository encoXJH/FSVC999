// src/game/intro.js — 开场倒带（影片 27.5–40 秒，任意键跳过）
export function playIntro(core) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);z-index:70;color:#f3c873;font:22px var(--serif);text-shadow:0 2px 10px #000;text-align:center;pointer-events:none;';
    overlay.innerHTML = '<div>合同工期 999 天</div><div style="font-size:16px;color:#eee;margin-top:10px">2023 年 3 月 1 日，这里还什么都没有</div>';
    document.body.appendChild(overlay);
    document.getElementById('ui').style.display = '';
    let running = true;
    let start = performance.now();
    const done = () => {
      if (!running) return;
      running = false;
      document.removeEventListener('keydown', done);
      document.removeEventListener('pointerdown', done);
      overlay.remove();
      resolve();
    };
    document.addEventListener('keydown', done);
    document.addEventListener('pointerdown', done);
    function frame(now) {
      if (!running) return;
      const t = Math.min(40, 27.5 + (now - start) / 1000);
      window.renderAt(t, true, true, true);
      if (t >= 40) { done(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
