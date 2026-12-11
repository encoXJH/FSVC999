// src/game/ui/campus-book.js — 校园志：这所学校里将来有什么（16 个工程包），以及工具栏上的原片镜头按钮
import { PACKAGES } from '../data/packages.js';
import { PLACES, SCHOOL, CAMPUS_BOOK_TEXT as T, CINE_TEXT } from '../data/campus.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

// 一行说明：左边一个小标签，右边是正文
function labelled(className, label, text) {
  const row = el('p', className);
  row.append(el('span', 'term-label', label), el('span', '', text));
  return row;
}

// toolbar：按钮挂在哪里；host：校园志的遮罩挂在哪里（要盖住整个画面）。
// getCampus 每次打开时现取：{ [pkgId]: { done, doneDay } }；getStones 取一次校石题字。界面不判定任何规则。
export function createCampusBook({ toolbar, host, getCampus = () => ({}), getStones = () => [], onCine, onOpen, onClose }) {
  const book = el('button', 'campus-book-button', T.button);
  book.type = 'button';
  book.title = T.buttonTitle;
  toolbar.appendChild(book);

  const cine = el('button', 'campus-book-button cine-button', CINE_TEXT.button);
  cine.type = 'button';
  cine.title = CINE_TEXT.buttonTitle;
  cine.addEventListener('click', () => onCine?.());
  toolbar.appendChild(cine);

  let mask = null;
  function close() {
    if (!mask) return;
    mask.remove();
    mask = null;
    onClose?.();
  }

  function render() {
    const campus = getCampus() || {};
    const box = el('div', 'campus-book');
    box.id = 'campus-book';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', T.title);

    const head = el('div', 'campus-book-head');
    const closeButton = el('button', 'almanac-close', T.close);
    closeButton.type = 'button';
    closeButton.addEventListener('click', close);
    const ids = Object.keys(PACKAGES);
    const done = ids.filter((id) => campus[id]?.done).length;
    const school = el('div', 'campus-book-school');
    school.append(el('span', 'campus-book-school-name', SCHOOL.name), el('span', 'campus-book-motto', SCHOOL.motto));
    head.append(el('h2', '', T.title), school, el('span', 'almanac-score', fill(T.built, { done, total: ids.length })), closeButton);

    const list = el('ol', 'campus-book-list');
    for (const [id, place] of Object.entries(PLACES)) {
      const info = campus[id] || {};
      const item = el('li', `campus-book-item${info.done ? ' done' : ''}`);
      item.dataset.pkg = id;
      const top = el('div', 'campus-book-top');
      top.append(el('span', 'campus-book-no', id), el('strong', 'campus-book-name', place.name),
        el('span', 'campus-book-en', place.en));
      if (place.plan) {
        const plan = el('span', 'campus-book-plan', place.plan);
        plan.title = T.plan;
        top.appendChild(plan);
      }
      top.appendChild(el('span', 'campus-book-status', info.done ? fill(T.status.done, { day: info.doneDay }) : T.status.pending));
      item.appendChild(top);
      item.appendChild(labelled('campus-book-what', T.what, place.what));
      item.appendChild(labelled('campus-book-for', T.forSchool, place.forSchool));
      // 落成字幕要等盖好了才写上去
      if (info.done && place.caption) {
        const caption = labelled('campus-book-caption', T.caption, place.caption.zh);
        caption.append(el('small', '', place.caption.en));
        item.appendChild(caption);
      }
      list.appendChild(item);
    }

    const stones = getStones() || [];
    const foot = el('div', 'campus-book-foot');
    const motto = el('p', 'campus-book-foot-line');
    motto.append(el('span', 'term-label', T.motto), el('span', '', SCHOOL.motto));
    const stone = el('p', 'campus-book-foot-line');
    stone.append(el('span', 'term-label', T.stone), el('span', '', stones.length ? stones.map((s) => s.text).join(' · ') : T.stoneEmpty));
    foot.append(motto, stone);

    box.append(head, list, foot);
    return box;
  }

  function open() {
    if (mask) return;
    mask = el('div');
    mask.id = 'campus-book-mask';
    mask.addEventListener('click', (event) => { if (event.target === mask) close(); });
    mask.appendChild(render());
    host.appendChild(mask);
    onOpen?.();
  }

  book.addEventListener('click', open);
  return { open, close, toggle() { if (mask) close(); else open(); }, get visible() { return !!mask; }, cineButton: cine, bookButton: book };
}
