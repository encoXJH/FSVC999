import { SITE_GOAL_TEXT as T } from '../data/site-objectives.js';
import { siteObjectives } from '../site-objectives.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createSiteObjectives(root, state, { focus } = {}) {
  const board = el('details', 'site-objectives');
  board.id = 'site-objectives';
  const toggle = el('summary', 'site-goal-toggle');
  const short = el('span', 'site-goal-short');
  const arrow = el('span', 'site-goal-arrow', '⌄');
  arrow.setAttribute('aria-hidden', 'true');
  toggle.append(el('span', 'site-goal-label', T.label), short, arrow);
  const body = el('div', 'site-goal-body');
  board.append(toggle, body);
  root.appendChild(board);
  let lastSummary = '', lastDetails = '';

  function addTrace(section, start) {
    const row = el('li', 'site-goal-start');
    const entry = el('span', '', start.text);
    if (start.earlier) entry.appendChild(el('small', '', T.beforeChoice));
    row.appendChild(entry);
    if (focus) {
      const go = el('button', '', T.locate);
      go.type = 'button';
      go.setAttribute('aria-label', `${T.locate}：${start.name}`);
      go.addEventListener('click', () => {
        board.open = false;
        toggle.focus?.();
        focus(start.id);
      });
      row.appendChild(go);
    }
    section.appendChild(row);
  }

  function update(hidden = false) {
    board.hidden = hidden;
    if (hidden) return;
    const current = siteObjectives(state);
    if (lastSummary !== current.summary) { short.textContent = current.summary; lastSummary = current.summary; }
    board.dataset.stage = current.stage;
    const key = JSON.stringify(current.items.map(({ title, lines, starts }) => [title, lines, starts]));
    if (key === lastDetails) return;
    lastDetails = key;
    body.replaceChildren();
    for (const item of current.items) {
      const section = el('section', 'site-goal-item');
      section.appendChild(el('h3', '', item.title));
      for (const line of item.lines) section.appendChild(el('p', '', line));
      if (item.starts.length) {
        const list = el('ul', 'site-goal-starts');
        for (const start of item.starts) addTrace(list, start);
        section.appendChild(list);
      }
      body.appendChild(section);
    }
  }
  update();
  return { update };
}
