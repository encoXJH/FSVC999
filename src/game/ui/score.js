const DIMENSIONS = Object.freeze([
  ['duration', '工期', 300], ['quality', '质量', 250], ['safety', '安全', 200],
  ['cost', '成本', 150], ['heart', '人心', 100],
]);

export function showScore(content) {
  const overlay = document.createElement('section');
  overlay.id = 'score-screen';
  overlay.className = 'score-screen';
  const page = document.createElement('div');
  page.className = 'score-page';
  overlay.appendChild(page);

  const kicker = document.createElement('div');
  kicker.className = 'ending-kicker';
  kicker.textContent = '竣工结算';
  const grade = document.createElement('div');
  grade.className = 'score-grade';
  grade.textContent = content.grade;
  const total = document.createElement('div');
  total.className = 'score-total';
  total.textContent = `${content.score.total} / 1000`;
  const title = document.createElement('h1');
  title.className = 'score-ending-title';
  title.textContent = content.title;
  page.append(kicker, grade, total, title);

  const dimensions = document.createElement('div');
  dimensions.className = 'score-dimensions';
  for (const [key, label, max] of DIMENSIONS) {
    const row = document.createElement('div');
    row.className = 'score-row';
    const name = document.createElement('span');
    name.textContent = label;
    const bar = document.createElement('div');
    bar.className = 'score-bar';
    const fill = document.createElement('i');
    fill.style.width = `${Math.max(0, Math.min(100, content.score[key] / max * 100))}%`;
    bar.appendChild(fill);
    const value = document.createElement('strong');
    value.textContent = `${content.score[key]} / ${max}`;
    row.append(name, bar, value);
    dimensions.appendChild(row);
  }
  page.appendChild(dimensions);

  const achievementTitle = document.createElement('h2');
  achievementTitle.textContent = `本局成就 · ${content.achievements.length} / 16`;
  const list = document.createElement('div');
  list.className = 'achievement-list';
  if (!content.achievements.length) {
    const empty = document.createElement('span');
    empty.className = 'achievement-empty';
    empty.textContent = '这一局还没有解锁成就';
    list.appendChild(empty);
  }
  for (const a of content.achievements) {
    const item = document.createElement('span');
    item.className = 'achievement-item';
    item.textContent = a.name;
    list.appendChild(item);
  }
  page.append(achievementTitle, list);

  const restart = document.createElement('button');
  restart.className = 'ending-button';
  restart.textContent = '再建一次';
  restart.addEventListener('click', () => { location.href = '?mode=game'; });
  page.appendChild(restart);
  document.body.appendChild(overlay);
  return { overlay, page, restart };
}
