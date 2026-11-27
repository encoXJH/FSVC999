// src/game/ui/metrics.js — 现场调度
import { DISPATCH_TEXT as TEXT } from '../data/text.js';
import { TRADES } from '../data/trades.js';
import { POLICIES } from '../data/policies.js';

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function card(panel, title, legend, className) {
  const section = node('section', 'dispatch-card');
  const body = node('div', className);
  section.append(node('h3', 'dispatch-section-title', title), body);
  if (legend) section.appendChild(node('p', 'dispatch-legend', legend));
  panel.appendChild(section);
  return body;
}

function buildHelp() {
  const help = node('details', 'dispatch-help');
  const content = node('div', 'dispatch-help-content');
  content.append(
    node('h3', '', TEXT.resources), node('p', '', TEXT.resourceHelp), node('p', '', TEXT.allocationHelp),
  );
  const plan = node('ol', 'dispatch-plan');
  for (const step of TEXT.planSteps) plan.appendChild(node('li', '', step));
  content.append(node('h3', '', TEXT.planTitle), plan, node('h3', '', TEXT.policies), node('p', '', TEXT.policyHelp));
  const list = node('dl');
  for (const [id, def] of Object.entries(POLICIES)) {
    list.append(node('dt', '', def.name), node('dd', '', TEXT.policyNotes[id]));
  }
  content.appendChild(list);
  help.append(node('summary', '', TEXT.help), content);
  return help;
}

function stepperButton(text, label, onClick) {
  const button = node('button', '', text);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function createResource(body, id, def, onClick) {
  const row = node('div', 'crew-row');
  row.dataset.dispatchTarget = id;
  row.tabIndex = -1;
  const stepper = node('div', 'dispatch-stepper');
  const stationed = node('span', 'n');
  stationed.title = TEXT.stationed.replace('{name}', def.name);
  const minus = stepperButton('−', id === 'crane' ? TEXT.returnCrane : TEXT.less.replace('{name}', def.name), () => onClick(-1));
  const plus = stepperButton('＋', id === 'crane' ? TEXT.rentCrane : TEXT.more.replace('{name}', def.name), () => onClick(1));
  plus.className = 'dispatch-add';
  stepper.append(minus, stationed, plus);
  const pending = node('span', 'dispatch-incoming');
  pending.hidden = true;
  row.append(node('span', 'label', def.name), stepper, pending);
  body.appendChild(row);
  return { row, stationed, pending, minus, plus };
}

function createPolicy(body, id, def, onChange) {
  const row = node('label', 'policy-row');
  row.dataset.dispatchTarget = id;
  const select = node('select');
  select.title = TEXT.policyNotes[id];
  for (const opt of Object.values(def.options)) {
    const option = node('option', '', opt.name);
    option.value = opt.value;
    select.appendChild(option);
  }
  select.addEventListener('change', () => onChange(select.value));
  row.append(node('span', 'label', def.name), select);
  body.appendChild(row);
  return { row, select };
}

export function createMetricsPanel(root, state, onCrew, onPolicy) {
  const panel = node('aside');
  panel.id = 'hud-right';
  panel.setAttribute('aria-labelledby', 'dispatch-title');
  const title = node('h2', '', TEXT.title);
  title.id = 'dispatch-title';
  const header = node('header', 'dispatch-header');
  header.append(title, buildHelp());
  panel.appendChild(header);
  root.appendChild(panel);

  const indicators = card(panel, TEXT.indicators, '', 'dispatch-indicators');
  const metrics = Object.entries(TEXT.metricLabels).map(([id, label]) => {
    const item = node('div', 'dispatch-meter');
    const value = node('span', 'value');
    const bar = node('meter');
    bar.min = 0;
    bar.max = 100;
    bar.setAttribute('aria-label', label);
    item.append(node('span', 'label', label), value, bar);
    indicators.appendChild(item);
    return { id, value, bar, last: null, flash: null };
  });

  const crewBody = card(panel, TEXT.resources, TEXT.resourceLegend, 'dispatch-resources');
  const policyBody = card(panel, TEXT.policies, TEXT.policyLegend, 'dispatch-policies');
  const crews = new Map(Object.entries(TRADES).map(([id, def]) => [id, createResource(crewBody, id, def, (delta) => {
    onCrew(id, delta);
    update();
  })]));
  const policies = new Map(Object.entries(POLICIES).map(([id, def]) => [id, createPolicy(policyBody, id, def, (value) => {
    onPolicy(id, value);
    update();
  })]));

  function update() {
    for (const metric of metrics) {
      const score = Math.round(state.metrics[metric.id]);
      if (score === metric.last) continue;
      metric.value.textContent = score;
      metric.bar.value = score;
      if (metric.last !== null && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        metric.flash?.cancel();
        const flashColor = score > metric.last ? 'var(--dispatch-up)' : 'var(--dispatch-down)';
        metric.flash = metric.value.animate([{ color: flashColor }, { color: 'var(--gold)' }], { duration: 450 });
      }
      metric.last = score;
    }
    for (const [id, { stationed, pending, minus, plus }] of crews) {
      const { n, incoming } = id === 'crane' ? state.cranes : state.crews[id];
      let count = 0;
      let firstDay = Infinity;
      for (const batch of incoming) {
        count += batch.n;
        firstDay = Math.min(firstDay, batch.arrive);
      }
      const wait = count ? TEXT.incoming.replace('{n}', count).replace('{day}', firstDay) : '';
      if (stationed.textContent !== String(n)) stationed.textContent = n;
      if (pending.textContent !== wait) pending.textContent = wait;
      if (pending.hidden !== !count) pending.hidden = !count;
      if (minus.disabled !== (n === 0)) minus.disabled = n === 0;
      const full = n + count >= TRADES[id].max;
      if (plus.disabled !== full) plus.disabled = full;
    }
    for (const [id, { select }] of policies) {
      if (select.value !== state.policies[id]) select.value = state.policies[id];
    }
  }

  update();
  let guidedTrade = null;
  return {
    update,
    setGuide(trade) {
      if (trade === guidedTrade) return;
      crews.get(guidedTrade)?.row.classList.remove('dispatch-guided');
      crews.get(trade)?.row.classList.add('dispatch-guided');
      guidedTrade = trade;
    },
    target(id) {
      const group = crews.get(id) || policies.get(id);
      return group && { row: group.row, focus: group.select || group.row, add: group.plus };
    },
  };
}
