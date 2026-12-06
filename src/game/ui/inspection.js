// src/game/ui/inspection.js — 巡检找茬的界面（T24）：说明、倒计时、进度、结果
// 所有文字用 textContent 写入，来自 data/inspection-text.js；界面不判定规则，只把结果回调出去。
import { INSPECTION_TEXT as T } from '../data/inspection-text.js';
import { inspectionProgress, inspectionResult } from '../inspection.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createInspectionPanel(root, { onFinish } = {}) {
  const panel = el('div', 'inspection');
  panel.id = 'inspection';
  panel.hidden = true;
  const title = el('div', 'inspection-title', T.title);
  const brief = el('div', 'inspection-brief', T.brief);
  const keys = el('div', 'inspection-keys', T.keys);
  const time = el('div', 'inspection-time');
  const stats = el('div', 'inspection-stats');
  const result = el('div', 'inspection-result');
  result.hidden = true;
  const next = el('button', 'inspection-next', T.next);
  next.type = 'button';
  next.hidden = true;
  panel.append(title, brief, keys, time, stats, result, next);
  root.appendChild(panel);

  let session = null;
  next.addEventListener('click', () => { const key = inspectionResult(session); hide(); onFinish?.(key); });

  function hide() {
    panel.hidden = true;
    session = null;
  }

  function render() {
    const p = inspectionProgress(session);
    stats.textContent = fill(T.progress, { found: p.found, total: p.total });
  }

  return {
    start(newSession, seconds) {
      session = newSession;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
      this.tick(seconds);
      render();
    },
    tick(secondsLeft) {
      if (!session || !result.hidden) return;
      time.textContent = fill(T.timeLeft, { s: Math.max(0, Math.ceil(secondsLeft)) });
      time.classList.toggle('urgent', secondsLeft <= 15);
    },
    found(kind) {
      if (!session) return;
      render();
      stats.textContent += ` · ${fill(T.found, { name: T.kinds[kind] || kind })}`;
    },
    finish() {
      if (!session) return;
      const key = inspectionResult(session);
      render();
      result.textContent = T.result[key];
      result.dataset.key = key;
      result.hidden = false;
      next.hidden = false;
      next.focus?.();
    },
    get visible() { return !panel.hidden && !!session; },
    get finished() { return !!session && !result.hidden; },
    hide,
  };
}
