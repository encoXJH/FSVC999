import { CHAPTER_PICKER_TEXT as TEXT } from '../data/text.js';

function node(tag, className, text = '') {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

export function createChapterPicker(host, chapters, onSelect) {
  const trigger = node('button', 'title-chapter-trigger', TEXT.title);
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'title-chapters');

  const dialog = node('dialog', 'title-chapters');
  dialog.id = 'title-chapters';
  dialog.setAttribute('aria-labelledby', 'title-chapters-heading');
  dialog.setAttribute('aria-describedby', 'title-chapters-note');
  const header = node('header', 'title-chapters-header');
  const title = node('h2', 'title-chapters-heading', TEXT.title);
  title.id = 'title-chapters-heading';
  const close = node('button', 'title-chapters-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', TEXT.close);
  close.autofocus = true;
  header.append(title, close);
  const intro = node('p', 'title-chapters-intro', TEXT.intro);
  const note = node('p', 'title-chapters-note', TEXT.saveNote);
  note.id = 'title-chapters-note';
  const grid = node('div', 'title-chapters-grid');

  for (const chapter of chapters) {
    const card = node('button', 'title-chapter-card');
    card.type = 'button';
    const name = node('span', 'title-chapter-name', chapter.name);
    const desc = node('span', 'title-chapter-description', chapter.description);
    name.id = `title-chapter-${chapter.id}-name`;
    desc.id = `title-chapter-${chapter.id}-description`;
    card.setAttribute('aria-labelledby', name.id);
    const day = node('span', 'title-chapter-day', TEXT.day.replace('{day}', chapter.day));
    day.id = `title-chapter-${chapter.id}-day`;
    card.setAttribute('aria-describedby', `${day.id} ${desc.id}`);
    card.append(name, day, desc);
    card.addEventListener('click', () => { dialog.close(); onSelect(chapter.id); });
    grid.appendChild(card);
  }
  dialog.append(header, intro, note, grid);
  host.appendChild(dialog);
  trigger.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
  dialog.addEventListener('close', () => { if (trigger.isConnected) trigger.focus(); });
  return trigger;
}
