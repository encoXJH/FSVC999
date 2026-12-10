// src/game/ui/inspection.js — 巡检找茬的界面（T24）：说明、倒计时、进度、结果
// 所有文字用 textContent 写入，来自 data/inspection-text.js；界面不判定规则，只把结果回调出去。
import { INSPECTION_TEXT as T } from '../data/inspection-text.js';
import { inspectionProgress, inspectionResult } from '../inspection.js';
import { HANDSON_TEXT } from '../data/hands-on-text.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// attempts：可选，读机会次数的函数 attempts(结果键) → 读数（attempts.js 的 attemptStatus）；onRetry：点"再试一次"
export function createInspectionPanel(root, { onFinish, onRetry = null, attempts = null } = {}) {
  const panel = el('div', 'inspection');
  panel.id = 'inspection';
  panel.hidden = true;
  const title = el('div', 'inspection-title', T.title);
  const attempt = el('span', 'hands-on-attempt');   // 机会次数：标题右边标注
  title.appendChild(attempt);
  const brief = el('div', 'inspection-brief', T.brief);
  const keys = el('div', 'inspection-keys', T.keys);
  const time = el('div', 'inspection-time');
  const stats = el('div', 'inspection-stats');
  const result = el('div', 'inspection-result');
  result.hidden = true;
  const next = el('button', 'inspection-next', T.next);
  next.type = 'button';
  next.hidden = true;
  const retry = el('button', 'inspection-next inspection-retry', HANDSON_TEXT.retry);
  retry.type = 'button';
  retry.hidden = true;
  panel.append(title, brief, keys, time, stats, result, retry, next);
  root.appendChild(panel);

  let session = null;
  next.addEventListener('click', () => { const key = inspectionResult(session); hide(); onFinish?.(key); });
  let canRetry = false;
  retry.addEventListener('click', () => { if (session && canRetry) onRetry?.(); });
  function renderAttempt(key = null) {
    if (!attempts) { attempt.hidden = true; return; }
    const st = attempts(key);
    attempt.hidden = false;
    attempt.textContent = fill(st.attempt >= st.attempts ? HANDSON_TEXT.attemptLast : HANDSON_TEXT.attempt, { n: st.attempt, total: st.attempts });
    attempt.classList.toggle('last', st.attempt >= st.attempts);
  }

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
      retry.hidden = true;
      canRetry = false;
      next.textContent = T.next;
      next.classList.remove('secondary');
      this.tick(seconds);
      renderAttempt();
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
      // 没通过（还能重来）才显示"再试一次"；通过了或机会用完只显示"继续"
      const st = attempts ? attempts(key) : null;
      canRetry = !!st?.canRetry;
      renderAttempt(key);
      retry.textContent = fill(HANDSON_TEXT.retry, { left: st?.left ?? 0 });
      retry.hidden = !canRetry;
      next.textContent = canRetry ? HANDSON_TEXT.settle : T.next;
      next.classList.toggle('secondary', canRetry);
      next.hidden = false;
      (canRetry ? retry : next).focus?.();
    },
    get visible() { return !panel.hidden && !!session; },
    get finished() { return !!session && !result.hidden; },
    hide,
  };
}
