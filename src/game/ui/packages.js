// src/game/ui/packages.js — 左栏：工程包列表
import { PACKAGES, PHASES } from '../data/packages.js';
import { packageWu, phaseWu } from '../effects.js';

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

  function update() {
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
      item.bar.style.width = pct + '%';
      setText(item.priority, id + 'pr', PRIORITY_NAMES[pkg.priority]);
      item.root.className = `pkg-item ${pkg.priority}`;

      // 塔吊不够的包亮红灯
      const needCrane = PHASES[phase]?.crane && def.craneNeed > 0;
      const craneShort = needCrane && (pkg._craneGot || 0) < def.craneNeed;
      item.craneWarn.style.display = craneShort ? 'inline' : 'none';
    }
  }

  return { update };
}
