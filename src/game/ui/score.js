import { generateStoneCandidates } from '../ai/chronicle.js';
import { saveStone } from '../save.js';
import { createProjectResults } from './project-results.js';
import { TERM_SCORE_TEXT } from '../data/solar-terms.js';

const DIMENSIONS = Object.freeze([
  ['duration', '工期', 300], ['quality', '质量', 250], ['safety', '安全', 200],
  ['cost', '成本', 150], ['heart', '人心', 100],
]);

export function showScore(content, state, { quick = false, onBook } = {}) {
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
  if (content.result?.id !== 'fail' && (content.comparison || content.projectMoments?.length || quick || onBook)) {
    page.classList.add('has-project-results');
    page.appendChild(createProjectResults(content, { quick, onBook }));
  }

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

  // 节气小结：顺时次数、连对和寻迹进度（旧存档没有这项就不显示）
  if (content.terms) {
    const termTitle = document.createElement('h2');
    termTitle.textContent = TERM_SCORE_TEXT.title;
    const termLine = document.createElement('div');
    termLine.className = 'score-terms';
    termLine.textContent = TERM_SCORE_TEXT.line.replace(/\{(\w+)\}/g, (_, key) => content.terms[key] ?? 0);
    const badges = document.createElement('div');
    badges.className = 'achievement-list';
    for (const badge of content.terms.badges || []) {
      const item = document.createElement('span');
      item.className = 'achievement-item';
      item.textContent = badge.name;
      badges.appendChild(item);
    }
    page.append(termTitle, termLine, badges);
  }

  const stoneTitle = document.createElement('h2');
  stoneTitle.textContent = '在校石上留一句话';
  const stoneCandidates = document.createElement('div');
  stoneCandidates.className = 'stone-candidates';
  const stoneInput = document.createElement('input');
  stoneInput.id = 'stone-input';
  stoneInput.maxLength = 12;
  stoneInput.value = content.stoneCandidates?.[0] || '楼记得';
  stoneInput.setAttribute('aria-label', '校石题字，最多十二字');
  function setCandidates(values) {
    stoneCandidates.replaceChildren();
    for (const text of values) {
      const candidate = document.createElement('button');
      candidate.className = 'stone-candidate';
      candidate.textContent = text;
      candidate.addEventListener('click', () => { stoneInput.value = text; });
      stoneCandidates.appendChild(candidate);
    }
  }
  setCandidates(content.stoneCandidates || []);
  const stoneActions = document.createElement('div');
  stoneActions.className = 'stone-actions';
  const refresh = document.createElement('button');
  refresh.id = 'stone-refresh';
  refresh.textContent = '换几句';
  const save = document.createElement('button');
  save.id = 'stone-save';
  save.textContent = '刻在校石上';
  const stoneStatus = document.createElement('div');
  stoneStatus.id = 'stone-status';
  stoneStatus.setAttribute('role', 'status');
  refresh.addEventListener('click', async () => {
    refresh.disabled = true;
    stoneStatus.textContent = '正在想几句……';
    try {
      const values = await generateStoneCandidates(state, content, stoneInput.value);
      setCandidates(values);
      if (values[0]) stoneInput.value = values[0];
      stoneStatus.textContent = '';
    } finally { refresh.disabled = false; }
  });
  save.addEventListener('click', () => {
    const result = saveStone(state, stoneInput.value, { content });
    if (!result.ok) {
      stoneStatus.textContent = result.code === 'banned' ? '换一句吧' : result.code === 'length' ? '最多十二个字' : '题字还没有写好';
      return;
    }
    stoneInput.value = result.entry.text;
    stoneStatus.textContent = '已刻在校石上，下一局标题画面见';
    save.disabled = true;
    if (!content.achievements.some((a) => a.key === 'stone')) {
      content.achievements.push({ key: 'stone', name: '校石有字' });
      const item = document.createElement('span');
      item.className = 'achievement-item';
      item.textContent = '校石有字';
      list.appendChild(item);
      achievementTitle.textContent = `本局成就 · ${content.achievements.length} / 16`;
      list.querySelector('.achievement-empty')?.remove();
    }
  });
  stoneActions.append(refresh, save);
  page.append(stoneTitle, stoneCandidates, stoneInput, stoneActions, stoneStatus);

  const restart = document.createElement('button');
  restart.className = 'ending-button';
  restart.textContent = '再建一次';
  restart.addEventListener('click', () => { location.href = '?mode=game'; });
  page.appendChild(restart);
  document.body.appendChild(overlay);
  return { overlay, page, restart, stoneInput, stoneStatus };
}
