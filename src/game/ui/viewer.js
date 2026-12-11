import { WEATHER } from '../data/climate.js';
import { VIEWER_TEXT as TEXT } from '../data/text.js';
import { SCHOOL } from '../data/campus.js';

export function createViewerTools(onWeather, onSound = () => {}) {
  const panel = document.createElement('aside');
  panel.id = 'viewer-tools';
  panel.setAttribute('aria-labelledby', 'viewer-tools-title');
  const title = document.createElement('h2');
  title.id = 'viewer-tools-title';
  title.textContent = TEXT.title;
  // 这是"探探学校"：先告诉玩家看的是哪所学校
  const school = document.createElement('p');
  school.className = 'viewer-school';
  const schoolName = document.createElement('span');
  schoolName.className = 'viewer-school-name';
  schoolName.textContent = SCHOOL.line;
  const schoolMotto = document.createElement('span');
  schoolMotto.className = 'viewer-school-motto';
  schoolMotto.textContent = SCHOOL.motto;
  school.append(schoolName, schoolMotto);
  const keys = document.createElement('div');
  keys.className = 'viewer-keys';
  for (const [labels, text] of [[['W', 'A', 'S', 'D'], TEXT.move], [['T'], TEXT.top], [['R'], TEXT.reset]]) {
    const row = document.createElement('div');
    const group = document.createElement('span');
    group.className = 'viewer-keycaps';
    for (const label of labels) {
      const key = document.createElement('kbd');
      key.textContent = label;
      group.appendChild(key);
    }
    const hint = document.createElement('span');
    hint.textContent = text;
    row.append(group, hint);
    keys.appendChild(row);
  }

  const weather = document.createElement('label');
  weather.className = 'viewer-weather';
  const caption = document.createElement('span');
  caption.textContent = TEXT.weather;
  const select = document.createElement('select');
  select.id = 'viewer-weather';
  select.setAttribute('aria-describedby', 'viewer-weather-hint');
  for (const { key, name } of Object.values(WEATHER)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = name;
    select.appendChild(option);
  }
  select.value = 'sunny';
  let soundEnabled = true;
  select.addEventListener('change', () => onWeather(select.value, soundEnabled));
  weather.append(caption, select);
  const hint = document.createElement('p');
  hint.id = 'viewer-weather-hint';
  hint.textContent = TEXT.weatherHint;
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.id = 'viewer-sound';
  function updateSoundLabel() {
    sound.textContent = soundEnabled ? TEXT.soundOn : TEXT.soundOff;
    sound.setAttribute('aria-pressed', String(soundEnabled));
  }
  updateSoundLabel();
  sound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    updateSoundLabel();
    onSound(select.value, soundEnabled);
  });
  panel.append(title, school, keys, weather, hint, sound);
  document.body.appendChild(panel);
  return () => panel.remove();
}
