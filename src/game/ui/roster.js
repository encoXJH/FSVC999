// src/game/ui/roster.js — 工友档案面板（P 键 / 对讲头像打开）
import { NPCS } from '../data/npcs.js';

export function createRoster(root, state) {
  const panel = document.createElement('div');
  panel.id = 'roster-panel';
  panel.style.display = 'none';
  root.appendChild(panel);

  const header = document.createElement('div');
  header.className = 'roster-header';
  const title = document.createElement('span');
  title.textContent = '工友档案';
  const close = document.createElement('button');
  close.textContent = '×';
  close.title = '关闭（P）';
  close.addEventListener('click', () => toggle(false));
  header.append(title, close);
  panel.appendChild(header);
  const cards = document.createElement('div');
  cards.className = 'roster-cards';
  panel.appendChild(cards);
  const footer = document.createElement('div');
  footer.className = 'roster-footer';
  footer.textContent = '口述为虚构创作，谨以此致敬所有建设者。';
  panel.appendChild(footer);

  const views = new Map();
  for (const [id, def] of Object.entries(NPCS)) {
    const card = document.createElement('section');
    card.className = 'roster-card';
    const head = document.createElement('div');
    head.className = 'roster-card-head';
    const avatar = document.createElement('div');
    avatar.className = 'roster-avatar';
    avatar.textContent = def.call[0];
    const name = document.createElement('div');
    name.className = 'roster-name';
    name.textContent = `${def.call} · ${def.role}`;
    const aff = document.createElement('div');
    aff.className = 'roster-aff';
    head.append(avatar, name, aff);
    card.appendChild(head);

    const bar = document.createElement('div');
    bar.className = 'roster-aff-bar';
    const fill = document.createElement('div');
    bar.appendChild(fill);
    card.appendChild(bar);

    const memTitle = document.createElement('div');
    memTitle.className = 'roster-subtitle';
    memTitle.textContent = '最近记忆';
    card.appendChild(memTitle);
    const mem = document.createElement('ul');
    mem.className = 'roster-mem';
    card.appendChild(mem);

    const oralTitle = document.createElement('div');
    oralTitle.className = 'roster-subtitle';
    oralTitle.textContent = '口述实录';
    card.appendChild(oralTitle);
    const orals = def.orals.map((oral, i) => {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = `${['①', '②', '③'][i]} ${oral.title}`;
      const text = document.createElement('div');
      text.className = 'roster-oral-text';
      text.textContent = oral.text;
      details.append(summary, text);
      card.appendChild(details);
      return details;
    });
    cards.appendChild(card);
    views.set(id, { card, aff, fill, mem, oralTitle, orals, memoryKey: '' });
  }

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }
  function updateMemories(view, n) {
    const memories = n.mem.slice(-3).reverse();
    const key = JSON.stringify(memories.map((m) => [m.day, m.text]));
    if (view.memoryKey === key) return;
    view.memoryKey = key;
    view.mem.textContent = '';
    if (memories.length === 0) {
      const li = document.createElement('li');
      li.textContent = '还没有共同的记忆。';
      view.mem.appendChild(li);
      return;
    }
    for (const m of memories) {
      const li = document.createElement('li');
      li.textContent = `第${m.day}天 ${m.text}`;
      view.mem.appendChild(li);
    }
  }
  function render() {
    for (const [id, view] of views) {
      const n = state.npcs[id];
      setText(view.aff, `好感 ${n.aff}`);
      const width = `${Math.max(0, Math.min(100, (n.aff + 100) / 2))}%`;
      if (view.fill.style.width !== width) view.fill.style.width = width;
      updateMemories(view, n);
      const unlocked = n.unlocked || 0;
      const titleHidden = unlocked === 0;
      if (view.oralTitle.hidden !== titleHidden) view.oralTitle.hidden = titleHidden;
      view.orals.forEach((details, i) => {
        const hidden = i >= unlocked;
        if (details.hidden !== hidden) details.hidden = hidden;
      });
    }
  }
  render();

  function toggle(show) {
    const visible = show === undefined ? panel.style.display === 'none' : show;
    panel.style.display = visible ? 'flex' : 'none';
    if (visible) render();
  }

  return { toggle, update: render, get visible() { return panel.style.display !== 'none'; } };
}
