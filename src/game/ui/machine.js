import { HANDSON_TEXT } from '../data/hands-on-text.js';
import {
  EXC_LOAD,
  EXC_DUMP_MIN_HEIGHT,
  CRANE_HOOK_GAP,
  CRANE_HOOK_DROP,
  CRANE_BEAM_H,
  CRANE_ROOF,
  CRANE_SLOW,
} from '../data/config.js';
import { TRAVEL_HEIGHT, YARD_SEAT, ROOF_SEAT } from '../tower-crane.js';

function node(parent, cls, label = '', tag = 'div') {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = label;
  parent.append(n);
  return n;
}
function set(n, value) {
  if (n.textContent !== value) n.textContent = value;
}
function fmt(x) {
  return Math.max(0, x).toFixed(1) + ' m';
}
const letter = { forward: 'W', back: 'S', left: 'A', right: 'D' };
const title = { forward: '前移', back: '后移', left: '左移', right: '右移' };

// 一次只教一个动作，斜向可同时按两个键。误差和对准灯由规则层提供。
export function machineGuide(st, hint, aim) {
  if (st.phase === 'done') return ['', '本次作业结束', ''];
  if (st.bucketPos) {
    const deg = (Math.abs(st.aim.turn) * 180) / Math.PI;
    const dig = st.phase === 'dig';
    if (hint === 'raiseOverTruck')
      return ['W', '抬臂越过车厢', '还需抬高 ' + fmt(EXC_DUMP_MIN_HEIGHT - st.bucketPos.y)];
    if (!st.aim.aligned)
      return [
        st.aim.turn > 0 ? 'D' : 'A',
        dig ? '转向土堆' : '转向自卸车',
        '还差 ' + Math.ceil(deg) + '° · 对准时自动停转',
      ];
    if (hint === 'boomDownAtPile') return ['S', '放低大臂取土', '斗齿接近地面后收斗'];
    if (hint === 'closeBucket') return ['Q', '收斗装土', '收紧铲斗，带走这一斗土'];
    if (hint === 'openBucket') return ['E', '翻斗卸土', '车厢已对准，可以卸料'];
    return ['', '正在取土', ''];
  }
  const up = st.carrying >= 0;
  if (hint === 'waitSteady' || hint === 'waitPickup') return ['', '松手，等待落稳', '钢梁正在就位'];
  if (st.aligned)
    return ['E', up ? '降钩落梁' : '降钩取梁', '已对准 · 还需下降 ' + fmt(st.h - (up ? ROOF_SEAT : YARD_SEAT))];
  if (!['toYard', 'toTarget', 'toBeamMiddle'].includes(hint)) {
    const travel = up ? TRAVEL_HEIGHT : CRANE_ROOF + CRANE_BEAM_H + CRANE_HOOK_DROP + CRANE_HOOK_GAP + 0.3;
    return ['Q', up ? '升钩越过屋面' : '升起空钩', '还需升高 ' + fmt(travel - st.h) + ' 再平移'];
  }
  const order = aim.depthMeters > aim.sideMeters ? [aim.depth, aim.side] : [aim.side, aim.depth];
  const keys = order.filter(Boolean);
  return [
    keys.map((k) => letter[k]).join(''),
    up ? '送往屋面' : '移到料场',
    keys.map((k) => title[k] + ' ' + fmt(k === aim.side ? aim.sideMeters : aim.depthMeters)).join('　'),
  ];
}

function drawScope(ctx, st, axes) {
  const gold = '#ffda89',
    mint = '#89e3bf',
    white = '#f7f5e9';
  const stroke = (x, y, a, b, color, width = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(a, b);
    ctx.stroke();
  };
  const circle = (x, y, r, color, fill = false, width = 1) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = width;
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  };
  ctx.setTransform(2, 0, 0, 2, 110, 110);
  ctx.clearRect(-55, -55, 110, 110);
  circle(0, 0, 46, '#ffffff35');
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20,
      s = Math.sin(a),
      c = Math.cos(a);
    stroke(s * 46, c * 46, s * (i % 5 ? 43 : 40), c * (i % 5 ? 43 : 40), '#ffffff55');
  }
  if (st.bucketPos) {
    const heading = Math.atan2(axes.right.z, axes.right.x);
    for (const sign of [1, -1]) {
      const a = st.aim.angle - heading;
      circle(Math.cos(a) * 35 * sign, Math.sin(a) * 35 * sign, 6, sign > 0 ? gold : '#91a5ab', sign > 0);
    }
    const a = st.angle - heading;
    stroke(0, 0, Math.cos(a) * 35, Math.sin(a) * 35, st.aim.aligned ? mint : white, 3);
    circle(Math.cos(a) * 35, Math.sin(a) * 35, 4, white, true);
    circle(0, 0, 6, '#0e242c', true);
    circle(0, 0, 5, white);
  } else {
    stroke(-38, 0, 38, 0, '#ffffff38');
    stroke(0, -38, 0, 38, '#ffffff38');
    circle(0, 0, 12, st.aligned ? mint : gold, false, 2);
    if (st.target) {
      const x = (st.x - st.target.x) * axes.sideX + (st.z - st.target.z) * axes.sideZ;
      const y = -((st.x - st.target.x) * axes.depthX + (st.z - st.target.z) * axes.depthZ);
      const scale = 40 / (Math.hypot(x, y) + 2);
      stroke(x * scale, y * scale, 0, 0, '#ffffff70');
      circle(x * scale, y * scale, 5, st.aligned ? mint : white, true);
    }
  }
}

