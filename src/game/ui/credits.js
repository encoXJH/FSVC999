export function showCredits(text, { duration = 45000 } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('section');
    overlay.id = 'credits-screen';
    overlay.className = 'credits-screen';
    const track = document.createElement('pre');
    track.className = 'credits-track';
    track.textContent = text;
    const hint = document.createElement('div');
    hint.className = 'credits-hint';
    // 按住空格或这一行字加速；点右边的按钮直接跳过
    hint.textContent = '按住空格加速';
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'credits-skip';
    skip.textContent = '跳过片尾';
    overlay.append(track, hint, skip);
    document.body.appendChild(overlay);

    let fast = false;
    let done = false;
    let position = window.innerHeight * 0.82;
    let last = performance.now();
    const setFast = (value) => { fast = value; };
    const keyDown = (e) => {
      if (e.code === 'Space') { e.preventDefault(); setFast(true); }
      // 回车或 Escape 也直接跳过：片尾只是名单和致谢，玩家看了一半想走很常见
      else if (e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); finish(); }
    };
    const keyUp = (e) => { if (e.code === 'Space') setFast(false); };
    const pointerDown = () => setFast(true);
    const pointerUp = () => setFast(false);
    document.addEventListener('keydown', keyDown);
    document.addEventListener('keyup', keyUp);
    hint.addEventListener('pointerdown', pointerDown);
    document.addEventListener('pointerup', pointerUp);
    document.addEventListener('pointercancel', pointerUp);
    skip.addEventListener('click', finish);
    function cleanup() {
      document.removeEventListener('keydown', keyDown);
      document.removeEventListener('keyup', keyUp);
      document.removeEventListener('pointerup', pointerUp);
      document.removeEventListener('pointercancel', pointerUp);
      hint.removeEventListener('pointerdown', pointerDown);
      overlay.remove();
    }
    // 结束：播完或者玩家跳过，都直接进入评分页。
    // 原来播完之后还要黑屏等 3 秒，玩家看到的是"放映结束很久都不跳转"。
    function finish() {
      if (done) return;
      done = true;
      cleanup();
      resolve();
    }

    function frame(now) {
      if (done) return;
      const dt = Math.min(100, now - last);
      last = now;
      const distance = window.innerHeight * 0.82 + track.offsetHeight + 80;
      // 按住空格或提示行时 10 倍速（原来 6 倍）
      position -= dt * (distance / duration) * (fast ? 10 : 1);
      track.style.transform = `translate(-50%, ${position}px)`;
      if (position < -track.offsetHeight - 60) { finish(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
