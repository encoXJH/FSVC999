export function showCredits(text, { duration = 90000 } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('section');
    overlay.id = 'credits-screen';
    overlay.className = 'credits-screen';
    const track = document.createElement('pre');
    track.className = 'credits-track';
    track.textContent = text;
    const hint = document.createElement('div');
    hint.className = 'credits-hint';
    hint.textContent = '按住空格加速 · 完整播放后进入评分';
    overlay.append(track, hint);
    document.body.appendChild(overlay);

    let fast = false;
    let done = false;
    let position = window.innerHeight * 0.82;
    let last = performance.now();
    const setFast = (value) => { fast = value; };
    const keyDown = (e) => {
      if (e.code === 'Space') { e.preventDefault(); setFast(true); }
    };
    const keyUp = (e) => { if (e.code === 'Space') setFast(false); };
    document.addEventListener('keydown', keyDown);
    document.addEventListener('keyup', keyUp);
    hint.addEventListener('pointerdown', () => setFast(true));
    document.addEventListener('pointerup', () => setFast(false));

    function frame(now) {
      if (done) return;
      const dt = Math.min(100, now - last);
      last = now;
      const distance = window.innerHeight * 0.82 + track.offsetHeight + 80;
      position -= dt * (distance / duration) * (fast ? 6 : 1);
      track.style.transform = `translate(-50%, ${position}px)`;
      if (position < -track.offsetHeight - 60) {
        done = true;
        overlay.classList.add('credits-finished');
        setTimeout(() => {
          document.removeEventListener('keydown', keyDown);
          document.removeEventListener('keyup', keyUp);
          overlay.remove();
          resolve();
        }, 3000);
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
