// src/game/ui/packages.js — 左栏：工程包列表
import { stormPlan } from '../site-machinery.js';
import { PACKAGES, PHASES } from '../data/packages.js';
import { packageWu, phaseWu } from '../effects.js';
import { canWork } from '../alloc.js';

const PRIORITY_NAMES = { high: '优先', normal: '正常', low: '靠后', paused: '暂停' };

export function createPackagesPanel(root, state, onSelect, onPriority) {
  const el = document.createElement('div');
  el.id = 'hud-packages';
  root.appendChild(el);

  const items = new Map();
  for (const [id, def] of Object.entries(PACKAGES)) {
    const item = document.createElement('div');
    item.className = 'pkg-item';
    item.dataset.pkg = id;
    item.innerHTML = `
      <div class="name"><span class="n"></span><span class="crane-warn" style="display:none">⚠</span></div>
      <div class="phase"></div>
      <div class="bar"><i></i></div>
      <div class="priority"></div>
    `;
    item.addEventListener('click', () => onSelect(id));
    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const cur = state.packages[id].priority;
      const next = { normal: 'high', high: 'low', low: 'paused', paused: 'normal' }[cur];
      onPriority(id, next);
    });
    el.appendChild(item);
    items.set(id, {
      root: item,
      name: item.querySelector('.n'),
      craneWarn: item.querySelector('.crane-warn'),
      phase: item.querySelector('.phase'),
      bar: item.querySelector('.bar i'),
      priority: item.querySelector('.priority'),
    });
  }

  let lastText = new Map();
  function setText(el, key, text) {
    if (lastText.get(key) === text) return;
    lastText.set(key, text);
    el.textContent = text;
  }

  // assignments 是分配器的结果（每包实际分到的塔吊数）；不传就不显示塔吊警告。
  function update(assignments) {
    const restricted = stormPlan(state).restricted;
    for (const [id, def] of Object.entries(PACKAGES)) {
      const pkg = state.packages[id];
      const item = items.get(id);
      const totalWu = packageWu(state, id);
      const pct = Math.round(pkg.wuDone / totalWu * 100);
      const phase = def.phases[pkg.phaseIdx];
      const phasePct = pkg.doneDay ? 100 : Math.round(pkg.prog / (phaseWu(state, id, phase) || 1) * 100);
      const phaseName = pkg.doneDay ? '完工' : (pkg.wait > 0 ? `验收等待 ${pkg.wait}天` : (PHASES[phase]?.name || phase));

      setText(item.name, id + 'n', `${id} ${def.name}`);
      setText(item.phase, id + 'p', pkg.doneDay ? '完工' : `${phaseName} ${phasePct}%`);
      if (item.lastPct !== pct) { item.lastPct = pct; item.bar.style.width = pct + '%'; }
      setText(item.priority, id + 'pr', PRIORITY_NAMES[pkg.priority]);
      const cls = `pkg-item ${pkg.priority}`;
      if (item.lastCls !== cls) { item.lastCls = cls; item.root.className = cls; }

      // 塔吊不够的包亮红灯：看分配器实际分到几台。暂停中、等验收的楼不分塔吊，不亮（和待办列表同一口径）
      const needCrane = !!PHASES[phase]?.crane && def.craneNeed > 0 && !pkg.doneDay && canWork(state, id);
      const got = assignments?.[id]?.cranes || 0;
      const craneShort = !restricted && !!assignments && needCrane && got < def.craneNeed;
      if (item.lastShort !== craneShort) { item.lastShort = craneShort; item.craneWarn.style.display = craneShort ? 'inline' : 'none'; }
    }
  }

  return { update };
}
