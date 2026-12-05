// src/game/ui/almanac.js — 节气册：二十四节气图鉴 + 寻迹手记（10-JIEQI §7）
import { TERMS, TERM_ORDER, SEASON_NAMES, ALMANAC_TEXT as A, TERM_CARD_TEXT as T } from '../data/solar-terms.js';
import { TRAIL_CLUES, TRAIL_TEXT } from '../data/trail.js';
import { TRAIL_SCENE_TEXT as S } from '../data/trail-scene.js';
import { trailSceneStatus } from '../trail-scene.js';
import { TERM_EVENTS, termEventId, termSummary } from '../term-cards.js';
import { taskFor, wiringLabel } from '../term-tasks.js';
import { TERM_TASK_TEXT as K } from '../data/term-tasks.js';
import { cardOccurrence, currentTerm } from '../solar-terms.js';
import { PACKAGES } from '../data/packages.js';
import { TERM_SITE_ADDITIONS, TERM_CONSEQUENCE_TEXT as C } from '../data/term-consequences.js';
import { dateOf } from '../state.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

export function createAlmanac(root, state, { onClose, onTrailLocate, onTrailRelation } = {}) {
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
    // 动手题回看时显示正确接法，以及玩家当时实际接在了哪里
    const task = event.card.task ? taskFor(key) : null;
    detail.append(
      el('div', `almanac-verdict ${record.ok ? 'ok' : 'miss'}`, `${term.card.subject} · ${record.ok ? T.ok : T.miss}`),
      el('p', 'almanac-question', term.card.prompt),
      labelled('almanac-line', task ? K.answer : T.answerLabel, task ? wiringLabel(task, task.solution) : event.options.find((option) => option.correct).label),
      el('p', 'almanac-explain', term.card.explain),
    );
    if (task && record.task?.label) detail.appendChild(labelled('almanac-line', K.picked, record.task.label));
    const consequence = record.consequence;
    if (consequence) {
      const text = consequence.outcome === 'ok' ? event.card.consequence?.safe
        : consequence.outcome === 'rescued' ? event.card.consequence?.rescued
          : consequence.outcome === 'miss' ? `${event.card.consequence?.riskText || ''}${event.card.consequence?.accidentText ? ` ${event.card.consequence.accidentText}` : ''}`
            : consequence.outcome === 'risk' ? event.card.consequence?.riskWarning
              : consequence.outcome === 'missed' ? C.missed
                : consequence.correct ? event.card.consequence?.ready : event.card.consequence?.risk;
      if (text) {
        const name = PACKAGES[consequence.pkg]?.name || event.card.consequence?.targetName || '';
        detail.append(labelled('almanac-line almanac-consequence', C.label, text.replaceAll('{pkg}', name)));
      }
      if (consequence.waitDays) {
        const handedOff = Number.isFinite(consequence.handoffExtra);
        detail.appendChild(el('p', 'almanac-pending', fill(handedOff ? TERM_SITE_ADDITIONS.curingHandoff : TERM_SITE_ADDITIONS.curingWait,
          { days: handedOff ? consequence.handoffExtra : consequence.waitDays })));
      }
      if (consequence.rescue && !consequence.outcome) {
        detail.appendChild(el('p', 'almanac-pending', C.remedy.replace('{action}', C[consequence.rescue] || consequence.rescue)));
      }
    }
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
      if (onTrailLocate) trail.appendChild(sceneJournal());
    }

    box.append(head, main, trail);
    return box;
  }

  function sceneJournal() {
    const section = el('section', 'almanac-trail-scene');
    const status = trailSceneStatus(state);
    section.append(el('h4', '', S.title), el('p', 'almanac-pending', S.help));
    for (const spot of status.spots) {
      const row = el('div', 'almanac-trail-spot');
      row.appendChild(el('span', '', spot.available ? spot.title : S.locked));
      if (spot.available) {
        if (spot.observed) row.appendChild(el('span', 'almanac-score', S.checked));
        const locate = el('button', '', S.locate);
        locate.setAttribute('aria-label', `${S.locate}：${spot.title}`);
        locate.addEventListener('click', () => onTrailLocate(spot.id));
        row.appendChild(locate);
      }
      section.appendChild(row);
    }
    if (status.complete) section.appendChild(el('p', 'almanac-epilogue', `${S.plaque}：${S.plaqueText}`));
    else if (status.canResolve) {
      const relation = el('button', '', S.relation);
      relation.addEventListener('click', onTrailRelation);
      section.appendChild(relation);
    } else section.appendChild(el('p', 'almanac-pending', S.relationLocked));
    return section;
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
