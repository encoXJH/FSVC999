// src/game/ui/judge-chapter.js — 评委章节的界面（T24）：顶部目标条、结算页、排行榜
// 所有文字用 textContent 写入，来自 data/judge-chapter.js；界面不判定规则，只显示规则层算好的结果。
import { JUDGE_CHAPTER, JUDGE_TEXT as T } from '../data/judge-chapter.js';
import { judgeScore, judgeNotes, chapterWork } from '../judge-chapter.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const percent = (value) => `${Math.round(value * 100)}%`;

export function createJudgeBar(root, state) {
  const bar = el('div', 'judge-bar');
  bar.id = 'judge-bar';
  bar.hidden = true;
  const goal = el('div', 'judge-goal', fill(T.goal, { day: JUDGE_CHAPTER.endDay }));
  const meter = el('div', 'judge-meter');
  const fillEl = el('i');
  const text = el('span', 'judge-meter-text');
  meter.append(fillEl, text);
  const left = el('div', 'judge-left');
  bar.append(goal, meter, left);
  root.appendChild(bar);

  return {
    el: bar,
    show() { bar.hidden = false; },
    hide() { bar.hidden = true; },
    update() {
      const work = chapterWork(state);
      fillEl.style.width = percent(Math.min(1, work.ratio));
      text.textContent = `${T.progress} ${percent(work.ratio)}`;
      left.textContent = fill(T.dayLeft, { n: Math.max(0, JUDGE_CHAPTER.endDay - state.day) });
    },
  };
}

// 结算页：星级、三项明细、评语、排行榜、两个按钮。
export function showJudgeResult(root, score, board, rank, { onReplay, onHome } = {}) {
  const mask = el('div', 'judge-mask');
  mask.id = 'judge-mask';
  const card = el('div', 'judge-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', T.resultTitle);
  card.appendChild(el('h2', 'judge-title', T.resultTitle));

  const stars = el('div', 'judge-stars');
  stars.setAttribute('aria-label', fill(T.stars, { n: score.stars }));
  for (let i = 1; i <= JUDGE_CHAPTER.stars; i++) stars.appendChild(el('span', `judge-star${i <= score.stars ? ' on' : ''}`, '★'));
  card.append(stars, el('div', 'judge-grade', `${fill(T.stars, { n: score.stars })} · ${T.grade[score.stars]} · ${score.total} 分`));

  const notes = judgeNotes(score);
  const list = el('div', 'judge-items');
  const valueText = {
    work: percent(score.parts.work.value),
    safety: String(Math.round(score.parts.safety.value)),
    cost: percent(score.parts.cost.value),
  };
  for (const key of Object.keys(T.items)) {
    const row = el('div', 'judge-item');
    row.append(
      el('span', 'judge-item-name', T.items[key]),
      el('span', 'judge-item-value', valueText[key]),
      el('span', 'judge-item-score', `${score.parts[key].score} 分`),
      el('span', 'judge-item-note', notes[key]),
    );
    list.appendChild(row);
  }
  card.appendChild(list);

  card.appendChild(el('div', 'judge-rank', rank ? fill(T.saved, { rank }) : T.notSaved));
  const boardEl = el('div', 'judge-board');
  boardEl.appendChild(el('h3', '', T.boardTitle));
  if (!board.length) boardEl.appendChild(el('div', 'judge-board-empty', T.boardEmpty));
  board.forEach((row, i) => boardEl.appendChild(el('div', `judge-board-row${rank === i + 1 ? ' mine' : ''}`, fill(T.boardRow, { n: i + 1, stars: row.stars, day: row.day, score: row.total }))));
  card.appendChild(boardEl);

  const actions = el('div', 'judge-actions');
  const replay = el('button', 'judge-replay', T.replay);
  replay.type = 'button';
  replay.addEventListener('click', () => { mask.remove(); onReplay?.(); });
  const home = el('button', 'judge-home', T.home);
  home.type = 'button';
  home.addEventListener('click', () => { mask.remove(); onHome?.(); });
  actions.append(replay, home);
  card.appendChild(actions);
  mask.appendChild(card);
  root.appendChild(mask);
  replay.focus?.();
  return { mask, card };
}

export { judgeScore };
