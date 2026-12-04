// src/game/ui/consequence-card.js — 节气后果的现场镜头提示；所有文本走 textContent
import { TERM_CONSEQUENCES, TERM_CONSEQUENCE_TEXT as TEXT } from '../data/term-consequences.js';
import { NPCS } from '../data/npcs.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createConsequenceCard(root, { onContinue, onRemedy } = {}) {
  let mask = null;
  let output = null;

  function hide() {
    if (mask) { mask.remove(); mask = null; }
    output = null;
  }

  function show(next, remedy = null, presentation = null) {
    hide();
    output = next;
    mask = el('div');
    mask.id = 'consequence-mask';
    const card = el('section', `consequence-card ${next.outcome}${presentation ? ' echo-consequence' : ''}`);
    card.id = 'consequence-card';
    card.setAttribute('role', 'dialog');
    const title = presentation?.title || next.title;
    card.setAttribute('aria-label', title);
    card.append(
      el('div', 'consequence-kicker', presentation?.step || `${next.termName || next.term} · ${TEXT.label}`),
      el('h2', '', title),
      el('div', 'consequence-scene', presentation?.scene || `3D 现场 · ${next.pkgName || TERM_CONSEQUENCES[next.term]?.targetName || '施工场地'}`),
    );
    if (presentation?.choice) {
      const row = el('div', 'echo-prior-choice');
      row.append(el('strong', '', presentation.choiceHeading), el('p', '', presentation.choice));
      card.appendChild(row);
    }
    if (presentation) card.appendChild(el('strong', 'echo-now-label', presentation.now));
    card.appendChild(el('p', 'consequence-text', presentation?.text || next.text));
    if (!presentation && next.detail) card.appendChild(el('p', 'consequence-detail', next.detail));
    let remedyButton;
    if (remedy) {
      const action = el('button', 'consequence-remedy', presentation?.remedyLabel || remedy.label);
      remedyButton = action;
      action.title = TEXT.remedy.replace('{action}', TEXT[remedy.key] || remedy.label);
      action.addEventListener('click', () => { const current = output; hide(); onRemedy?.(current, remedy); });
      card.appendChild(action);
    }
    const nextButton = el('button', 'consequence-next', presentation?.nextLabel || '继续施工');
    nextButton.addEventListener('click', () => { const current = output; hide(); onContinue?.(current); });
    card.append(el('div', 'consequence-speaker', NPCS[next.speaker]?.call || '现场'), nextButton);
    mask.appendChild(card);
    root.appendChild(mask);
    (presentation && remedyButton ? remedyButton : nextButton).focus?.();
  }

  return { show, hide, get visible() { return !!mask; }, get current() { return output; } };
}
