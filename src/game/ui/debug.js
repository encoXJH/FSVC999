// F2 调试面板：状态、资源分配、跳转、事件
import { PACKAGES } from '../data/packages.js';
import { allocate, phaseTrades } from '../alloc.js';
import { phaseWu } from '../effects.js';

export function createDebugPanel(root, state, api) {
  const el = document.createElement('div');
  el.id = 'debug-panel';
  el.innerHTML = `
    <div class="debug-head"><strong>调试面板</strong><span data-fps></span><button data-close>F2</button></div>
    <div class="debug-summary"></div>
    <div class="debug-actions">
      <input data-jump type="number" min="1" max="1199" value="500" title="目标天数"><button data-jump-go>快进</button>
      <button data-cash>加 1,000 万</button>
      <input data-event value="E04" maxlength="12" title="事件 ID"><button data-event-go>触发</button>
    </div>
    <div class="debug-packages"></div>
  `;
  root.appendChild(el);

  const fpsEl = el.querySelector('[data-fps]');
  const summaryEl = el.querySelector('.debug-summary');
  const packagesEl = el.querySelector('.debug-packages');
  const rows = new Map();
  for (const [id, def] of Object.entries(PACKAGES)) {
    const row = document.createElement('div');
    row.className = 'debug-package';
    const name = document.createElement('span');
    name.textContent = `${id} ${def.name}`;
    const phase = document.createElement('span');
    const assigned = document.createElement('span');
    row.append(name, phase, assigned);
    packagesEl.appendChild(row);
    rows.set(id, { phase, assigned });
  }

  el.querySelector('[data-close]').addEventListener('click', () => toggle(false));
  el.querySelector('[data-jump-go]').addEventListener('click', () => api.jump(Number(el.querySelector('[data-jump]').value)));
  el.querySelector('[data-cash]').addEventListener('click', () => api.addCash(1000));
  el.querySelector('[data-event-go]').addEventListener('click', () => api.triggerEvent(el.querySelector('[data-event]').value.trim().toUpperCase()));

  function toggle(show = el.style.display === 'none') {
    el.style.display = show ? '' : 'none';
  }
  // assignments 由调用方传入（界面刷新时已经算过一次），这里不再重复计算
  function update(fps, assignments = allocate(state)) {
    if (el.style.display === 'none') return;
    fpsEl.textContent = `${fps.toFixed(1)} FPS`;
    summaryEl.textContent = `种子 ${state.seed}｜第 ${state.day} 天｜张力 ${(state.director?.T || 0).toFixed(1)}`;
    for (const [id, def] of Object.entries(PACKAGES)) {
      const pkg = state.packages[id];
      const phase = pkg.doneDay ? '完工' : def.phases[pkg.phaseIdx];
      const wu = phaseWu(state, id, phase);
      const assignment = assignments[id] || {};
      const trades = phaseTrades(phase);
      const crews = trades.map((trade) => `${trade} ${assignment[trade] || 0}`).join('｜');
      rows.get(id).phase.textContent = pkg.doneDay ? '完工' : `${phase} ${pkg.prog.toFixed(1)}/${wu}`;
      rows.get(id).assigned.textContent = pkg.doneDay ? '—' : `${crews || '无'}｜吊 ${assignment.cranes || 0}`;
    }
  }

  return { update, toggle, get visible() { return el.style.display !== 'none'; } };
}
