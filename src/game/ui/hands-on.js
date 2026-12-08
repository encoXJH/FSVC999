// src/game/ui/hands-on.js — 键盘操作类动手玩法的通用面板（混凝土浇筑、基坑抽水）
// 结构和网架吊装的面板一致：标题、当前步骤、读数、倒计时、进度、结果、继续。
// 所有文字用 textContent 写入，来自 data/hands-on-text.js；界面不判定规则，只把状态显示出来。
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// text：POUR_TEXT 或 PUMP_TEXT；id：面板元素的 id；readout(session)：返回 { stats, gauge, gaugeOk } 的函数，
// 由各玩法给出（gauge 是"当前读数"那一行，gaugeOk 表示读数是否处于合格状态）。
export function createHandsOnPanel(root, { id, text, onFinish }) {
  const panel = el('div', 'hands-on');
  panel.id = id;
  panel.hidden = true;
  const title = el('div', 'hands-on-title', text.title);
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
  panel.append(title, brief, step, gauge, time, stats, keys, extra, result, next);
  root.appendChild(panel);

  let session = null;
  let render = null;
  next.addEventListener('click', () => { const key = session?.result; hide(); onFinish?.(key); });

  function hide() {
    panel.hidden = true;
    session = null;
    render = null;
  }

  return {
    // 开始一次：session 是规则层的会话；renderReadout(session) 返回要显示的读数
    start(newSession, renderReadout) {
      session = newSession;
      render = renderReadout;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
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
      next.hidden = false;
      next.focus?.();
    },
    get visible() { return !panel.hidden && !!session; },
    get finished() { return !!session && !result.hidden; },
    hide,
  };
}