export function createMachinePanel(
  root,
  { id, text, onFinish, onRetry, attempts, keys, clear, press, canPress, reset, overview, home },
) {
  const crane = id === 'tower-crane';
  const panel = node(root, 'mach');
  panel.id = id;
  panel.hidden = true;
  const rail = node(panel, 'mach-rail');
  const head = node(rail, 'mach-top');
  node(head, 'mach-index', crane ? '02   /   主体施工' : '01   /   基坑开挖');
  const attempt = node(head, 'mach-attempt');
  const name = node(rail, 'mach-name');
  node(name, '', crane ? '塔吊运梁' : '挖掘机装车');
  const time = node(name, 'mach-clock');
  const stats = node(rail, 'mach-stats');
  const meter = node(rail, 'mach-meter');
  const monitor = node(rail, 'mach-monitor');
  const scope = node(monitor, 'mach-scope', '', 'canvas');
  scope.width = scope.height = 220;
  const ctx = scope.getContext('2d');
  const readings = node(monitor, 'mach-readings');
  const target = node(readings, 'mach-target');
  const height = node(readings, 'mach-value');
  const offset = node(readings, 'mach-value');
  const guide = node(rail, 'mach-guide');
  guide.setAttribute('role', 'status');
  const advice = node(guide, 'mach-advice');
  const prompt = node(guide, 'mach-prompt');
  const more = node(guide, 'mach-more');
  const deck = node(rail, 'mach-deck');
  const controls = crane
    ? { A: '左移', D: '右移', W: '前移', S: '后移', Q: '升钩', E: '降钩' }
    : { A: '逆时针转', D: '顺时针转', W: '抬臂', S: '下挖', Q: '收斗', E: '卸土' };
  const touches = new Map();
  const buttons = [];
  const active = () => !panel.hidden && !finished && !paused && canPress();
  for (const [code, label] of Object.entries(controls)) {
    const button = node(deck, 'mach-key', '', 'button');
    button.type = 'button';
    button.dataset.key = code;
    node(button, '', code, 'kbd');
    node(button, '', label, 'span');
    const down = (e) => {
      if (!active() || e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, code);
      press(code, true);
    };
    const up = (e) => {
      if (!touches.delete(e.pointerId)) return;
      if (![...touches.values()].includes(code)) press(code, false);
    };
    button.addEventListener('pointerdown', down);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, up);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    button.addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'Enter') && active()) {
        e.preventDefault();
        if (!e.repeat) press(code, true);
      }
    });
    const release = () => press(code, false);
    button.addEventListener('keyup', release);
    button.addEventListener('blur', release);
    buttons.push([code, button]);
  }
  const foot = node(rail, 'mach-foot', '长按按键或按钮操作 · 拖动画面转动视角');
  const result = node(rail, 'mach-result hands-on-result');
  const actions = node(rail, 'mach-actions');
  const btn = (parent, label, callback, cls = '') => {
    const button = node(parent, cls, label, 'button');
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  };
  const retry = btn(actions, '再试一次', onRetry, 'hands-on-retry');
  const next = btn(
    actions,
    '继续',
    () => {
      const key = session.result;
      hide();
      onFinish(key);
    },
    'hands-on-next',
  );
  const bar = node(panel, 'mach-toolbar');
  btn(bar, '复位  R', reset);
  btn(bar, '俯视', overview);
  const pause = btn(bar, '暂停', () => setPaused(!paused));
  btn(bar, '主页', home);
  const message = node(panel, 'mach-message');
  const label = node(panel, 'mach-tag');
  let session,
    render,
    finished = false,
    paused = false,
    noticeUntil = 0;
  function setPaused(value) {
    if (panel.hidden || finished) return;
    paused = value;
    touches.clear();
    clear();
    set(pause, value ? '继续操作' : '暂停');
    panel.classList.toggle('paused', paused);
    update();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
  });
  function hide() {
    touches.clear();
    clear();
    panel.hidden = true;
    session = null;
    root.classList.remove('mach-active');
  }
  function update() {
    if (!session || finished) return;
    const { st, step, aim, axes } = render(session);
    const t = Math.ceil(st.left);
    set(time, String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
    time.classList.toggle('urgent', t <= 15);
    const done = crane ? st.placed : Math.round((st.trucks + st.truckFill) / EXC_LOAD);
    const total = crane ? st.total : Math.round(st.total / EXC_LOAD);
    while (meter.children.length < total) node(meter, '', '', 'i');
    [...meter.children].forEach((n, i) => n.classList.toggle('full', i < done));
    set(
      stats,
      crane
        ? '已就位 ' + done + ' / ' + total + ' 根　  碰撞 ' + st.bumps + ' 次'
        : '装满 ' + st.trucks + ' / ' + st.total + ' 车　' + done + ' / ' + total + ' 斗　洒落 ' + st.spills,
    );
    const ready = st.phase === 'done' ? st.result === 'A' : crane ? st.aligned : st.aim.ready;
    const name =
      st.phase === 'done'
        ? '作业结束'
        : crane
          ? st.target
            ? (st.carrying >= 0 ? '屋面' : '料场') + ' 0' + (st.target.index + 1)
            : '作业完成'
          : st.phase === 'dig'
            ? '取土区'
            : '卸料区';
    set(target, name);
    set(height, (crane ? '钩高  ' : '斗高  ') + fmt(crane ? st.h : st.bucketPos.y));
    set(
      offset,
      crane ? '摆幅  ' + fmt(st.sway) : '铲斗  ' + (st.load ? '满载' : st.bucket > 0.75 ? '已翻开' : '空斗'),
    );
    offset.classList.toggle('warn', crane && st.swaySpeed >= CRANE_SLOW);
    drawScope(ctx, st, axes);
    const [hot, cmd, detail] = machineGuide(st, step, aim);
    set(
      advice,
      paused
        ? '已暂停'
        : !session.elapsed
          ? '长按金色键开始计时'
          : hot
            ? '长按  ' + hot.split('').join(' + ')
            : '现场提示',
    );
    set(prompt, paused ? '操作已暂停' : cmd);
    set(more, paused ? '点右上角「继续操作」返回' : detail);
    panel.classList.toggle('aligned', ready);
    for (const [k, button] of buttons) {
      button.classList.toggle('hint', !paused && hot.includes(k));
      button.classList.toggle('pressed', !!keys(k));
    }
    set(label, name + (ready ? '  ✓' : ''));
    message.hidden = session.elapsed >= noticeUntil || paused;
  }
  return {
    start(s, reader) {
      session = s;
      render = reader;
      finished = false;
      noticeUntil = 0;
      root.classList.add('mach-active');
      panel.hidden = false;
      guide.hidden = deck.hidden = foot.hidden = pause.hidden = false;
      actions.hidden = result.hidden = true;
      const a = attempts();
      set(attempt, '第 ' + a.attempt + ' / ' + a.attempts + ' 次');
      setPaused(false);
    },
    update,
    hide,
    key(k, down) {
      press(k, down, true);
    },
    locate(point, camera) {
      if (!point || finished || paused) {
        label.hidden = true;
        return;
      }
      const v = point.project(camera),
        x = ((v.x + 1) * innerWidth) / 2,
        y = ((1 - v.y) * innerHeight) / 2;
      label.hidden =
        v.z > 1 ||
        v.z < -1 ||
        x < (rail.offsetWidth > innerWidth * 0.8 ? 56 : rail.offsetWidth + 90) ||
        x > innerWidth - 62 ||
        y < 100 ||
        y > innerHeight - 8;
      if (!label.hidden)
        label.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)';
    },
    notify(events) {
      const note = events.bumped
        ? '碰到已装钢梁 · 请升钩'
        : events.placed
          ? '钢梁就位  +1'
          : events.picked
            ? '挂钩完成'
            : events.spilled
              ? '未对准 · 洒落一斗'
              : events.truckDone
                ? '装满一车'
                : events.dumped
                  ? '装车  +1 斗'
                  : events.dug
                    ? '已装满铲斗'
                    : '';
      if (!note) return;
      set(message, note);
      noticeUntil = session.elapsed + 1.25;
      message.classList.toggle('warn', events.bumped || events.spilled);
    },
    finish() {
      update();
      finished = true;
      clear();
      touches.clear();
      message.hidden = label.hidden = guide.hidden = deck.hidden = foot.hidden = pause.hidden = true;
      actions.hidden = result.hidden = false;
      result.dataset.key = session.result;
      set(result, text.result[session.result]);
      const status = attempts();
      retry.hidden = !status.canRetry;
      set(retry, HANDSON_TEXT.retry.replace('{left}', status.left));
      set(next, status.canRetry ? HANDSON_TEXT.settle : text.next);
      (retry.hidden ? next : retry).focus({ preventScroll: true });
    },
    get paused() {
      return paused;
    },
    get finished() {
      return finished;
    },
    get visible() {
      return !panel.hidden;
    },
    pause() {
      setPaused(true);
    },
  };
}
