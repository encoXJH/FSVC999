// 工地调度：点楼打开指派小卡。
import { PACKAGES, PHASES } from '../data/packages.js';
import { TRADES } from '../data/trades.js';
import { DISPATCH_IDLE } from '../data/config.js';
import { phaseWu } from '../effects.js';
import { DISPATCH_TEXT as T } from '../data/dispatch-text.js';
import { idleResources } from '../needs.js';
import { phaseTrades } from '../alloc.js';

const CREW_TRADES = ['earth', 'structure', 'finish'];
const LOCK_MAX = 5;   // commands.js 对单条指派的上限
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createDispatchPanel(root, state, { onAssign, onPriority } = {}) {
  // 指派小卡：点了楼才出现
  const card = el('div', 'dispatch-card-pop');
  card.id = 'dispatch-panel';
  card.hidden = true;
  const head = el('div', 'dispatch-head');
  const close = el('button', 'dispatch-close', T.panel.close);
  close.type = 'button';
  close.addEventListener('click', () => { openPkg = null; renderCard(latest); });
  head.append(close);
  const body = el('div', 'dispatch-body');
  card.append(head, body);
  root.appendChild(card);

  let openPkg = null;
  let latest = null;
  const refresh = () => renderCard(latest);

  // 浏览器只在按下和松开落在同一个元素上时才触发点击。面板每 0.1 秒刷新一次，
  // 施工推进时进度和闲置数一直在变，所以可点的元素（加减按钮）不能每次刷新都重建：
  // 结构（哪些工种行）变了才重建，其余只原地改文字和禁用状态。
  let cardKey = '';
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

  return {
    update(assignments) { latest = assignments; refresh(); },
    open(pkgId) { if (PACKAGES[pkgId]) { openPkg = pkgId; refresh(); } },
    close() { openPkg = null; refresh(); },
    get openPkg() { return openPkg; },
    // 动手玩法期间把小卡收起来，不挡画面
    setVisible(next) {
      card.style.display = next ? '' : 'none';
    },
  };
}
