// src/game/ui/term-card.js — 节气卡 / 寻迹线索卡（10-JIEQI §7）
// 所有文字用 textContent 写入；判定和数值都在规则层，界面只把读数换成选项键。
import { TERM_CARD_TEXT as T, WIDGET_READOUTS, SEASON_NAMES } from '../data/solar-terms.js';
import { TRAIL_TEXT } from '../data/trail.js';
import { NPCS } from '../data/npcs.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

export function createTermCard(root, onChoice, { onClose } = {}) {
  let mask = null;

  function hide() {
    if (mask) { mask.remove(); mask = null; }
  }

  function buildSide(event) {
    const card = event.card;
    const side = el('div', 'term-side');
    if (event.kind === 'trail') {
      side.append(el('div', 'term-name', TRAIL_TEXT.badge), el('div', 'term-no', fill(T.trailNo, card)));
      side.appendChild(el('div', 'term-hou', card.name));
      return side;
    }
    side.dataset.season = card.season;
    side.append(
      el('div', 'term-season', SEASON_NAMES[card.season] || ''),
      el('div', 'term-name', card.name),
      el('div', 'term-no', fill(T.termNo, card)),
    );
    const hou = el('div', 'term-hou');
    hou.appendChild(el('span', 'term-label', T.hou));
    for (const line of card.hou.split('，')) hou.appendChild(el('div', '', line));
    const saying = el('div', 'term-saying');
    saying.append(el('span', 'term-label', T.saying), el('div', '', card.saying));
    side.append(hou, saying);
    return side;
  }

  function showResult(body, answerArea, quiz, picked) {
    answerArea.remove();
    const result = el('div', `term-result ${quiz.correct ? 'ok' : 'miss'}`);
    result.setAttribute('role', 'status');
    result.appendChild(el('div', 'term-verdict', quiz.verdict));
    if (picked) result.appendChild(el('div', 'term-picked', picked));
    if (quiz.answer) {
      const answer = el('div', 'term-answer');
      answer.append(el('span', 'term-label', T.answerLabel), el('span', '', quiz.answer));
      result.appendChild(answer);
    }
    if (quiz.explain) result.appendChild(el('div', 'term-explain', quiz.explain));
    if (quiz.effect) result.appendChild(el('div', 'term-effect', quiz.effect));
    const next = el('button', 'term-next', T.next);
    next.addEventListener('click', () => { hide(); onClose?.(); });
    result.appendChild(next);
    body.appendChild(result);
    next.focus?.();
  }

  function show(event) {
    hide();
    const card = event.card || {};
    mask = el('div');
    mask.id = 'term-mask';
    const box = el('div', `term-card ${event.kind}`);
    box.id = 'term-card';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', event.title || '');

    const body = el('div', 'term-body');
    if (card.folk) {
      const folk = el('div', 'term-folk');
      folk.append(el('span', 'term-label', T.folk), el('span', '', card.folk));
      body.appendChild(folk);
    }
    const who = el('div', 'term-who');
    who.append(el('span', 'term-subject', card.subject || ''), el('span', '', NPCS[event.speaker]?.call || ''));
    const prompt = el('div', 'term-prompt', event.text || '');
    const answerArea = el('div', 'term-answers');
    body.append(who, prompt, answerArea);

    const choose = (key, picked) => {
      const result = onChoice(event.id, key);
      if (!result?.ok) return;
      if (result.quiz) showResult(body, answerArea, result.quiz, picked);
      else { hide(); onClose?.(); }
    };

    if (card.widget) {
      const widget = card.widget;
      const readout = el('div', 'term-readout');
      const slider = el('input', 'term-slider');
      slider.type = 'range';
      slider.min = String(widget.min);
      slider.max = String(widget.max);
      slider.step = String(widget.step);
      slider.value = String(widget.start);
      slider.setAttribute('aria-label', event.title || '');
      const describe = () => { readout.textContent = WIDGET_READOUTS[widget.readout](Number(slider.value)); };
      slider.addEventListener('input', describe);
      describe();
      const confirm = el('button', 'term-next', T.confirm);
      confirm.addEventListener('click', () => {
        const value = Number(slider.value);
        const option = event.options.find((item) => item.range && value >= item.range[0] && value <= item.range[1]);
        if (option) choose(option.key, WIDGET_READOUTS[widget.readout](value));
      });
      answerArea.append(readout, slider, confirm);
    } else {
      for (const option of event.options || []) {
        const button = el('button', 'term-option');
        button.append(el('span', 'term-key', option.key), el('span', '', option.label));
        button.addEventListener('click', () => choose(option.key, ''));
        answerArea.appendChild(button);
      }
    }

    box.append(buildSide(event), body);
    mask.appendChild(box);
    root.appendChild(mask);
  }

  return { show, hide, get visible() { return !!mask; } };
}
