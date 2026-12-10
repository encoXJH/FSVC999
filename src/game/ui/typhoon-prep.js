// src/game/ui/typhoon-prep.js — 台风限时抢险的界面（T24）：玩法说明、倒计时、三类目标进度、结果
// 所有文字用 textContent 写入，来自 data/typhoon-prep-text.js；界面不判定规则，只把结果回调出去。
import { TYPHOON_PREP_TEXT as T } from '../data/typhoon-prep-text.js';
import { prepProgress, prepLevel } from '../typhoon-prep.js';
import { HANDSON_TEXT } from '../data/hands-on-text.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// attempts：可选，读机会次数的函数 attempts(结果档位) → 读数（attempts.js 的 attemptStatus）；onRetry：点"再试一次"
export function createTyphoonPrepPanel(root, { onFinish, onRetry = null, attempts = null } = {}) {
  const panel = el('div', 'typhoon-prep');
  panel.id = 'typhoon-prep';
  panel.hidden = true;
  const title = el('div', 'typhoon-prep-title', T.title);
  const attempt = el('span', 'hands-on-attempt');   // 机会次数：标题右边标注
  title.appendChild(attempt);
  const time = el('div', 'typhoon-prep-time');
  // 玩法说明：开始时显示，进入结果态后收起
  const guide = el('div', 'typhoon-prep-guide');
  guide.append(el('p', 'typhoon-prep-brief', T.brief), el('p', 'typhoon-prep-howto', T.howto));
  const kinds = el('div', 'typhoon-prep-kinds');
  const result = el('div', 'typhoon-prep-result');
  result.hidden = true;
  const next = el('button', 'typhoon-prep-next', '继续');
  next.type = 'button';
  next.hidden = true;
  const retry = el('button', 'typhoon-prep-next typhoon-prep-retry', HANDSON_TEXT.retry);
  retry.type = 'button';
  retry.hidden = true;
  panel.append(title, time, guide, kinds, result, retry, next);
  root.appendChild(panel);

  let session = null;
  next.addEventListener('click', () => { const level = prepLevel(session); hide(); onFinish?.(level); });
  let canRetry = false;
  retry.addEventListener('click', () => { if (session && canRetry) onRetry?.(); });
  function renderAttempt(level = null) {
    if (!attempts) { attempt.hidden = true; return; }
    const st = attempts(level);
    attempt.hidden = false;
    attempt.textContent = fill(st.attempt >= st.attempts ? HANDSON_TEXT.attemptLast : HANDSON_TEXT.attempt, { n: st.attempt, total: st.attempts });
    attempt.classList.toggle('last', st.attempt >= st.attempts);
  }

  // 三类目标各一行：名字、还剩几处没点、在画面里长什么样
  function renderKinds() {
    kinds.replaceChildren();
    const { perKind } = prepProgress(session);
    for (const kind of Object.keys(T.kinds)) {
      const stat = perKind[kind];
      if (!stat) continue;
      const row = el('div', `typhoon-prep-kind${stat.done === stat.total ? ' done' : ''}`);
      row.append(
        el('span', 'typhoon-prep-kind-name', T.kinds[kind]),
        el('span', 'typhoon-prep-kind-count', `${stat.done}/${stat.total}`),
        el('span', 'typhoon-prep-kind-looks', T.looks[kind]),
      );
      kinds.appendChild(row);
    }
  }

  function hide() {
    panel.hidden = true;
    session = null;
  }

  return {
    start(newSession, seconds) {
      session = newSession;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
      retry.hidden = true;
      canRetry = false;
      next.textContent = '继续';
      guide.hidden = false;
      this.tick(seconds);
      renderAttempt();
      renderKinds();
    },
    // 每帧调用：更新倒计时。到点时进入结果态（是否完成由调用方判断，这里只负责显示）
    tick(secondsLeft) {
      if (!session || !result.hidden) return;
      time.textContent = fill(T.timeLeft, { s: Math.max(0, Math.ceil(secondsLeft)) });
      time.classList.toggle('urgent', secondsLeft <= 10);
    },
    handled() { if (session) renderKinds(); },
    finish() {
      if (!session) return;
      const level = prepLevel(session);
      time.textContent = T.level[level];
      time.classList.remove('urgent');
      guide.hidden = true;
      result.textContent = T.result[level];
      result.dataset.level = level;
      result.hidden = false;
      // 没通过（还能重来）才显示"再试一次"；通过了或机会用完只显示"继续"
      const st = attempts ? attempts(level) : null;
      canRetry = !!st?.canRetry;
      renderAttempt(level);
      retry.textContent = fill(HANDSON_TEXT.retry, { left: st?.left ?? 0 });
      retry.hidden = !canRetry;
      next.textContent = canRetry ? HANDSON_TEXT.settle : '继续';
      next.classList.toggle('secondary', canRetry);
      next.hidden = false;
      (canRetry ? retry : next).focus?.();
    },
    get visible() { return !panel.hidden && !!session; },
    get finished() { return !!session && !result.hidden; },
    hide,
  };
}
