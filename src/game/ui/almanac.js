// src/game/ui/almanac.js — 节气册：二十四节气图鉴 + 寻迹手记（10-JIEQI §7）
import { TERMS, TERM_ORDER, SEASON_NAMES, ALMANAC_TEXT as A, TERM_CARD_TEXT as T } from '../data/solar-terms.js';
import { TRAIL_CLUES, TRAIL_TEXT } from '../data/trail.js';
import { TERM_EVENTS, termEventId, termSummary } from '../term-cards.js';
import { cardOccurrence, currentTerm } from '../solar-terms.js';
import { dateOf } from '../state.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

export function createAlmanac(root, state, { onClose } = {}) {
  let mask = null;
  let selected = null;

  function close() {
    if (!mask) return;
    mask.remove();
    mask = null;
    onClose?.();
  }

  function labelled(className, label, text) {
    const row = el('div', className);
    row.append(el('span', 'term-label', label), el('span', '', text));
    return row;
  }

  function renderDetail(detail, key, log) {
    detail.textContent = '';
    const term = TERMS[key];
    const when = cardOccurrence(key);
    detail.append(
      el('h3', '', term.name),
      labelled('almanac-line', T.hou, term.hou),
      labelled('almanac-line', T.saying, term.saying),
      labelled('almanac-line', T.folk, term.folk),
    );
    const record = log[key];
    if (!record) {
      detail.appendChild(el('p', 'almanac-pending', fill(A.pending, { date: dateOf(when.day) })));
      return;
    }
    const event = TERM_EVENTS[termEventId(key)];
    detail.append(
      el('div', `almanac-verdict ${record.ok ? 'ok' : 'miss'}`, `${term.card.subject} · ${record.ok ? T.ok : T.miss}`),
      el('p', 'almanac-question', term.card.prompt),
      labelled('almanac-line', T.answerLabel, event.options.find((option) => option.correct).label),
      el('p', 'almanac-explain', term.card.explain),
    );
  }

  function render() {
    const summary = termSummary(state);
    const box = el('div', 'almanac');
    box.id = 'almanac';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', A.title);

    const head = el('div', 'almanac-head');
    const closeButton = el('button', 'almanac-close', A.close);
    closeButton.addEventListener('click', close);
    head.append(
      el('h2', '', A.title),
      el('span', 'almanac-score', fill(A.score, summary)),
      closeButton,
    );

    const main = el('div', 'almanac-main');
    const grid = el('div', 'almanac-grid');
    const detail = el('div', 'almanac-detail');
    const now = currentTerm(state.day);
    selected ||= now?.key || 'jingzhe';
    const cells = new Map();
    for (let season = 0; season < 4; season++) {
      const keys = TERM_ORDER.slice(season * 6, season * 6 + 6);
      const row = el('div', 'almanac-row');
      row.dataset.season = TERMS[keys[0]].season;
      row.appendChild(el('span', 'almanac-season', SEASON_NAMES[TERMS[keys[0]].season]));
      for (const key of keys) {
        const record = summary.log[key];
        const when = cardOccurrence(key);
        const status = record ? (record.ok ? T.ok : T.miss) : when.day > state.day ? dateOf(when.day).slice(2) : A.missed;
        const cell = el('button', `almanac-cell${record ? (record.ok ? ' ok' : ' miss') : ''}${now?.key === key ? ' now' : ''}`);
        cell.append(el('span', 'almanac-name', TERMS[key].name), el('span', 'almanac-status', status));
        cell.addEventListener('click', () => {
          selected = key;
          for (const [id, node] of cells) node.classList.toggle('on', id === key);
          renderDetail(detail, key, summary.log);
        });
        cells.set(key, cell);
        row.appendChild(cell);
      }
      grid.appendChild(row);
    }
    cells.get(selected)?.classList.add('on');
    renderDetail(detail, selected, summary.log);
    main.append(grid, detail);

    const trail = el('div', 'almanac-trail');
    trail.append(el('h3', '', TRAIL_TEXT.title), el('span', 'almanac-score', fill(TRAIL_TEXT.progress, { found: summary.trailFound, total: summary.trailTotal })));
    const found = state.trail?.found || [];
    if (!state.flags.well) trail.appendChild(el('p', 'almanac-pending', TRAIL_TEXT.locked));
    else {
      trail.appendChild(el('p', 'almanac-pending', TRAIL_TEXT.intro));
      const list = el('ol', 'almanac-clues');
      for (const clue of TRAIL_CLUES) {
        const got = found.includes(clue.id);
        list.appendChild(el('li', got ? 'got' : '', got ? `${clue.title}：${clue.note}` : A.unknown));
      }
      trail.appendChild(list);
      if (summary.trailDone) trail.appendChild(el('p', 'almanac-epilogue', TRAIL_TEXT.epilogue));
    }

    box.append(head, main, trail);
    return box;
  }

  function open() {
    if (mask) return;
    mask = el('div');
    mask.id = 'almanac-mask';
    mask.addEventListener('click', (event) => { if (event.target === mask) close(); });
    mask.appendChild(render());
    root.appendChild(mask);
  }

  return { open, close, toggle() { if (mask) close(); else open(); }, get visible() { return !!mask; } };
}
