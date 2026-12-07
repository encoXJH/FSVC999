// src/game/ui/truss-lift.js — 网架吊装的界面（T24）：当前步骤、读数、倒计时、进度、结果
// 所有文字用 textContent 写入，来自 data/truss-lift-text.js；界面不判定规则，只把状态显示出来。
// 面板最显眼的位置放"现在该按哪个键"（规则层 trussHint 给出的步骤）和吊钩读数：
// 放稳要求"离地低于 0.5 米、速度低于 1.2 米/秒"，玩家需要看得见这两个数。
import { TRUSS_LIFT_TEXT as T } from '../data/truss-lift-text.js';
import { TRUSS_SLOW, TRUSS_LAND_HEIGHT } from '../data/config.js';
import { trussStatus, trussHint } from '../truss-lift.js';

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
  // 当前步骤：只显示"现在该做什么"，做完一步自动换下一句
  const step = el('div', 'truss-lift-step');
  step.setAttribute('role', 'status');
  // 读数：吊钩离地高度、当前速度够不够慢
  const readout = el('div', 'truss-lift-readout');
  const height = el('span', 'truss-lift-height');
  const speed = el('span', 'truss-lift-speed');
  readout.append(height, speed);
  const time = el('div', 'truss-lift-time');
  const stats = el('div', 'truss-lift-stats');
  const keys = el('div', 'truss-lift-keys', T.keys);
  const result = el('div', 'truss-lift-result');
  result.hidden = true;
  const next = el('button', 'truss-lift-next', T.next);
  next.type = 'button';
  next.hidden = true;
  panel.append(title, brief, step, readout, time, stats, keys, result, next);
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
    const hint = trussHint(session);
    step.textContent = hint ? T.step[hint] || '' : '';
    const h = session.hook;
    const v = Math.hypot(h.vx, h.vz);
    height.textContent = fill(T.readout.height, { h: h.y.toFixed(1) });
    height.classList.toggle('ok', h.y < TRUSS_LAND_HEIGHT);
    speed.textContent = `${fill(T.readout.speed, { v: v.toFixed(1) })} · ${v < TRUSS_SLOW ? T.readout.slow : T.readout.fast}`;
    speed.classList.toggle('ok', v < TRUSS_SLOW);
  }

  return {
    start(newSession) {
      session = newSession;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
      renderStats();
    },
    // 每帧调用：刷新倒计时、进度、当前步骤和读数
    update() {
      if (session && result.hidden) renderStats();
    },
    finish() {
      if (!session) return;
      const key = session.result;
      renderStats();
      step.textContent = '';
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
