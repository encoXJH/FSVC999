// src/game/intro.js — 成品校园到第 1 天的短开场（任意键跳过）
import { INTRO_TEXT as T, SCHOOL } from './data/campus.js';

export function playIntro(core, audio, onFirstFrame) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'intro-overlay';
    overlay.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);z-index:70;color:#f3c873;font:22px var(--serif);text-shadow:0 2px 10px #000;text-align:center;pointer-events:none;';
    const school = document.createElement('div');
    school.textContent = SCHOOL.line;
    school.style.cssText = 'font-size:14px;letter-spacing:.3em;color:#e8e4d8;margin-bottom:12px';
    const line = document.createElement('div');
    line.textContent = T.contract;
    const sub = document.createElement('div');
    sub.textContent = '项目部，收到请回答。';
    audio?.play('sfx_radio_static.mp3','sfx',.32);
    sub.style.cssText = 'font-size:16px;color:#eee;margin-top:10px';
    overlay.append(school, line, sub);
    document.body.appendChild(overlay);
    const fade = document.createElement('div');
    fade.style.cssText = 'position:fixed;inset:0;z-index:65;background:#000;opacity:0;pointer-events:none;';
    document.body.appendChild(fade);
    const counter = document.getElementById('counter');
    document.getElementById('ui').style.display = '';
    let running = true;
    let start;
    let switched = false;
    window.renderAt(27.5, true, true, true);
    onFirstFrame?.();
    const done = (event) => {
      if (!running) return;
      if (event?.type === 'keydown') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      running = false;
      document.removeEventListener('keydown', done, true);
      document.removeEventListener('pointerdown', done);
      overlay.remove();
      fade.remove();
      resolve();
    };
    document.addEventListener('keydown', done, true);
    document.addEventListener('pointerdown', done);
    function frame(now) {
      if (!running) return;
      start ??= now;
      const elapsed = (now - start) / 1000;
      if (elapsed < 2.4) window.renderAt(27.5 + Math.min(elapsed, 1.5) * 0.5, true, false, true);
      else {
        if (!switched) {
          switched = true;
          sub.textContent = '收到。可以开工。';
          audio?.play('sfx_radio_click.mp3','sfx',.65);
          core.updateScene(1, performance.now() / 1000, { night: 0, siteDay: 1 });
          core.renderer.shadowMap.needsUpdate = true;
        }
        window.renderAt(40, true, false, true);
      }
      counter.style.opacity = 0;
      if (elapsed < 1.2) line.textContent = T.contract;
      else if (elapsed < 2.4) {
        const n = Math.max(1, Math.round(999 - ((elapsed - 1.2) / 1.2) * 998));
        line.textContent = T.rewind.replace('{n}', n);
      } else line.textContent = T.dayOne;
      const opacity = elapsed < 1.2 ? 0 : elapsed < 2.4 ? (elapsed - 1.2) / 1.2 : Math.max(0, 1 - (elapsed - 2.4) / 1.8);
      fade.style.opacity = String(Math.min(1, opacity));
      if (elapsed >= 4.2) { done(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
