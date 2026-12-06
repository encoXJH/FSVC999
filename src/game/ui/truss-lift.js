// src/game/ui/truss-lift.js — 网架吊装的界面（T24）：说明、倒计时、进度、结果
// 所有文字用 textContent 写入，来自 data/truss-lift-text.js；界面不判定规则，只把结果回调出去。
import { TRUSS_LIFT_TEXT as T } from '../data/truss-lift-text.js';
import { trussStatus } from '../truss-lift.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createTrussLiftPanel(root, { onFinish } = {}) {
  const panel = el('div', 'truss-lift');
  panel.id = 'truss-lift';
  panel.hidden = true;
  const title = el('div', 'truss-lift-title', T.title);
  const brief = el('div', 'truss-lift-brief', T.brief);
  const keys = el('div', 'truss-lift-keys', T.keys);
  const time = el('div', 'truss-lift-time');
  const stats = el('div', 'truss-lift-stats');
  const phase = el('div', 'truss-lift-phase');
  const result = el('div', 'truss-lift-result');
  result.hidden = true;
  const next = el('button', 'truss-lift-next', T.next);
  next.type = 'button';
  next.hidden = true;
  panel.append(title, brief, keys, time, stats, phase, result, next);
  root.appendChild(panel);

  let session = null;
  next.addEventListener('click', () => { const key = session?.result; hide(); onFinish?.(key); });

  function hide() {
    panel.hidden = true;
    session = null;
  }

  function renderStats() {
    const st = trussStatus(session);
    time.textContent = fill(T.timeLeft, { s: Math.ceil(st.left) });
    time.classList.toggle('urgent', st.left <= 15);
    stats.textContent = `${fill(T.progress, { placed: st.placed, total: st.total })} · ${fill(T.bumps, { n: st.bumps })}`;
    phase.textContent = st.phase === 'done' ? '' : T.phase[st.phase];
  }

  return {
    start(newSession) {
      session = newSession;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
      renderStats();
    },
    // 每帧调用：刷新倒计时和进度
    update() {
      if (session && result.hidden) renderStats();
    },
    finish() {
      if (!session) return;
      const key = session.result;
      renderStats();
      phase.textContent = '';
      result.textContent = T.result[key] || '';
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
