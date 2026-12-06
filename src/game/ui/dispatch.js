// src/game/ui/dispatch.js — 工地调度面板（T24）：待办列表 + 点楼指派
// 所有文字用 textContent 写入，来自 data/dispatch-text.js；界面不判定任何规则，只把玩家的操作回调出去。
import { PACKAGES, PHASES } from '../data/packages.js';
import { TRADES } from '../data/trades.js';
import { DISPATCH_IDLE } from '../data/config.js';
import { phaseWu } from '../effects.js';
import { DISPATCH_TEXT as T } from '../data/dispatch-text.js';
import { listNeeds, idleResources } from '../needs.js';
import { phaseTrades } from '../alloc.js';
import { concreteStatus } from '../concrete.js';
import { CONCRETE_LEAD_DAYS, CONCRETE_MAX_ORDERS } from '../data/config.js';

const CREW_TRADES = ['earth', 'structure', 'finish'];
const LOCK_MAX = 5;   // commands.js 对单条指派的上限
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createDispatchPanel(root, state, { onLocate, onAssign, onOrder, onPriority, onClose } = {}) {
  const panel = el('div', 'dispatch-panel');
  panel.id = 'dispatch-panel';
  // 收起后只留一个按钮；点楼或点按钮都能打开
  const toggle = el('button', 'dispatch-toggle', T.title);
  toggle.type = 'button';
  toggle.hidden = true;
  toggle.addEventListener('click', () => setOpen(true));
  root.appendChild(toggle);
  const head = el('div', 'dispatch-head');
  const title = el('strong', '', T.title);
  const close = el('button', 'dispatch-close', T.panel.close);
  close.type = 'button';
  close.addEventListener('click', () => { openPkg = null; setOpen(false); onClose?.(); });
  head.append(title, close);
  const todo = el('div', 'dispatch-todo');
  // 混凝土：库存、在途、还能用几天，下单按钮
  const concrete = el('div', 'dispatch-concrete');
  const concreteText = el('div', 'dispatch-concrete-text');
  const order = el('button', 'dispatch-order', T.concrete.order);
  order.type = 'button';
  order.addEventListener('click', () => onOrder?.());
  concrete.append(concreteText, order);
  const body = el('div', 'dispatch-body');
  panel.append(head, todo, concrete, body);
  root.appendChild(panel);

  let openPkg = null;
  let lastKey = '';
  let latest = null;
  // 窄屏（手机、平板竖屏）默认收起：面板会挡住大半个画面；点"调度"按钮或点楼再打开
  let open = typeof window !== 'undefined' ? window.innerWidth >= 1100 : true;
  const refresh = () => render(latest);
  function setOpen(next) {
    open = next;
    panel.hidden = !open;
    toggle.hidden = open;
    lastKey = '';
    refresh();
  }
  setOpen(open);

  function stepper(label, value, max, onChange) {
    const row = el('div', 'dispatch-row');
    const minus = el('button', 'dispatch-step', '−');
    const plus = el('button', 'dispatch-step', '＋');
    const valueEl = el('span', 'dispatch-value', String(value));
    minus.type = 'button'; plus.type = 'button';
    minus.disabled = value <= 0;
    plus.disabled = value >= max;
    minus.setAttribute('aria-label', `${label} 减一`);
    plus.setAttribute('aria-label', `${label} 加一`);
    minus.addEventListener('click', () => onChange(value - 1));
    plus.addEventListener('click', () => onChange(value + 1));
    row.append(el('span', 'dispatch-label', label), minus, valueEl, plus);
    return row;
  }

  function renderPanel(assignments) {
    body.replaceChildren();
    if (!openPkg) { body.hidden = true; return; }
    body.hidden = false;
    const pkg = state.packages[openPkg];
    const def = PACKAGES[openPkg];
    const phaseId = def.phases[pkg.phaseIdx];
    const phaseText = pkg.doneDay ? T.panel.done : pkg.wait > 0 ? fill(T.panel.waiting, { n: pkg.wait })
      : `${T.panel.phase}：${PHASES[phaseId]?.name || phaseId} ${Math.round(pkg.prog / (phaseWu(state, openPkg, phaseId) || 1) * 100)}%`;
    const idle = idleResources(state, assignments);
    const slot = assignments?.[openPkg] || {};
    const paused = pkg.priority === 'paused';
    const pauseBtn = el('button', 'dispatch-pause', paused ? T.panel.resume : T.panel.pause);
    pauseBtn.type = 'button';
    pauseBtn.title = T.panel.pauseHint;
    pauseBtn.addEventListener('click', () => onPriority?.(openPkg, paused ? 'normal' : 'paused'));
    body.append(el('div', 'dispatch-pkg', def.name), el('div', 'dispatch-phase', phaseText), pauseBtn,
      el('p', 'dispatch-hint', fill(T.panel.hint, { idle: Math.round(DISPATCH_IDLE * 100) })));

    // 队伍：每个工种一行。只列这一阶段用得上的工种（室外阶段两种都可以）。
    // 上限 = 这一阶段的工作面上限和指令上限取小。
    // 已经在干、但没指派的队伍也在工作面上，所以"在干 3、上限 3、已指派 0"时仍可以加到 3：
    // 指派的是这 3 个本身。玩家不需要先把工作面腾出来。
    const stageTrades = phaseTrades(phaseId);
    for (const trade of CREW_TRADES) {
      if (!stageTrades.includes(trade)) continue;
      const locked = pkg.locks?.[trade] || 0;
      const working = slot[trade] || 0;
      const max = pkg.doneDay ? 0 : Math.min(def.cap[phaseId] || 0, LOCK_MAX);
      const label = `${TRADES[trade].name}（${fill(T.panel.working, { n: working })}，${fill(T.panel.idle, { n: idle[trade] })}）`;
      body.appendChild(stepper(label, locked, max, (next) => onAssign?.({ op: 'lock', pkg: openPkg, trade, n: next })));
    }
    const craneLocked = pkg.craneLock || 0;
    const craneMax = pkg.doneDay || !PHASES[phaseId]?.crane ? 0 : Math.min(def.craneNeed || 0, state.cranes.n);
    const craneLabel = `${TRADES.crane.name}（${fill(T.panel.working, { n: slot.cranes || 0 })}，${fill(T.panel.idle, { n: idle.crane })}）`;
    body.appendChild(stepper(craneLabel, craneLocked, craneMax, (next) => onAssign?.({ op: 'assign_crane', pkg: openPkg, n: next })));
  }

  // assignments 由主循环在每次刷新时传进来（分配器的结果）；界面自己不调用规则层
  function render(assignments = null) {
    const needs = assignments ? listNeeds(state, assignments) : [];
    const idle = assignments ? idleResources(state, assignments) : null;
    // 内容没变就不重画，避免打断点击
    const cs0 = concreteStatus(state);
    const key = JSON.stringify([needs.map((n) => [n.id, n.level, n.text, n.fix]), [Math.round(cs0.stock), cs0.inTransit, cs0.daysLeft, cs0.canOrder], openPkg,
      openPkg ? CREW_TRADES.map((t) => state.packages[openPkg].locks?.[t] || 0).concat(state.packages[openPkg].craneLock || 0) : null,
      idle, openPkg ? [state.packages[openPkg].phaseIdx, Math.round(state.packages[openPkg].prog), state.packages[openPkg].wait, state.packages[openPkg].priority] : null]);
    if (key === lastKey) return;
    lastKey = key;

    // 混凝土状态：库存、在途、够用几天；不能下单时按钮禁用并说明原因
    const cs = concreteStatus(state);
    const parts = [fill(T.concrete.stock, { n: Math.round(cs.stock) })];
    if (cs.inTransit > 0) parts.push(fill(T.concrete.inTransit, { n: Math.round(cs.inTransit) }));
    parts.push(cs.stock <= 0 ? T.concrete.empty : cs.daysLeft === null ? T.concrete.daysUnknown : fill(T.concrete.daysLeft, { n: cs.daysLeft }));
    concreteText.textContent = `${T.concrete.title}：${parts.join(' · ')}`;
    order.disabled = !cs.canOrder;
    order.title = cs.canOrder ? fill(T.concrete.orderHint, { days: CONCRETE_LEAD_DAYS }) : (cs.orders.length >= CONCRETE_MAX_ORDERS ? T.concrete.full : T.concrete.storage);

    todo.replaceChildren();
    if (!needs.length) todo.appendChild(el('div', 'dispatch-empty', T.empty));
    for (const need of needs) {
      const item = el('button', `dispatch-need ${need.level}`);
      item.type = 'button';
      item.dataset.pkg = need.id;
      item.append(
        el('span', 'dispatch-need-level', T.level[need.level]),
        el('span', 'dispatch-need-name', PACKAGES[need.id].name),
        el('span', 'dispatch-need-text', need.text),
        el('span', 'dispatch-need-fix', T.fix[need.fix]),
      );
      item.addEventListener('click', () => { openPkg = need.id; lastKey = ''; refresh(); onLocate?.(need.id); });
      todo.appendChild(item);
    }
    renderPanel(assignments);
  }

  return {
    update(assignments) { latest = assignments; refresh(); },
    open(pkgId) { if (PACKAGES[pkgId]) { openPkg = pkgId; setOpen(true); } },
    close() { openPkg = null; setOpen(false); },
    get openPkg() { return openPkg; },
    get visible() { return open; },
  };
}
