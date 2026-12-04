import { CREDITS } from '../data/endings.js';
import { RESULT_TEXT as T } from '../data/project-results.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createCompletionExit(root, onExit) {
  const button = el('button', 'completion-exit', T.quick);
  button.id = 'completion-exit';
  button.type = 'button';
  button.addEventListener('click', onExit, { once: true });
  root.appendChild(button);
  return button;
}

export function createProjectResults(content, { onBook, quick } = {}) {
  const section = el('section', 'project-results');
  const addImage = (grid, source, label) => {
    const figure = el('figure', 'project-shot');
    const image = el('img', 'project-shot-image');
    image.src = source;
    image.alt = label;
    figure.append(image, el('figcaption', '', label));
    grid.appendChild(figure);
  };
  if (content.comparison) {
    const { before, after } = content.comparison;
    section.append(el('h2', '', T.comparison), el('p', 'project-results-caption', T.matchView));
    const grid = el('div', 'project-shot-grid');
    addImage(grid, before, T.before);
    addImage(grid, after, T.after.replace('{day}', content.days));
    section.appendChild(grid);
  }
  if (content.projectMoments?.length) {
    const events = el('ul', 'project-moments');
    for (const moment of content.projectMoments) events.appendChild(el('li', '', moment));
    section.append(el('h2', '', T.moments), events);
  }
  if (onBook) {
    const book = el('button', 'ending-button project-open-book', T.openBook);
    book.type = 'button';
    book.addEventListener('click', async () => {
      if (book.disabled) return;
      book.disabled = true;
      try { await onBook(); } finally { book.disabled = false; book.focus?.(); }
    });
    section.appendChild(book);
  }
  if (quick) {
    const declaration = el('section', 'project-declaration');
    declaration.appendChild(el('h2', '', T.declaration));
    for (const line of CREDITS.declaration.split('\n').slice(1)) declaration.appendChild(el('p', '', line));
    const credits = el('details', 'project-credits');
    credits.append(el('summary', '', T.credits), el('pre', '', content.credits));
    section.append(declaration, credits);
  }
  return section;
}
