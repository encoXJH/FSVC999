import { NPCS } from '../data/npcs.js';

function el(tag, className, text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function button(text, onClick) {
  const b = el('button', 'ending-button', text);
  b.addEventListener('click', onClick, { once: true });
  return b;
}

// 黑底结局正文，随后展示本卡的模板纪念册。
export function showEnding(content) {
  return new Promise((resolve) => {
    const overlay = el('section', 'ending-screen');
    overlay.id = 'ending-screen';
    const page = el('div', 'ending-page');
    overlay.appendChild(page);
    document.body.appendChild(overlay);

    page.appendChild(el('h1', 'ending-title', content.title));
    const paragraphs = el('div', 'ending-text');
    content.text.split('\n').forEach((line, i) => {
      const p = el('p', '', line);
      p.style.animationDelay = `${i * 0.7}s`;
      paragraphs.appendChild(p);
    });
    page.appendChild(paragraphs);
    page.appendChild(button('翻开竣工纪念册', () => showChronicle(page, content, resolve)));
  });
}

function showChronicle(page, content, resolve) {
  page.replaceChildren();
  page.classList.add('chronicle-page');
  const book = content.chronicle;
  page.appendChild(el('div', 'ending-kicker', book.template ? '竣工纪念册 · 离线模板' : '竣工纪念册'));
  page.appendChild(el('h1', 'ending-title', book.title));
  page.appendChild(el('p', 'chronicle-preface', book.preface));
  page.appendChild(el('blockquote', 'chronicle-poem', book.poem));
  const farewells = el('div', 'chronicle-farewells');
  for (const [npc, text] of Object.entries(book.farewells)) {
    const row = el('div', 'chronicle-farewell');
    row.appendChild(el('strong', '', NPCS[npc]?.call || npc));
    row.appendChild(el('span', '', text));
    farewells.appendChild(row);
  }
  page.appendChild(farewells);
  page.appendChild(button('播放片尾字幕', () => {
    document.getElementById('ending-screen')?.remove();
    resolve();
  }));
}
