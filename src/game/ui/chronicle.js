import { ECHO_TEXT } from '../data/echo-trial.js';
import { SCHOOL } from '../data/campus.js';
import { NPCS } from '../data/npcs.js';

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
  ctx.fillText(`${content.days} 天 · 评级 ${content.grade}`, 540, 1700);
  ctx.font = '26px "Noto Serif SC", serif';
  ctx.fillStyle = '#f3c873';
  ctx.fillText(SCHOOL.name, 540, 1762, 900);
  ctx.font = '24px "Noto Serif SC", serif';
  ctx.fillStyle = 'rgba(232,228,216,.6)';
  ctx.fillText('999天：一座校园的诞生', 540, 1830);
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

export function appendTermFacts(container, facts) {
  const list = el('ul', 'chronicle-term-facts');
  for (const fact of facts) list.appendChild(el('li', '', ECHO_TEXT.factLine.replace('{day}', fact.day).replace('{text}', () => fact.text)));
  container.appendChild(list);
}

export function showChronicleBook(container, content, done, { completeLabel = '播放片尾字幕', closeLabel } = {}) {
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
      body.appendChild(el('div', 'ending-kicker', `竣工纪念册 · ${SCHOOL.name} · 本局记录`));
      body.appendChild(el('h1', 'ending-title', book.title));
      body.appendChild(el('div', 'chronicle-cover-meta', `${content.days} 天 · 评级 ${content.grade}`));
    } else if (index === 1) {
      body.appendChild(el('h2', 'chronicle-section-title', '前言'));
      body.appendChild(el('p', 'chronicle-preface', book.preface));
      if (content.termFacts?.length) {
        body.appendChild(el('h3', 'chronicle-section-title', ECHO_TEXT.entries));
        appendTermFacts(body, content.termFacts);
      }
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
    if (closeLabel && index !== 3) nav.appendChild(navButton(closeLabel, done));
    if (index > 0) nav.appendChild(navButton('上一页', () => { index--; render(); }));
    nav.appendChild(navButton(index === 3 ? completeLabel : '下一页', () => {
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
