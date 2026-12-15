// src/game/ui/truss-lift.js — 网架吊装的界面（T24）：当前步骤、读数、倒计时、进度、结果
// 所有文字用 textContent 写入，来自 data/truss-lift-text.js；界面不判定规则，只把状态显示出来。
// 面板最显眼的位置放"现在该按哪个键"（规则层 trussHint 给出的步骤）和吊钩读数：
// 放稳要求"离地低于 0.5 米、速度低于 1.2 米/秒"，玩家需要看得见这两个数。
import { TRUSS_LIFT_TEXT as T } from '../data/truss-lift-text.js';
import { TRUSS_SLOW, TRUSS_LAND_HEIGHT, TRUSS_WIND, TRUSS_ATTEMPTS } from '../data/config.js';
import { trussStatus, trussHint, trussAim, trussCanRetry } from '../truss-lift.js';

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createTrussLiftPanel(root, { onFinish, onRetry } = {}) {
  const panel = el('div', 'truss-lift');
  panel.id = 'truss-lift';
  panel.hidden = true;
  const title = el('div', 'truss-lift-title', T.title);
  const fold = el('button', 'truss-fold');
  fold.type = 'button';
  function compact(value) {
    panel.classList.toggle('compact', value);
    fold.textContent = value ? '展开' : '收起';
    fold.setAttribute('aria-expanded', String(!value));
  }
  fold.addEventListener('click', () => compact(!panel.classList.contains('compact')));
  // 机会次数：标题右边一直标注"第几次、共几次"；最后一次机会时标红提醒
  const attempt = el('span', 'truss-lift-attempt');
  title.appendChild(attempt);
  // 当前步骤：只显示"现在该做什么"，做完一步自动换下一句
  const step = el('div', 'truss-lift-step');
  step.setAttribute('role', 'status');
  // 读数：吊钩离地高度、当前速度够不够慢
  const readout = el('div', 'truss-lift-readout');
  const height = el('span', 'truss-lift-height');
  const speed = el('span', 'truss-lift-speed');
  readout.append(height, speed);
  // 对准读数：离目标多远、偏在哪边、风往哪吹。偏的方向按当前画面朝向算（getView 给出镜头的水平前方）
  const aim = el('div', 'truss-lift-aim');
  const aimDist = el('span', 'truss-lift-aim-dist');
  const aimSide = el('span', 'truss-lift-aim-side');
  const wind = el('span', 'truss-lift-wind');
  aim.append(el('span', 'truss-lift-aim-title', T.aim.title), aimDist, aimSide, wind);
  const time = el('div', 'truss-lift-time');
  const stats = el('div', 'truss-lift-stats');
  const keys = el('div', 'truss-lift-keys', T.keys);
  const result = el('div', 'truss-lift-result');
  result.hidden = true;
  const next = el('button', 'truss-lift-next', T.next);
  next.type = 'button';
  next.hidden = true;
  // 还能重来时的"再试一次"：和"继续"并排
  const retry = el('button', 'truss-lift-retry', T.retry);
  retry.type = 'button';
  retry.hidden = true;
  const actions = el('div', 'truss-lift-actions');
  actions.append(retry, next);
  panel.append(title, step, aim, readout, time, stats, keys, result, actions, fold);
  root.appendChild(panel);

  let session = null;
  // 镜头的水平前方和右方（世界坐标），由主循环每帧给；没给就按初始朝向（规则层 x 向右、z 向前）
  let view = { fx: 0, fz: -1, rx: 1, rz: 0 };
  next.addEventListener('click', () => { const key = session?.result; hide(); onFinish?.(key); });
  retry.addEventListener('click', () => { if (session && trussCanRetry(session)) onRetry?.(); });

  function hide() {
    panel.hidden = true;
    root.classList.remove('truss-active');
    session = null;
  }

  // 把规则层坐标里的偏移（dx, dz）换成"画面上的左/右/远/近"
  function sideOf(dx, dz) {
    const right = dx * view.rx + dz * view.rz;   // 在画面右方上的分量
    const far = -(dx * view.fx + dz * view.fz);  // 在画面远处上的分量
    if (Math.abs(right) >= Math.abs(far)) return right > 0 ? T.aim.sides.right : T.aim.sides.left;
    return far > 0 ? T.aim.sides.far : T.aim.sides.near;
  }

  function renderStats() {
    const st = trussStatus(session);
    time.textContent = fill(T.timeLeft, { s: Math.ceil(st.left) });
    time.classList.toggle('urgent', st.left <= 15);
    stats.textContent = `${fill(T.progress, { placed: st.placed, total: st.total })} · ${fill(T.bumps, { n: st.bumps })}`;
    // 机会次数：一直标注；最后一次机会时在步骤上方再提醒一句
    attempt.textContent = fill(st.attempt >= st.attempts ? T.attemptLast : T.attempt, { n: st.attempt, total: st.attempts });
    attempt.classList.toggle('last', st.attempt >= st.attempts);
    const hint = trussHint(session);
    step.textContent = hint ? T.step[hint] || '' : '';
    // 没有步骤可显示时（已结束）整块收起，不留一个空的色块
    step.hidden = !step.textContent;
    const h = session.hook;
    const v = Math.hypot(h.vx, h.vz);
    height.textContent = fill(T.readout.height, { h: h.y.toFixed(1) });
    height.classList.toggle('ok', h.y < TRUSS_LAND_HEIGHT);
    speed.textContent = `${fill(T.readout.speed, { v: v.toFixed(1) })} · ${v < TRUSS_SLOW ? T.readout.slow : T.readout.fast}`;
    speed.classList.toggle('ok', v < TRUSS_SLOW);
    // 对准：距离和偏向
    const a = trussAim(session);
    aimDist.textContent = a.inRange ? T.aim.near : fill(T.aim.far, { d: a.dist.toFixed(1) });
    aimDist.classList.toggle('ok', a.inRange);
    aimSide.textContent = a.inRange || a.dist < 0.3 ? '' : fill(T.aim.offset, { side: sideOf(a.dx, a.dz), d: Math.max(Math.abs(a.dx * view.rx + a.dz * view.rz), Math.abs(a.dx * view.fx + a.dz * view.fz)).toFixed(1) });
    // 风：按当天风力分三档；此刻正在往哪边推也写出来
    const level = a.wind >= 0.65 ? T.aim.windLevels.strong : a.wind >= 0.3 ? T.aim.windLevels.breeze : T.aim.windLevels.calm;
    const pushing = Math.abs(a.gust) > TRUSS_WIND * 0.15 && a.wind >= 0.3;
    wind.textContent = fill(T.aim.wind, { level }) + (pushing ? ` · ${fill(T.aim.windPush, { side: sideOf(a.gust, 0) })}` : '');
  }

  return {
    start(newSession, { last = null } = {}) {
      session = newSession;
      panel.hidden = false;
      result.hidden = true;
      next.hidden = true;
      retry.hidden = true;
      root.classList.add('truss-active');
      panel.classList.remove('settled');
      compact(false);
      fold.hidden = false;
      attempt.title = last ? fill(T.retryWhy[last.result] || '',last) : fill(T.retryHint, { total: TRUSS_ATTEMPTS });
      renderStats();
    },
    // 每帧调用：刷新倒计时、进度、当前步骤和读数。view 是镜头的水平朝向 { fx, fz, rx, rz }
    update(cameraView = null) {
      if (cameraView) view = cameraView;
      if (session && result.hidden) renderStats();
    },
    finish() {
      if (!session) return;
      const key = session.result;
      renderStats();
      step.textContent = '';
      step.hidden = true;
      compact(false);
      fold.hidden = true;
      panel.classList.add('settled');
      result.textContent = T.result[key] || '';
      result.dataset.key = key;
      result.hidden = false;
      // 限时内没放满（还能重来）：给"再试一次"（主按钮），"继续"保留给想直接结算的玩家
      const canRetry = trussCanRetry(session);
      retry.textContent = fill(T.retry, { left: trussStatus(session).retriesLeft });
      retry.hidden = !canRetry;
      next.hidden = false;
      (canRetry ? retry : next).focus?.();
    },
    get visible() { return !panel.hidden && !!session; },
    get finished() { return !!session && !result.hidden; },
    hide,
  };
}
