import { NPCS } from '../data/npcs.js';

export function waitForChronicle(request, fallback) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'chronicle-wait';
    overlay.className = 'chronicle-wait';
    const text = document.createElement('div');
    text.textContent = 'AI 正在为你写纪念册……';
    const skip = document.createElement('button');
    skip.className = 'ending-button';
    skip.textContent = '跳过';
    overlay.append(text, skip);
    document.body.appendChild(overlay);
    let settled = false;
    const timer = setTimeout(() => finish(fallback), 25000);
    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      overlay.remove();
      resolve(result);
    }
    skip.addEventListener('click', () => finish(fallback), { once: true });
    request.then(finish).catch(() => finish(fallback));
  });
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderChronicleImage(content) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#071018';
  ctx.fillRect(0, 0, 1080, 1920);
  const image = await loadImage(content.screenshot);
  if (image) {
    const box = { x: 60, y: 70, w: 960, h: 720 };
    const scale = Math.max(box.w / image.width, box.h / image.height);
    const sw = box.w / scale, sh = box.h / scale;
    ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, box.x, box.y, box.w, box.h);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3c873';
  ctx.font = '52px "Noto Serif SC", serif';
  ctx.fillText(content.chronicle.title, 540, 920, 920);
  ctx.font = '34px "Noto Serif SC", serif';
  content.chronicle.poem.split('\n').forEach((line, i) => ctx.fillText(line, 540, 1030 + i * 68, 900));
  ctx.font = '30px "Noto Serif SC", serif';
  ctx.fillStyle = '#e8e4d8';
  ctx.fillText(`${content.days} 天 · 评级 ${content.grade}`, 540, 1740);
  ctx.font = '24px "Noto Serif SC", serif';
  ctx.fillStyle = 'rgba(232,228,216,.6)';
  ctx.fillText('999天：一座校园的诞生', 540, 1820);
  return canvas;
}

async function downloadImage(content) {
  const canvas = await renderChronicleImage(content);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '竣工纪念册.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function showChronicleBook(container, content, done) {
  container.replaceChildren();
  container.classList.add('chronicle-page');
  const book = content.chronicle;
  const exportButton = document.createElement('button');
  exportButton.className = 'chronicle-export';
  exportButton.textContent = '导出图片';
  exportButton.addEventListener('click', async () => {
    exportButton.disabled = true;
    try { await downloadImage(content); } finally { exportButton.disabled = false; }
  });
  container.appendChild(exportButton);
  const body = document.createElement('div');
  const nav = document.createElement('div');
  nav.className = 'chronicle-nav';
  container.append(body, nav);
  let index = 0;

  function render() {
    body.replaceChildren();
    nav.replaceChildren();
    if (index === 0) {
      body.appendChild(el('div', 'ending-kicker', book.template ? '竣工纪念册 · 离线模板' : '竣工纪念册 · AI 本局生成'));
      body.appendChild(el('h1', 'ending-title', book.title));
      body.appendChild(el('div', 'chronicle-cover-meta', `${content.days} 天 · 评级 ${content.grade}`));
    } else if (index === 1) {
      body.appendChild(el('h2', 'chronicle-section-title', '前言'));
      body.appendChild(el('p', 'chronicle-preface', book.preface));
    } else if (index === 2) {
      body.appendChild(el('h2', 'chronicle-section-title', '给这一局的一首诗'));
      body.appendChild(el('blockquote', 'chronicle-poem', book.poem));
    } else {
      body.appendChild(el('h2', 'chronicle-section-title', '工友告别'));
      const farewells = el('div', 'chronicle-farewells');
      for (const [npc, text] of Object.entries(book.farewells)) {
        const row = el('div', 'chronicle-farewell');
        row.appendChild(el('strong', '', NPCS[npc]?.call || npc));
        row.appendChild(el('span', '', text));
        farewells.appendChild(row);
      }
      body.appendChild(farewells);
    }
    if (index > 0) nav.appendChild(navButton('上一页', () => { index--; render(); }));
    nav.appendChild(navButton(index === 3 ? '播放片尾字幕' : '下一页', () => {
      if (index === 3) { done(); return; }
      index++;
      render();
    }));
  }
  render();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function navButton(text, onClick) {
  const b = document.createElement('button');
  b.className = 'ending-button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
