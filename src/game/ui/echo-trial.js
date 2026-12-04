import { ECHO_TEXT as T } from '../data/echo-trial.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

const dated = (template, day) => template.replace('{day}', () => day);

function decisionTimeline({ choice, fact }) {
  const list = el('ol', 'echo-ledger');
  const add = (heading, text) => {
    const row = el('li', 'echo-ledger-row');
    row.append(el('span', 'echo-ledger-date', heading), el('p', 'echo-ledger-text', text));
    list.appendChild(row);
  };
  if (choice) add(dated(T.recordChoice, choice.day), choice.label);
  if (choice?.rescueDay) add(dated(T.recordRescue, choice.rescueDay), T.recordedRescue);
  if (fact) add(dated(T.recordResult, fact.day), fact.text);
  else add(T.recordPending, T.noOutcome);
  return list;
}

export function showEchoTrial(root, excerpt, { replay, home }) {
  const mask = el('div', '');
  mask.id = 'echo-trial-mask';
  const panel = el('section', 'echo-book');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'echo-book-title');
  const actions = el('div', 'echo-book-actions');
  function heading(text) {
    const h = el('h2', 'echo-book-title', text);
    h.id = 'echo-book-title';
    panel.append(el('p', 'echo-step', T.phases.book), h);
  }
  function button(text, action, primary = true) {
    const node = el('button', primary ? 'echo-button primary' : 'echo-button', text);
    node.type = 'button';
    node.addEventListener('click', action);
    actions.appendChild(node);
    return node;
  }
  function book() {
    panel.replaceChildren();
    actions.replaceChildren();
    heading(T.heading);
    panel.append(decisionTimeline(excerpt), el('p', 'echo-book-note', T.note), actions);
    const next = button(T.replay, replay);
    button(T.home, home, false);
    next.focus();
  }
  heading(T.memoryHeading);
  if (excerpt.memory) panel.appendChild(el('blockquote', 'echo-memory', excerpt.memory.text));
  else panel.appendChild(el('p', 'echo-book-note', T.noOutcome));
  panel.appendChild(actions);
  const next = button(T.read, book);
  mask.appendChild(panel);
  for (const child of root.children) child.inert = true;
  root.appendChild(mask);
  next.focus();
}
