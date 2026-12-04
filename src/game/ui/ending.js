import { RESULT_TEXT } from '../data/project-results.js';
import { showChronicleBook } from './chronicle.js';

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
export function showEnding(content, { directBook = false } = {}) {
  return new Promise((resolve) => {
    const overlay = el('section', 'ending-screen');
    overlay.id = 'ending-screen';
    const page = el('div', 'ending-page');
    overlay.appendChild(page);
    document.body.appendChild(overlay);
    if (directBook) { showChronicle(page, content, resolve, true); return; }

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

function showChronicle(page, content, resolve, direct = false) {
  showChronicleBook(page, content, () => {
    document.getElementById('ending-screen')?.remove();
    resolve();
  }, direct ? { completeLabel: RESULT_TEXT.backToResult, closeLabel: RESULT_TEXT.backToResult } : undefined);
}
