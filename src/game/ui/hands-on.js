// src/game/ui/hands-on.js — 键盘操作类动手玩法的通用面板（混凝土浇筑、基坑抽水、塔吊吊装、挖掘机出土）
// 结构和网架吊装的面板一致：标题、当前步骤、读数、倒计时、进度、结果、继续。
// 所有文字用 textContent 写入，来自 data/hands-on-text.js；界面不判定规则，只把状态显示出来。
// 机会次数：标题右边一直标注"第几次、共几次"。结果出来后，没通过才显示"再试一次"；通过了只显示"继续"。
// 判定不在面板里：面板只读调用方给的 attempts 读数（attempts.js 的 attemptStatus）。
import { HANDSON_TEXT } from '../data/hands-on-text.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// text：POUR_TEXT / PUMP_TEXT / CRANE_TEXT / EXC_TEXT；id：面板元素的 id；readout(session)：返回 { stats, gauge } 的函数，
// 由各玩法给出（gauge 是"当前读数"那一行）。attempts：可选，读机会次数的函数 attemptStatus(run) → 读数。
export function createHandsOnPanel(root, { id, text, onFinish, onRetry = null, attempts = null }) {
  const panel = el('div', 'hands-on');
  panel.id = id;
  panel.hidden = true;
  const title = el('div', 'hands-on-title', text.title);
  // 机会次数：标题右边一直标注"第几次、共几次"；最后一次机会时标红提醒
  const attempt = el('span', 'hands-on-attempt');
  title.appendChild(attempt);
  const brief = el('div', 'hands-on-brief', text.brief);
  const step = el('div', 'hands-on-step');
  step.setAttribute('role', 'status');
  const gauge = el('div', 'hands-on-gauge');
  const time = el('div', 'hands-on-time');
  const stats = el('div', 'hands-on-stats');
  const keys = el('div', 'hands-on-keys', text.keys);
  const extra = el('div', 'hands-on-extra');
  const result = el('div', 'hands-on-result');
  result.hidden = true;
  const next = el('button', 'hands-on-next', text.next);
  next.type = 'button';
  next.hidden = true;
  // 还能重来时的"再试一次"：和"继续"并排
  const retry = el('button', 'hands-on-retry', HANDSON_TEXT.retry);
  retry.type = 'button';
  retry.hidden = true;
  const actions = el('div', 'hands-on-actions');
  actions.append(retry, next);
  panel.append(title, brief, step, gauge, time, stats, keys, extra, result, actions);
  root.appendChild(panel);

  let session = null;
  let render = null;
  let status = null;   // 这一次的机会读数（结果出来时记下来，决定显示哪个按钮）
  next.addEventListener('click', () => { const key = session?.result; hide(); onFinish?.(key); });
  retry.addEventListener('click', () => { if (session && status?.canRetry) onRetry?.(); });

  function hide() {
    panel.hidden = true;
    session = null;
    render = null;
    status = null;
  }

  // 机会次数的标注：没有机会读数时（调用方没给）不显示
  function renderAttempt(resultKey = null) {
    if (!attempts) { attempt.hidden = true; return null; }
    const st = attempts(resultKey);
    attempt.hidden = false;
    attempt.textContent = fill(st.attempt >= st.attempts ? HANDSON_TEXT.attemptLast : HANDSON_TEXT.attempt, { n: st.attempt, total: st.attempts });
    attempt.classList.toggle('last', st.attempt >= st.attempts);
    return st;
  }

  return {
    // 开始一次：session 是规则层的会话；renderReadout(session) 返回要显示的读数
    start(newSession, renderReadout) {
      session = newSession;
      render = renderReadout;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
      retry.hidden = true;
      status = renderAttempt();
      this.update();
    },
    // 每帧调用：刷新倒计时、进度、当前步骤和读数
    update() {
      if (!session || !result.hidden || !render) return;
      const view = render(session);
      time.textContent = fill(text.timeLeft, { s: Math.ceil(view.left) });
      time.classList.toggle('urgent', view.left <= 10);
      step.textContent = view.step ? text.step[view.step] || '' : '';
      step.hidden = !step.textContent;
      stats.textContent = view.stats;
      gauge.replaceChildren();
      for (const item of view.gauge) {
        const span = el('span', item.ok ? 'ok' : item.warn ? 'warn' : '', item.text);
        gauge.appendChild(span);
      }
      extra.textContent = view.extra || '';
      extra.hidden = !view.extra;
    },
    finish() {
      if (!session) return;
      this.update();
      step.hidden = true;
      result.textContent = text.result[session.result] || '';
      result.dataset.key = session.result;
      result.hidden = false;
      // 结果出来后：没通过（还能重来）显示"再试一次"，通过了或机会用完只显示"继续"
      status = renderAttempt(session.result);
      const canRetry = !!status?.canRetry;
      retry.hidden = !canRetry;
      retry.textContent = fill(HANDSON_TEXT.retry, { left: status?.left ?? 0 });
      next.hidden = false;
      next.textContent = canRetry ? HANDSON_TEXT.settle : text.next;
      // 没通过时"再试一次"是主按钮（金色），"继续"是次按钮
      actions.classList.toggle('retrying', canRetry);
      (canRetry ? retry : next).focus?.();
    },
    get visible() { return !panel.hidden && !!session; },
    get finished() { return !!session && !result.hidden; },
    hide,
  };
}
