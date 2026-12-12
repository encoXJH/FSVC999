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
  close.addEventListener('click', () => { openPkg = null; render(latest); });
  head.append(close);
  const body = el('div', 'dispatch-body');
  card.append(head, body);
  root.appendChild(card);

  let openPkg = null;
  let latest = null;
  const refresh = () => render(latest);

  // 浏览器只在按下和松开落在同一个元素上时才触发点击。面板每 0.1 秒刷新一次，
  // 施工推进时进度和闲置数一直在变，所以可点的元素（待办标牌、加减按钮）不能每次刷新都重建：
  // 结构（哪些待办、哪些工种行）变了才重建，其余只原地改文字和禁用状态。
  let todoKey = '', cardKey = '';
  const todoItems = [];   // 当前显示的待办标牌，按顺序
  let cardParts = null;   // 指派小卡里会变的节点

  // 建一行加减器。onChange(delta) 用的是点击时的最新值（见 updateStepper）。
  function stepper(onChange) {
    const row = el('div', 'dispatch-row');
    const minus = el('button', 'dispatch-step', '−');
    const plus = el('button', 'dispatch-step', '＋');
    const labelEl = el('span', 'dispatch-label', '');
    const valueEl = el('span', 'dispatch-value', '0');
    minus.type = 'button'; plus.type = 'button';
    minus.addEventListener('click', () => onChange(-1));
    plus.addEventListener('click', () => onChange(1));
    row.append(labelEl, minus, valueEl, plus);
    return { row, labelEl, minus, plus, valueEl, value: 0, max: 0 };
  }
  // 原地更新一行：文字、数值、上下限、加减按钮的可用状态和读屏标签
  function updateStepper(part, label, value, max) {
    part.labelEl.textContent = label;
    part.valueEl.textContent = String(value);
    part.minus.disabled = value <= 0;
    part.plus.disabled = value >= max;
    part.minus.setAttribute('aria-label', `${label} 减一`);
    part.plus.setAttribute('aria-label', `${label} 加一`);
    part.value = value;
    part.max = max;
  }

  function renderCard(assignments) {
    card.hidden = !openPkg;
    if (!openPkg) { cardParts = null; cardKey = ''; return; }
    const pkg = state.packages[openPkg];
    const def = PACKAGES[openPkg];
    const phaseId = def.phases[pkg.phaseIdx];
    const idle = idleResources(state, assignments);
    const slot = assignments?.[openPkg] || {};
    const stageTrades = phaseTrades(phaseId);
    const paused = pkg.priority === 'paused';
    // 结构键：哪个包、哪些工种行、是否暂停。结构没变就不重建按钮。
    const structure = JSON.stringify([openPkg, phaseId, pkg.doneDay ? 1 : 0, stageTrades, paused]);
    if (structure !== cardKey) {
      cardKey = structure;
      body.replaceChildren();
      const pauseBtn = el('button', 'dispatch-pause', paused ? T.panel.resume : T.panel.pause);
      pauseBtn.type = 'button';
      pauseBtn.title = T.panel.pauseHint;
      // 暂停状态在结构键里，所以按钮建好后的点击对应现在的状态
      pauseBtn.addEventListener('click', () => onPriority?.(openPkg, paused ? 'normal' : 'paused'));
      const phaseEl = el('div', 'dispatch-phase', '');
      body.append(el('div', 'dispatch-pkg', def.name), phaseEl, pauseBtn,
        el('p', 'dispatch-hint', fill(T.panel.hint, { idle: Math.round(DISPATCH_IDLE * 100) })));
      // 队伍：每个工种一行。只列这一阶段用得上的工种（室外阶段两种都可以）。
      // 上限 = 这一阶段的工作面上限和指令上限取小。
      // 已经在干、但没指派的队伍也在工作面上，所以"在干 3、上限 3、已指派 0"时仍可以加到 3：
      // 指派的是这 3 个本身。玩家不需要先把工作面腾出来。
      const steppers = [];
      for (const trade of CREW_TRADES) {
        if (!stageTrades.includes(trade)) continue;
        const part = stepper((delta) => onAssign?.({ op: 'lock', pkg: openPkg, trade, n: part.value + delta }));
        body.appendChild(part.row);
        steppers.push({ trade, part });
      }
      const cranePart = stepper((delta) => onAssign?.({ op: 'assign_crane', pkg: openPkg, n: cranePart.value + delta }));
      body.appendChild(cranePart.row);
      cardParts = { phaseEl, steppers, cranePart };
    }
    // 文字和数值：施工推进时一直在变，原地更新
    cardParts.phaseEl.textContent = pkg.doneDay ? T.panel.done : pkg.wait > 0 ? fill(T.panel.waiting, { n: pkg.wait })
      : `${PHASES[phaseId]?.name || phaseId} ${Math.round(pkg.prog / (phaseWu(state, openPkg, phaseId) || 1) * 100)}%`;
    for (const { trade, part } of cardParts.steppers) {
      const max = pkg.doneDay ? 0 : Math.min(def.cap[phaseId] || 0, LOCK_MAX);
      const label = `${TRADES[trade].name}（${fill(T.panel.working, { n: slot[trade] || 0 })}，${fill(T.panel.idle, { n: idle[trade] })}）`;
      updateStepper(part, label, pkg.locks?.[trade] || 0, max);
    }
    const craneMax = pkg.doneDay || !PHASES[phaseId]?.crane ? 0 : Math.min(def.craneNeed || 0, state.cranes.n);
    const craneLabel = `${TRADES.crane.name}（${fill(T.panel.working, { n: slot.cranes || 0 })}，${fill(T.panel.idle, { n: idle.crane })}）`;
    updateStepper(cardParts.cranePart, craneLabel, pkg.craneLock || 0, craneMax);
  }

  // assignments 由主循环在每次刷新时传进来（分配器的结果）；界面自己不调用规则层
  function render(assignments = null) {
    const needs = assignments ? listNeeds(state, assignments) : [];
    const cs = concreteStatus(state);

    // 顶栏混凝土条
    const parts = [fill(T.concrete.stock, { n: Math.round(cs.stock) })];
    if (cs.inTransit > 0) parts.push(fill(T.concrete.inTransit, { n: cs.inTransit }));
    // 还能用几天：按昨天和今天已用量里较大的那个估算（cs.runway）；紧张时直接写"只够 N 天"
    parts.push(cs.stock <= 0 ? T.concrete.empty
      : cs.runway === null ? (cs.usedEver ? T.concrete.idle : T.concrete.daysUnknown)
        : cs.runway <= 0 ? T.concrete.outToday
          : cs.runway < 2 ? fill(T.concrete.daysLow, { n: cs.runway })
            : fill(T.concrete.daysLeft, { n: cs.runway }));
    concreteText.textContent = `${T.concrete.title} ${parts.join(' · ')}`;
    order.disabled = !cs.canOrder;
    order.title = cs.canOrder ? fill(T.concrete.orderHint, { days: CONCRETE_LEAD_DAYS }) : (cs.orders.length >= CONCRETE_MAX_ORDERS ? T.concrete.full : T.concrete.storage);
    concrete.classList.toggle('low', cs.low);
    order.classList.toggle('urgent', cs.low && cs.canOrder);   // 紧张时"订一批"变成实心按钮
    concrete.classList.toggle('out', cs.stock <= 0);

    // 待办标牌：没待办时整列不显示。列表里是哪些待办、什么级别没变就只改文字。
    todo.hidden = !needs.length;
    const shown = needs.slice(0, NEEDS_SHOWN);
    const structure = JSON.stringify([shown.map((n) => [n.id, n.level, n.fix]), needs.length > NEEDS_SHOWN]);
    if (structure !== todoKey) {
      todoKey = structure;
      todo.replaceChildren();
      todoItems.length = 0;
      for (const need of shown) {
        const item = el('button', `dispatch-need ${need.level}`);
        item.type = 'button';
        item.dataset.pkg = need.id;
        const textEl = el('span', 'dispatch-need-text', need.text);
        item.append(
          el('span', 'dispatch-need-level', T.level[need.level]),
          el('span', 'dispatch-need-name', PACKAGES[need.id].name),
          textEl,
        );
        item.title = T.fix[need.fix];
        const entry = { item, textEl, need };
        // 读的是当前显示的待办：标牌被换成同一位置的另一条时，点的就是新的那条
        item.addEventListener('click', () => { openPkg = entry.need.id; refresh(); onLocate?.(openPkg); });
        todo.appendChild(item);
        todoItems.push(entry);
      }
      if (needs.length > NEEDS_SHOWN) todo.appendChild(el('div', 'dispatch-more', `还有 ${needs.length - NEEDS_SHOWN} 处，点楼查看`));
    }
    for (const entry of todoItems) {
      entry.need = needs.find((n) => n.id === entry.need.id) || entry.need;
      entry.textEl.textContent = entry.need.text;
    }
    renderCard(assignments);
  }

  return {
    update(assignments) { latest = assignments; refresh(); },
    open(pkgId) { if (PACKAGES[pkgId]) { openPkg = pkgId; refresh(); } },
    close() { openPkg = null; refresh(); },
    get openPkg() { return openPkg; },
    // 动手玩法期间把待办和小卡收起来，不挡画面
    setVisible(next) {
      todo.style.display = next ? '' : 'none';
      card.style.display = next ? '' : 'none';
      concrete.style.display = next ? '' : 'none';
    },
  };
}
