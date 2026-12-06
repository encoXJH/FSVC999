// src/game/ui/dispatch.js — 工地调度（T24）：待办标牌 + 指派小卡 + 顶栏的混凝土条
// 所有文字用 textContent 写入，来自 data/dispatch-text.js；界面不判定任何规则，只把玩家的操作回调出去。
// 布局原则：画面优先。待办是贴在画面左沿的一列小标牌，没有待办时整列不显示；
// 指派是小卡，只在玩家点了楼或待办时出现；混凝土库存并入顶栏，不占面板。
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
const NEEDS_SHOWN = 5;   // 待办标牌最多同时显示几条
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createDispatchPanel(root, state, { onLocate, onAssign, onOrder, onPriority } = {}) {
  // 待办：贴在画面左沿的一列小标牌
  const todo = el('div', 'dispatch-todo');
  todo.id = 'dispatch-todo';
  todo.setAttribute('role', 'status');
  root.appendChild(todo);

  // 顶栏里的混凝土条：库存、够用几天、下单
  const concrete = el('div', 'dispatch-concrete');
  concrete.id = 'dispatch-concrete';
  const concreteText = el('span', 'dispatch-concrete-text');
  const order = el('button', 'dispatch-order', T.concrete.order);
  order.type = 'button';
  order.addEventListener('click', () => onOrder?.());
  concrete.append(concreteText, order);
  root.appendChild(concrete);

  // 指派小卡：点了楼或待办才出现
  const card = el('div', 'dispatch-card-pop');
  card.id = 'dispatch-panel';
  card.hidden = true;
  const head = el('div', 'dispatch-head');
  const close = el('button', 'dispatch-close', T.panel.close);
  close.type = 'button';
  close.addEventListener('click', () => { openPkg = null; lastKey = ''; render(latest); });
  head.append(close);
  const body = el('div', 'dispatch-body');
  card.append(head, body);
  root.appendChild(card);

  let openPkg = null;
  let lastKey = '';
  let latest = null;
  const refresh = () => render(latest);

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

  function renderCard(assignments) {
    body.replaceChildren();
    card.hidden = !openPkg;
    if (!openPkg) return;
    const pkg = state.packages[openPkg];
    const def = PACKAGES[openPkg];
    const phaseId = def.phases[pkg.phaseIdx];
    const phaseText = pkg.doneDay ? T.panel.done : pkg.wait > 0 ? fill(T.panel.waiting, { n: pkg.wait })
      : `${PHASES[phaseId]?.name || phaseId} ${Math.round(pkg.prog / (phaseWu(state, openPkg, phaseId) || 1) * 100)}%`;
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
    const cs = concreteStatus(state);
    // 内容没变就不重画，避免打断点击
    const key = JSON.stringify([needs.map((n) => [n.id, n.level, n.text, n.fix]), [Math.round(cs.stock), cs.inTransit, cs.daysLeft, cs.canOrder], openPkg,
      openPkg ? CREW_TRADES.map((t) => state.packages[openPkg].locks?.[t] || 0).concat(state.packages[openPkg].craneLock || 0) : null,
      idle, openPkg ? [state.packages[openPkg].phaseIdx, Math.round(state.packages[openPkg].prog), state.packages[openPkg].wait, state.packages[openPkg].priority] : null]);
    if (key === lastKey) return;
    lastKey = key;

    // 顶栏混凝土条
    const parts = [fill(T.concrete.stock, { n: Math.round(cs.stock) })];
    if (cs.inTransit > 0) parts.push(fill(T.concrete.inTransit, { n: Math.round(cs.inTransit) }));
    parts.push(cs.stock <= 0 ? T.concrete.empty : cs.daysLeft === null ? T.concrete.daysUnknown : fill(T.concrete.daysLeft, { n: cs.daysLeft }));
    concreteText.textContent = `${T.concrete.title} ${parts.join(' · ')}`;
    order.disabled = !cs.canOrder;
    order.title = cs.canOrder ? fill(T.concrete.orderHint, { days: CONCRETE_LEAD_DAYS }) : (cs.orders.length >= CONCRETE_MAX_ORDERS ? T.concrete.full : T.concrete.storage);
    concrete.classList.toggle('low', cs.stock > 0 && cs.daysLeft !== null && cs.daysLeft < 2);
    concrete.classList.toggle('out', cs.stock <= 0);

    // 待办标牌：没待办时整列不显示
    todo.replaceChildren();
    todo.hidden = !needs.length;
    for (const need of needs.slice(0, NEEDS_SHOWN)) {
      const item = el('button', `dispatch-need ${need.level}`);
      item.type = 'button';
      item.dataset.pkg = need.id;
      item.append(
        el('span', 'dispatch-need-level', T.level[need.level]),
        el('span', 'dispatch-need-name', PACKAGES[need.id].name),
        el('span', 'dispatch-need-text', need.text),
      );
      item.title = T.fix[need.fix];
      item.addEventListener('click', () => { openPkg = need.id; lastKey = ''; refresh(); onLocate?.(need.id); });
      todo.appendChild(item);
    }
    if (needs.length > NEEDS_SHOWN) todo.appendChild(el('div', 'dispatch-more', `还有 ${needs.length - NEEDS_SHOWN} 处，点楼查看`));
    renderCard(assignments);
  }

  return {
    update(assignments) { latest = assignments; refresh(); },
    open(pkgId) { if (PACKAGES[pkgId]) { openPkg = pkgId; lastKey = ''; refresh(); } },
    close() { openPkg = null; lastKey = ''; refresh(); },
    get openPkg() { return openPkg; },
    // 动手玩法期间把待办和小卡收起来，不挡画面
    setVisible(next) {
      todo.style.display = next ? '' : 'none';
      card.style.display = next ? '' : 'none';
      concrete.style.display = next ? '' : 'none';
    },
  };
}
