// src/game/ui/metrics.js — 右栏：指标、队伍、政策
import { TRADES } from '../data/trades.js';
import { POLICIES } from '../data/policies.js';

export function createMetricsPanel(root, state, onCrew, onPolicy) {
  const el = document.createElement('div');
  el.id = 'hud-right';
  el.innerHTML = `
    <div class="metrics">
      <div class="metric-row"><span class="label">质量</span><span class="value" data-m="quality"></span></div>
      <div class="metric-bar"><i data-mb="quality"></i></div>
      <div class="metric-row"><span class="label">安全</span><span class="value" data-m="safety"></span></div>
      <div class="metric-bar"><i data-mb="safety"></i></div>
      <div class="metric-row"><span class="label">士气</span><span class="value" data-m="morale"></span></div>
      <div class="metric-bar"><i data-mb="morale"></i></div>
      <div class="metric-row"><span class="label">信任</span><span class="value" data-m="trust"></span></div>
      <div class="metric-bar"><i data-mb="trust"></i></div>
    </div>
    <hr style="border-color:var(--border)">
    <div class="crews"></div>
    <hr style="border-color:var(--border)">
    <div class="policies"></div>
  `;
  root.appendChild(el);

  // 队伍
  const crewsEl = el.querySelector('.crews');
  const crewRows = new Map();
  for (const [id, def] of Object.entries(TRADES)) {
    if (id === 'crane') continue;
    const row = document.createElement('div');
    row.className = 'crew-row';
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = def.name;
    const n = document.createElement('span');
    n.className = 'n';
    const actions = document.createElement('span');
    for (const delta of [-1, 1]) {
      const button = document.createElement('button');
      button.dataset.a = String(delta);
      button.title = `${delta < 0 ? '减少' : '增加'}${def.name}`;
      button.textContent = delta < 0 ? '−' : '＋';
      actions.appendChild(button);
    }
    row.append(label, n, actions);
    row.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => onCrew(id, Number(b.dataset.a)));
    });
    crewsEl.appendChild(row);
    crewRows.set(id, row.querySelector('.n'));
  }
  // 塔吊
  const craneRow = document.createElement('div');
  craneRow.className = 'crew-row';
  const craneLabel = document.createElement('span');
  craneLabel.className = 'label';
  craneLabel.textContent = '塔吊';
  const craneN = document.createElement('span');
  craneN.className = 'n';
  const craneActions = document.createElement('span');
  for (const delta of [-1, 1]) {
    const button = document.createElement('button');
    button.dataset.a = String(delta);
    button.title = delta < 0 ? '退租塔吊' : '租用塔吊';
    button.textContent = delta < 0 ? '−' : '＋';
    craneActions.appendChild(button);
  }
  craneRow.append(craneLabel, craneN, craneActions);
  craneRow.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => onCrew('crane', Number(b.dataset.a)));
  });
  crewsEl.appendChild(craneRow);
  crewRows.set('crane', craneRow.querySelector('.n'));

  // 政策
  const policiesEl = el.querySelector('.policies');
  const policySels = new Map();
  for (const [id, def] of Object.entries(POLICIES)) {
    const row = document.createElement('div');
    row.className = 'policy-row';
    const sel = document.createElement('select');
    for (const opt of Object.values(def.options)) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.name;
      sel.appendChild(o);
    }
    sel.value = state.policies[id];
    sel.addEventListener('change', () => onPolicy(id, sel.value));
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = def.name;
    row.append(label, sel);
    policiesEl.appendChild(row);
    policySels.set(id, sel);
  }

  const metricEls = {};
  for (const m of ['quality', 'safety', 'morale', 'trust']) {
    metricEls[m] = { v: el.querySelector(`[data-m="${m}"]`), b: el.querySelector(`[data-mb="${m}"]`) };
  }

  let lastText = new Map();
  const lastMetrics = new Map();
  function flashMetric(el, direction) {
    el._flash?.cancel();
    el._flash = el.animate([
      { color: direction > 0 ? '#91d89d' : '#ef9185' },
      { color: '#f3c873' },
    ], { duration: 450, easing: 'ease-out' });
  }
  function setText(el, key, text) {
    if (lastText.get(key) === text) return;
    lastText.set(key, text);
    el.textContent = text;
  }

  function update() {
    for (const m of ['quality', 'safety', 'morale', 'trust']) {
      const v = Math.round(state.metrics[m]);
      setText(metricEls[m].v, m, v);
      if (lastMetrics.has(m) && lastMetrics.get(m) !== v) flashMetric(metricEls[m].v, v - lastMetrics.get(m));
      lastMetrics.set(m, v);
      const width = v + '%';
      if (metricEls[m].b.style.width !== width) metricEls[m].b.style.width = width;
    }
    for (const [id, nEl] of crewRows) {
      const n = id === 'crane' ? state.cranes.n : state.crews[id].n;
      const batches = id === 'crane' ? state.cranes.incoming : state.crews[id].incoming;
      const incoming = batches.reduce((sum, batch) => sum + batch.n, 0);
      setText(nEl, 'crew' + id, incoming > 0 ? `${n}(+${incoming})` : String(n));
    }
    for (const [id, sel] of policySels) {
      if (sel.value !== state.policies[id]) sel.value = state.policies[id];
    }
  }

  return { update };
}
