// src/game/boot.js — 模式路由：game / film / viewer
import { core, startViewer } from '../main.js';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'game';

// 影片实时播放循环：原片是用 playwright 逐帧录的，浏览器里没有播放逻辑，这里补上
async function startFilm() {
  await core.init();
  const loading = document.getElementById('loading');
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 500);

  const TL = window.TL;
  const startT = Number(q.get('t') || 0);
  let t = startT;
  let playing = true;
  let last = performance.now();

  // 显示影片 UI
  document.getElementById('ui').style.display = '';

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { playing = !playing; e.preventDefault(); }
  });

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (playing && t < TL.DURATION) t += dt;
    if (t >= TL.DURATION) { t = TL.DURATION; playing = false; }
    window.renderAt(t, true, true, true);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

async function startGame() {
  // T01 先显示查看器 + 开发中提示；T05-A 接入真正的游戏循环
  await startViewer();
  const tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99;background:rgba(0,0,0,.55);color:#f3c873;padding:4px 12px;border-radius:4px;font:14px/1.5 "Noto Serif SC",serif;pointer-events:none';
  tag.textContent = '游戏模式开发中';
  document.body.appendChild(tag);
}

if (mode === 'viewer') await startViewer();
else if (mode === 'film') await startFilm();
else await startGame();
